begin;

alter table public.store_credits
  add column if not exists expires_at timestamptz,
  add column if not exists branch_policy text not null default 'same_store'
    check (branch_policy in ('same_store', 'all_branches')),
  add column if not exists voided_amount numeric(12, 2) not null default 0
    check (voided_amount >= 0 and voided_amount <= issued_amount);

alter table public.store_credit_redemptions
  add column if not exists reversed_amount numeric(12, 2) not null default 0
    check (reversed_amount >= 0 and reversed_amount <= amount);

create table if not exists public.store_credit_settings (
  store_id uuid primary key references public.stores(id) on delete cascade,
  expiry_days integer check (expiry_days is null or expiry_days between 1 and 3650),
  branch_policy text not null default 'same_store'
    check (branch_policy in ('same_store', 'all_branches')),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.store_credit_adjustments (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  store_credit_id uuid not null references public.store_credits(id) on delete restrict,
  redemption_id uuid references public.store_credit_redemptions(id) on delete restrict,
  adjustment_type text not null check (adjustment_type in ('void_credit', 'reverse_redemption')),
  amount numeric(12, 2) not null check (amount > 0),
  reason text not null check (length(trim(reason)) >= 3),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint store_credit_adjustment_redemption_required check (
    (adjustment_type = 'reverse_redemption' and redemption_id is not null)
    or (adjustment_type = 'void_credit' and redemption_id is null)
  )
);

create unique index if not exists store_credit_redemption_reversal_once_idx
  on public.store_credit_adjustments(redemption_id)
  where adjustment_type = 'reverse_redemption';

create index if not exists store_credit_adjustments_credit_idx
  on public.store_credit_adjustments(store_credit_id, created_at desc);

alter table public.store_credit_settings enable row level security;
alter table public.store_credit_adjustments enable row level security;

-- A branch's policy is captured on each credit when the credit is issued.
create or replace function public.create_store_credit_for_return()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized text;
  credit_phone text;
  expiry_days_value integer;
  branch_policy_value text;
  credit_expiry timestamptz;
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

    select setting.expiry_days, setting.branch_policy
      into expiry_days_value, branch_policy_value
    from public.store_credit_settings setting
    where setting.store_id = new.store_id;
    branch_policy_value := coalesce(branch_policy_value, 'same_store');
    if expiry_days_value is not null then
      credit_expiry := now() + make_interval(days => expiry_days_value);
    end if;

    insert into public.store_credits (
      store_id, sales_return_id, customer_name, customer_phone,
      normalized_phone, issued_amount, remaining_amount, expires_at, branch_policy
    ) values (
      new.store_id, new.id, new.customer_name, credit_phone,
      normalized, new.total_refund, new.total_refund, credit_expiry,
      branch_policy_value
    );
    if new.customer_phone is distinct from credit_phone then
      update public.sales_returns set customer_phone = credit_phone where id = new.id;
    end if;
  end if;
  return new;
end;
$$;

-- Same-store is the default. Cross-branch use is limited to branches belonging
-- to the same owner.
create or replace function public.store_credit_branch_access(
  source_store_id uuid,
  target_store_id uuid,
  policy_input text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select source_store_id = target_store_id
    or (
      policy_input = 'all_branches'
      and exists (
          select 1
          from public.owner_store_access source_access
          join public.owner_store_access target_access
            on target_access.user_id = source_access.user_id
          join public.profiles owner_profile
            on owner_profile.user_id = source_access.user_id
           and owner_profile.role::text = 'owner'
          where source_access.store_id = source_store_id
            and target_access.store_id = target_store_id
        )
    );
$$;
revoke all on function public.store_credit_branch_access(uuid, uuid, text) from public;
revoke all on function public.store_credit_branch_access(uuid, uuid, text) from anon, authenticated;

create or replace function public.get_store_credit_policy()
returns table (expiry_days integer, branch_policy text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target_store_id uuid := public.current_store_id();
begin
  if auth.uid() is null or target_store_id is null then
    raise exception 'Choose an active store to view store credit settings';
  end if;
  return query
  select coalesce(
           (select setting.expiry_days from public.store_credit_settings setting
            where setting.store_id = target_store_id), null::integer
         ),
         coalesce(
           (select setting.branch_policy from public.store_credit_settings setting
            where setting.store_id = target_store_id), 'same_store'::text
         );
end;
$$;

create or replace function public.update_store_credit_policy(
  expiry_days_input integer,
  branch_policy_input text
)
returns table (expiry_days integer, branch_policy text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_store_id uuid := public.current_store_id();
  actor_role text := public.current_user_role()::text;
begin
  if auth.uid() is null or target_store_id is null then
    raise exception 'Choose an active store to update store credit settings';
  end if;
  if actor_role <> 'admin'
     and not (actor_role = 'owner' and public.is_store_owner(target_store_id)) then
    raise exception 'Only an owner or admin can change store credit settings';
  end if;
  if expiry_days_input is not null and expiry_days_input not between 1 and 3650 then
    raise exception 'Expiry must be between 1 and 3650 days, or left blank for no expiry';
  end if;
  if branch_policy_input not in ('same_store', 'all_branches') then
    raise exception 'Choose same-branch or all-branch redemption';
  end if;
  insert into public.store_credit_settings (
    store_id, expiry_days, branch_policy, updated_by, updated_at
  ) values (
    target_store_id, expiry_days_input, branch_policy_input, auth.uid(), now()
  )
  on conflict (store_id) do update set
    expiry_days = excluded.expiry_days,
    branch_policy = excluded.branch_policy,
    updated_by = excluded.updated_by,
    updated_at = excluded.updated_at;
  return query select expiry_days_input, branch_policy_input;
end;
$$;

create or replace function public.get_store_credit_customer_names(phone_input text)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  target_store_id uuid := public.current_store_id();
  normalized text := public.normalize_store_credit_phone(phone_input);
  names text[];
begin
  if auth.uid() is null or target_store_id is null or normalized is null then
    return array[]::text[];
  end if;
  select coalesce(array_agg(distinct known.customer_name order by known.customer_name), array[]::text[])
    into names
  from (
    select nullif(trim(i.customer_name), '') as customer_name
    from public.invoices i
    where i.store_id = target_store_id
      and public.normalize_store_credit_phone(i.customer_phone) = normalized
    union
    select sc.customer_name
    from public.store_credits sc
    where sc.normalized_phone = normalized
      and sc.customer_name is not null
      and sc.remaining_amount > 0
      and (sc.expires_at is null or sc.expires_at > now())
      and public.store_credit_branch_access(
        sc.store_id, target_store_id, sc.branch_policy
      )
  ) known
  where known.customer_name is not null;
  return names;
end;
$$;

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
  where sc.normalized_phone = normalized
    and sc.remaining_amount > 0
    and (sc.expires_at is null or sc.expires_at > now())
    and public.store_credit_branch_access(
      sc.store_id, target_store_id, sc.branch_policy
    );
  return balance;
end;
$$;

drop function if exists public.get_store_credit_history(text);
create function public.get_store_credit_history(phone_input text)
returns table (
  credit_note_no text,
  issued_amount numeric,
  remaining_amount numeric,
  issued_at timestamptz,
  expires_at timestamptz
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
    select sr.credit_note_no, sc.issued_amount, sc.remaining_amount, sc.created_at, sc.expires_at
    from public.store_credits sc
    join public.sales_returns sr on sr.id = sc.sales_return_id
    where sc.normalized_phone = normalized
      and public.store_credit_branch_access(sc.store_id, target_store_id, sc.branch_policy)
    order by sc.created_at desc;
end;
$$;

drop function if exists public.get_store_credit_claims(boolean);
create function public.get_store_credit_claims(all_branches_input boolean default false)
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
  expires_at timestamptz,
  branch_policy text,
  voided_amount numeric,
  redemptions jsonb,
  adjustments jsonb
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
         coalesce((select sum(scr.amount - scr.reversed_amount)
                   from public.store_credit_redemptions scr
                   where scr.store_credit_id = sc.id), 0)::numeric(12, 2),
         sc.remaining_amount,
         sc.created_at,
         sc.expires_at,
         sc.branch_policy,
         sc.voided_amount,
         coalesce(redemption_rows.entries, '[]'::jsonb),
         coalesce(adjustment_rows.entries, '[]'::jsonb)
  from public.store_credits sc
  join public.sales_returns sr on sr.id = sc.sales_return_id
  join public.stores s on s.id = sc.store_id
  left join lateral (
    select jsonb_agg(jsonb_build_object(
      'redemption_id', scr.id,
      'invoice_no', i.invoice_no,
      'store_name', redeem_store.name,
      'amount', scr.amount,
      'reversed_amount', scr.reversed_amount,
      'created_at', scr.created_at
    ) order by scr.created_at desc) as entries
    from public.store_credit_redemptions scr
    join public.invoices i on i.id = scr.invoice_id
    join public.stores redeem_store on redeem_store.id = scr.store_id
    where scr.store_credit_id = sc.id
  ) redemption_rows on true
  left join lateral (
    select jsonb_agg(jsonb_build_object(
      'adjustment_type', adjustment.adjustment_type,
      'amount', adjustment.amount,
      'reason', adjustment.reason,
      'created_at', adjustment.created_at
    ) order by adjustment.created_at desc) as entries
    from public.store_credit_adjustments adjustment
    where adjustment.store_credit_id = sc.id
  ) adjustment_rows on true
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

create or replace function public.get_store_credit_reconciliation(
  from_date date,
  to_date date,
  all_branches_input boolean default false
)
returns table (
  issued_total numeric,
  redeemed_total numeric,
  reversed_total numeric,
  expired_total numeric,
  voided_total numeric,
  outstanding_total numeric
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
  range_end timestamptz := (to_date + 1)::timestamptz;
begin
  if auth.uid() is null then raise exception 'You must be signed in'; end if;
  if from_date > to_date then raise exception 'Start date must be before end date'; end if;
  if actor_role = 'admin' then show_all := true; end if;
  if show_all and actor_role not in ('owner', 'admin') then
    raise exception 'Only owners and admins can reconcile all branches';
  end if;
  if not show_all and target_store_id is null then
    raise exception 'Choose an active store to reconcile';
  end if;

  return query
  with scoped_credits as (
    select sc.* from public.store_credits sc
    where (show_all and (
      actor_role = 'admin'
      or exists (select 1 from public.owner_store_access osa
                 where osa.user_id = auth.uid() and osa.store_id = sc.store_id)
    )) or (not show_all and sc.store_id = target_store_id)
  ), event_totals as (
    select sc.id,
      coalesce((select sum(scr.amount) from public.store_credit_redemptions scr
                where scr.store_credit_id = sc.id and scr.created_at < range_end), 0) as redeemed_by_end,
      coalesce((select sum(a.amount) from public.store_credit_adjustments a
                where a.store_credit_id = sc.id and a.adjustment_type = 'reverse_redemption'
                  and a.created_at < range_end), 0) as reversed_by_end,
      coalesce((select sum(a.amount) from public.store_credit_adjustments a
                where a.store_credit_id = sc.id and a.adjustment_type = 'void_credit'
                  and a.created_at < range_end), 0) as voided_by_end
    from scoped_credits sc
  )
  select
    coalesce((select sum(sc.issued_amount) from scoped_credits sc
      where sc.created_at >= from_date::timestamptz and sc.created_at < range_end), 0)::numeric,
    coalesce((select sum(scr.amount) from public.store_credit_redemptions scr
      join scoped_credits sc on sc.id = scr.store_credit_id
      where scr.created_at >= from_date::timestamptz and scr.created_at < range_end), 0)::numeric,
    coalesce((select sum(a.amount) from public.store_credit_adjustments a
      join scoped_credits sc on sc.id = a.store_credit_id
      where a.adjustment_type = 'reverse_redemption'
        and a.created_at >= from_date::timestamptz and a.created_at < range_end), 0)::numeric,
    coalesce((select sum(greatest(0, sc.issued_amount
      - coalesce((select sum(scr.amount) from public.store_credit_redemptions scr
                  where scr.store_credit_id = sc.id and scr.created_at < sc.expires_at), 0)
      + coalesce((select sum(a.amount) from public.store_credit_adjustments a
                  where a.store_credit_id = sc.id and a.adjustment_type = 'reverse_redemption'
                    and a.created_at < sc.expires_at), 0)
      - coalesce((select sum(a.amount) from public.store_credit_adjustments a
                  where a.store_credit_id = sc.id and a.adjustment_type = 'void_credit'
                    and a.created_at < sc.expires_at), 0)))
      from scoped_credits sc
      where sc.expires_at >= from_date::timestamptz and sc.expires_at < range_end), 0)::numeric,
    coalesce((select sum(a.amount) from public.store_credit_adjustments a
      join scoped_credits sc on sc.id = a.store_credit_id
      where a.adjustment_type = 'void_credit'
        and a.created_at >= from_date::timestamptz and a.created_at < range_end), 0)::numeric,
    coalesce((select sum(greatest(0, sc.issued_amount - et.redeemed_by_end
      + et.reversed_by_end - et.voided_by_end))
      from scoped_credits sc join event_totals et on et.id = sc.id
      where sc.created_at < range_end
        and (sc.expires_at is null or sc.expires_at >= range_end)), 0)::numeric;
end;
$$;

create or replace function public.void_store_credit(
  credit_id_input uuid,
  reason_input text
)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_role text := public.current_user_role()::text;
  credit_row public.store_credits;
  amount_to_void numeric(12, 2);
begin
  if auth.uid() is null or actor_role not in ('owner', 'admin') then
    raise exception 'Only an owner or admin can void store credit';
  end if;
  if length(trim(coalesce(reason_input, ''))) < 3 then
    raise exception 'Enter a reason of at least 3 characters';
  end if;
  select * into credit_row from public.store_credits
  where id = credit_id_input for update;
  if credit_row.id is null then raise exception 'Store credit not found'; end if;
  if actor_role = 'owner' and not public.is_store_owner(credit_row.store_id) then
    raise exception 'You do not have access to this branch';
  end if;
  amount_to_void := credit_row.remaining_amount;
  if amount_to_void <= 0 then raise exception 'This credit has no remaining balance to void'; end if;
  update public.store_credits
  set remaining_amount = 0, voided_amount = voided_amount + amount_to_void
  where id = credit_row.id;
  insert into public.store_credit_adjustments (
    store_id, store_credit_id, adjustment_type, amount, reason, created_by
  ) values (
    credit_row.store_id, credit_row.id, 'void_credit', amount_to_void,
    trim(reason_input), auth.uid()
  );
  return amount_to_void;
end;
$$;

create or replace function public.reverse_store_credit_redemption(
  redemption_id_input uuid,
  reason_input text
)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_role text := public.current_user_role()::text;
  redemption_row public.store_credit_redemptions;
  credit_row public.store_credits;
begin
  if auth.uid() is null or actor_role not in ('owner', 'admin') then
    raise exception 'Only an owner or admin can reverse a redemption';
  end if;
  if length(trim(coalesce(reason_input, ''))) < 3 then
    raise exception 'Enter a reason of at least 3 characters';
  end if;
  select * into redemption_row from public.store_credit_redemptions
  where id = redemption_id_input for update;
  if redemption_row.id is null then raise exception 'Redemption not found'; end if;
  if actor_role = 'owner' and not public.is_store_owner(redemption_row.store_id) then
    raise exception 'You do not have access to this branch';
  end if;
  if redemption_row.reversed_amount > 0 then
    raise exception 'This redemption has already been reversed';
  end if;
  select * into credit_row from public.store_credits
  where id = redemption_row.store_credit_id for update;
  if credit_row.remaining_amount + redemption_row.amount + credit_row.voided_amount > credit_row.issued_amount then
    raise exception 'Reversing this redemption would exceed the original credit';
  end if;
  update public.store_credit_redemptions
  set reversed_amount = amount
  where id = redemption_row.id;
  update public.store_credits
  set remaining_amount = remaining_amount + redemption_row.amount
  where id = credit_row.id;
  update public.invoices
  set store_credit_applied = greatest(0, store_credit_applied - redemption_row.amount)
  where id = redemption_row.invoice_id;
  insert into public.store_credit_adjustments (
    store_id, store_credit_id, redemption_id, adjustment_type,
    amount, reason, created_by
  ) values (
    credit_row.store_id, credit_row.id, redemption_row.id, 'reverse_redemption',
    redemption_row.amount, trim(reason_input), auth.uid()
  );
  return redemption_row.amount;
end;
$$;

-- Replace the checkout RPC so expiry and branch policy are checked while the
-- eligible credits are locked in the same transaction as invoice creation.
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
  if requested < 0 then raise exception 'Store credit amount cannot be negative'; end if;
  if requested > 0 then
    if normalized is null then
      raise exception 'A customer phone number is required to apply store credit';
    end if;
    for credit_row in
      select sc.id, sc.remaining_amount
      from public.store_credits sc
      where sc.normalized_phone = normalized
        and sc.remaining_amount > 0
        and (sc.expires_at is null or sc.expires_at > now())
        and public.store_credit_branch_access(
          sc.store_id, target_store_id, sc.branch_policy
        )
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
      select sc.id, sc.store_id, sc.remaining_amount
      from public.store_credits sc
      where sc.normalized_phone = normalized
        and sc.remaining_amount > 0
        and (sc.expires_at is null or sc.expires_at > now())
        and public.store_credit_branch_access(
          sc.store_id, target_store_id, sc.branch_policy
        )
      order by sc.created_at, sc.id
      for update
    loop
      exit when amount_left <= 0;
      use_amount := least(credit_row.remaining_amount, amount_left);
      update public.store_credits set remaining_amount = remaining_amount - use_amount
      where id = credit_row.id;
      insert into public.store_credit_redemptions (
        store_id, store_credit_id, invoice_id, amount, created_by
      ) values (
        target_store_id, credit_row.id, new_invoice.id, use_amount, actor_user_id
      );
      amount_left := amount_left - use_amount;
    end loop;
    if amount_left > 0 then raise exception 'Store credit balance changed. Please retry checkout'; end if;
  end if;
  update public.invoices set store_credit_applied = requested
  where id = new_invoice.id returning * into new_invoice;
  return new_invoice;
end;
$$;

revoke all on function public.get_store_credit_policy() from public;
revoke all on function public.update_store_credit_policy(integer, text) from public;
revoke all on function public.get_store_credit_customer_names(text) from public;
revoke all on function public.get_store_credit_claims(boolean) from public;
revoke all on function public.get_store_credit_reconciliation(date, date, boolean) from public;
revoke all on function public.void_store_credit(uuid, text) from public;
revoke all on function public.reverse_store_credit_redemption(uuid, text) from public;
revoke all on function public.get_store_credit_balance(text) from public;
revoke all on function public.get_store_credit_history(text) from public;
revoke all on function public.create_invoice_with_store_credit(jsonb, text, text, public.invoice_payment_mode, numeric, text, text, numeric) from public;

grant execute on function public.get_store_credit_policy() to authenticated;
grant execute on function public.update_store_credit_policy(integer, text) to authenticated;
grant execute on function public.get_store_credit_customer_names(text) to authenticated;
grant execute on function public.get_store_credit_claims(boolean) to authenticated;
grant execute on function public.get_store_credit_reconciliation(date, date, boolean) to authenticated;
grant execute on function public.void_store_credit(uuid, text) to authenticated;
grant execute on function public.reverse_store_credit_redemption(uuid, text) to authenticated;
grant execute on function public.get_store_credit_balance(text) to authenticated;
grant execute on function public.get_store_credit_history(text) to authenticated;
grant execute on function public.create_invoice_with_store_credit(jsonb, text, text, public.invoice_payment_mode, numeric, text, text, numeric) to authenticated;

commit;
