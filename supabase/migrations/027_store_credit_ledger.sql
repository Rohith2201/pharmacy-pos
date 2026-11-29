begin;

alter table public.invoices
  add column if not exists store_credit_applied numeric(12, 2) not null default 0
    check (store_credit_applied >= 0 and store_credit_applied <= total);

create table if not exists public.store_credits (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  sales_return_id uuid not null references public.sales_returns(id) on delete restrict,
  customer_name text,
  customer_phone text not null,
  normalized_phone text not null,
  issued_amount numeric(12, 2) not null check (issued_amount > 0),
  remaining_amount numeric(12, 2) not null check (remaining_amount >= 0 and remaining_amount <= issued_amount),
  created_at timestamptz not null default now(),
  unique (sales_return_id)
);

create index if not exists store_credits_customer_balance_idx
  on public.store_credits(store_id, normalized_phone, created_at)
  where remaining_amount > 0;

create table if not exists public.store_credit_redemptions (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  store_credit_id uuid not null references public.store_credits(id) on delete restrict,
  invoice_id uuid not null references public.invoices(id) on delete restrict,
  amount numeric(12, 2) not null check (amount > 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists store_credit_redemptions_invoice_idx
  on public.store_credit_redemptions(invoice_id);

alter table public.store_credits enable row level security;
alter table public.store_credit_redemptions enable row level security;

create or replace function public.normalize_store_credit_phone(phone_input text)
returns text
language sql
immutable
set search_path = ''
as $$
  with cleaned as (
    select nullif(regexp_replace(coalesce(phone_input, ''), '[^0-9]', '', 'g'), '') as digits
  )
  select case
    when length(digits) = 12 and left(digits, 2) = '91' then right(digits, 10)
    when length(digits) = 11 and left(digits, 1) = '0' then right(digits, 10)
    else digits
  end
  from cleaned;
$$;

-- Create a balance entry atomically with each new store-credit return.
create or replace function public.create_store_credit_for_return()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized text;
  credit_phone text;
begin
  if new.refund_mode = 'Store Credit' then
    credit_phone := coalesce(
      nullif(trim(current_setting('app.store_credit_phone_override', true)), ''),
      new.customer_phone
    );
    normalized := public.normalize_store_credit_phone(credit_phone);
    if normalized is null then
      raise exception 'A customer phone number is required to issue store credit';
    end if;
    if new.total_refund <= 0 then
      raise exception 'Store credit must be greater than zero';
    end if;
    insert into public.store_credits (
      store_id, sales_return_id, customer_name, customer_phone,
      normalized_phone, issued_amount, remaining_amount
    ) values (
      new.store_id, new.id, new.customer_name, credit_phone,
      normalized, new.total_refund, new.total_refund
    );
    if new.customer_phone is distinct from credit_phone then
      update public.sales_returns set customer_phone = credit_phone where id = new.id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists sales_returns_create_store_credit on public.sales_returns;
create trigger sales_returns_create_store_credit
after insert on public.sales_returns
for each row execute function public.create_store_credit_for_return();

create or replace function public.process_sales_return_with_phone(
  invoice_id_input uuid,
  returned_items jsonb,
  refund_mode_input text default 'Cash',
  return_reason_input text default 'Prescription change',
  customer_phone_input text default null
)
returns public.sales_returns
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_return public.sales_returns;
begin
  perform set_config('app.store_credit_phone_override', coalesce(customer_phone_input, ''), true);
  new_return := public.process_sales_return(
    invoice_id_input, returned_items, refund_mode_input, return_reason_input
  );
  select * into new_return
  from public.sales_returns
  where id = new_return.id;
  return new_return;
end;
$$;

-- Preserve previously issued Store Credit returns that had a customer phone.
insert into public.store_credits (
  store_id, sales_return_id, customer_name, customer_phone,
  normalized_phone, issued_amount, remaining_amount, created_at
)
select sr.store_id, sr.id, sr.customer_name, sr.customer_phone,
       public.normalize_store_credit_phone(sr.customer_phone),
       sr.total_refund, sr.total_refund, sr.created_at
from public.sales_returns sr
where sr.refund_mode = 'Store Credit'
  and sr.total_refund > 0
  and public.normalize_store_credit_phone(sr.customer_phone) is not null
on conflict (sales_return_id) do nothing;

create or replace function public.get_store_credit_balance(phone_input text)
returns numeric
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target_store_id uuid := public.current_store_id();
  normalized text := public.normalize_store_credit_phone(phone_input);
  balance numeric(12, 2);
begin
  if auth.uid() is null or target_store_id is null then
    raise exception 'You must be signed in with a store profile';
  end if;
  if normalized is null then
    raise exception 'Enter a valid customer phone number';
  end if;
  select coalesce(sum(sc.remaining_amount), 0)::numeric(12, 2)
    into balance
  from public.store_credits sc
  where sc.store_id = target_store_id
    and sc.normalized_phone = normalized
    and sc.remaining_amount > 0;
  return balance;
end;
$$;

create or replace function public.get_store_credit_history(phone_input text)
returns table (
  credit_note_no text,
  issued_amount numeric,
  remaining_amount numeric,
  issued_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target_store_id uuid := public.current_store_id();
  normalized text := public.normalize_store_credit_phone(phone_input);
begin
  if auth.uid() is null or target_store_id is null then
    raise exception 'You must be signed in with a store profile';
  end if;
  if normalized is null then
    raise exception 'Enter a valid customer phone number';
  end if;
  return query
    select sr.credit_note_no, sc.issued_amount, sc.remaining_amount, sc.created_at
    from public.store_credits sc
    join public.sales_returns sr on sr.id = sc.sales_return_id
    where sc.store_id = target_store_id
      and sc.normalized_phone = normalized
    order by sc.created_at desc;
end;
$$;

create or replace function public.get_store_credit_claims(
  all_branches_input boolean default false
)
returns table (
  credit_id uuid,
  store_name text,
  credit_note_no text,
  customer_name text,
  customer_phone text,
  issued_amount numeric,
  redeemed_amount numeric,
  remaining_amount numeric,
  issued_at timestamptz,
  redemptions jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor_role text := public.current_user_role()::text;
  target_store_id uuid := public.current_store_id();
  show_all boolean := coalesce(all_branches_input, false);
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to view store credits';
  end if;
  if actor_role = 'admin' then
    show_all := true;
  elsif show_all and actor_role <> 'owner' then
    raise exception 'Only owners and admins can view credits across branches';
  end if;
  if not show_all and target_store_id is null then
    raise exception 'Choose an active store to view store credits';
  end if;

  return query
  select sc.id,
         s.name::text,
         sr.credit_note_no,
         sc.customer_name,
         sc.customer_phone,
         sc.issued_amount,
         (sc.issued_amount - sc.remaining_amount)::numeric(12, 2),
         sc.remaining_amount,
         sc.created_at,
         coalesce(redemption_rows.entries, '[]'::jsonb)
  from public.store_credits sc
  join public.sales_returns sr on sr.id = sc.sales_return_id
  join public.stores s on s.id = sc.store_id
  left join lateral (
    select jsonb_agg(
      jsonb_build_object(
        'invoice_no', i.invoice_no,
        'amount', scr.amount,
        'created_at', scr.created_at
      ) order by scr.created_at desc
    ) as entries
    from public.store_credit_redemptions scr
    join public.invoices i on i.id = scr.invoice_id
    where scr.store_credit_id = sc.id
  ) redemption_rows on true
  where (show_all and (
           actor_role = 'admin'
           or exists (
             select 1 from public.owner_store_access osa
             where osa.user_id = auth.uid() and osa.store_id = sc.store_id
           )
         ))
     or (not show_all and sc.store_id = target_store_id)
  order by sc.created_at desc;
end;
$$;

-- Invoice creation, credit deduction, and redemption records share one transaction.
create or replace function public.create_invoice_with_store_credit(
  line_items jsonb,
  customer_name_input text default null,
  customer_phone_input text default null,
  payment_mode_input public.invoice_payment_mode default 'Cash',
  discount_percent_input numeric default 0,
  prescribed_by_input text default null,
  address_input text default null,
  credit_amount_input numeric default 0
)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_store_id uuid := public.current_store_id();
  normalized text := public.normalize_store_credit_phone(customer_phone_input);
  actor_user_id uuid := auth.uid();
  requested numeric(12, 2) := round(coalesce(credit_amount_input, 0), 2);
  available numeric(12, 2) := 0;
  amount_left numeric(12, 2);
  use_amount numeric(12, 2);
  credit_row record;
  new_invoice public.invoices;
begin
  if actor_user_id is null or target_store_id is null then
    raise exception 'You must be signed in with a store profile';
  end if;
  if requested < 0 then
    raise exception 'Store credit amount cannot be negative';
  end if;

  if requested > 0 then
    if normalized is null then
      raise exception 'A customer phone number is required to apply store credit';
    end if;
    -- Lock all available credits for this customer so concurrent checkouts cannot overspend.
    for credit_row in
      select sc.id, sc.remaining_amount
      from public.store_credits sc
      where sc.store_id = target_store_id
        and sc.normalized_phone = normalized
        and sc.remaining_amount > 0
      order by sc.created_at, sc.id
      for update
    loop
      available := available + credit_row.remaining_amount;
    end loop;
    if requested > available then
      raise exception 'Store credit balance changed. Available balance: %', available;
    end if;
  end if;

  new_invoice := public.create_invoice(
    line_items, customer_name_input, customer_phone_input,
    payment_mode_input, discount_percent_input,
    prescribed_by_input, address_input
  );

  if requested > new_invoice.total then
    raise exception 'Applied store credit cannot exceed the invoice total';
  end if;

  if requested > 0 then
    amount_left := requested;
    for credit_row in
      select sc.id, sc.remaining_amount
      from public.store_credits sc
      where sc.store_id = target_store_id
        and sc.normalized_phone = normalized
        and sc.remaining_amount > 0
      order by sc.created_at, sc.id
      for update
    loop
      exit when amount_left <= 0;
      use_amount := least(credit_row.remaining_amount, amount_left);
      update public.store_credits
      set remaining_amount = remaining_amount - use_amount
      where id = credit_row.id;
      insert into public.store_credit_redemptions (
        store_id, store_credit_id, invoice_id, amount, created_by
      ) values (
        target_store_id, credit_row.id, new_invoice.id, use_amount, actor_user_id
      );
      amount_left := amount_left - use_amount;
    end loop;
    if amount_left > 0 then
      raise exception 'Store credit balance changed. Please retry checkout';
    end if;
  end if;

  update public.invoices
  set store_credit_applied = requested
  where id = new_invoice.id
  returning * into new_invoice;
  return new_invoice;
end;
$$;

-- Keep tender reports accurate when an invoice is paid with mixed methods.
create or replace function public.payment_summary(from_date date, to_date date)
returns table (payment_mode text, bill_count bigint, sales_total numeric)
language sql
stable
security invoker
set search_path = ''
as $$
  select i.payment_mode::text, count(*)::bigint,
         coalesce(sum(i.total - i.store_credit_applied), 0)::numeric
  from public.invoices i
  where i.store_id = public.current_store_id()
    and i.status = 'active'
    and i.created_at >= from_date::timestamptz
    and i.created_at < (to_date + 1)::timestamptz
    and i.total > i.store_credit_applied
  group by i.payment_mode
  union all
  select 'Store Credit'::text, count(*)::bigint,
         coalesce(sum(i.store_credit_applied), 0)::numeric
  from public.invoices i
  where i.store_id = public.current_store_id()
    and i.status = 'active'
    and i.created_at >= from_date::timestamptz
    and i.created_at < (to_date + 1)::timestamptz
    and i.store_credit_applied > 0
  having count(*) > 0
  order by payment_mode;
$$;

create or replace function public.admin_payment_summary(from_date date, to_date date)
returns table (payment_mode text, bill_count bigint, sales_total numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select i.payment_mode::text, count(*)::bigint,
         coalesce(sum(i.total - i.store_credit_applied), 0)::numeric
  from public.invoices i
  where public.current_user_role()::text = 'admin'
    and i.status = 'active'
    and i.created_at >= from_date::timestamptz
    and i.created_at < (to_date + 1)::timestamptz
    and i.total > i.store_credit_applied
  group by i.payment_mode
  union all
  select 'Store Credit'::text, count(*)::bigint,
         coalesce(sum(i.store_credit_applied), 0)::numeric
  from public.invoices i
  where public.current_user_role()::text = 'admin'
    and i.status = 'active'
    and i.created_at >= from_date::timestamptz
    and i.created_at < (to_date + 1)::timestamptz
    and i.store_credit_applied > 0
  having count(*) > 0
  order by payment_mode;
$$;

create or replace function public.owner_payment_summary(from_date date, to_date date)
returns table (payment_mode text, bill_count bigint, sales_total numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.current_user_role()::text <> 'owner' then
    raise exception 'Only owners can view all-branch payment summaries';
  end if;
  if from_date > to_date then
    raise exception 'The start date must be before the end date';
  end if;
  return query
  select tender.payment_mode, sum(tender.bill_count)::bigint,
         sum(tender.sales_total)::numeric
  from (
    select i.payment_mode::text as payment_mode, count(*)::bigint as bill_count,
           coalesce(sum(i.total - i.store_credit_applied), 0)::numeric as sales_total
    from public.invoices i
    join public.owner_store_access access on access.store_id = i.store_id
    where access.user_id = (select auth.uid()) and i.status = 'active'
      and i.created_at >= from_date::timestamptz
      and i.created_at < (to_date + 1)::timestamptz
      and i.total > i.store_credit_applied
    group by i.payment_mode
    union all
    select 'Store Credit'::text, count(*)::bigint,
           coalesce(sum(i.store_credit_applied), 0)::numeric
    from public.invoices i
    join public.owner_store_access access on access.store_id = i.store_id
    where access.user_id = (select auth.uid()) and i.status = 'active'
      and i.created_at >= from_date::timestamptz
      and i.created_at < (to_date + 1)::timestamptz
      and i.store_credit_applied > 0
    having count(*) > 0
  ) tender
  group by tender.payment_mode
  order by tender.payment_mode;
end;
$$;

grant execute on function public.normalize_store_credit_phone(text) to authenticated;
grant execute on function public.get_store_credit_balance(text) to authenticated;
grant execute on function public.get_store_credit_history(text) to authenticated;
grant execute on function public.get_store_credit_claims(boolean) to authenticated;
grant execute on function public.create_invoice_with_store_credit(jsonb, text, text, public.invoice_payment_mode, numeric, text, text, numeric) to authenticated;
grant execute on function public.process_sales_return_with_phone(uuid, jsonb, text, text, text) to authenticated;
grant execute on function public.payment_summary(date, date) to authenticated;
grant execute on function public.admin_payment_summary(date, date) to authenticated;
grant execute on function public.owner_payment_summary(date, date) to authenticated;

commit;
