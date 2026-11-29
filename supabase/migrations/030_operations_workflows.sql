begin;

-- Keep the active medicine lot on invoice snapshots for traceability.
alter table public.invoice_items
  add column if not exists batch text,
  add column if not exists expiry_date date;
alter table public.sales_return_items
  add column if not exists batch text,
  add column if not exists expiry_date date;

create or replace function public.snapshot_return_item_lot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.invoice_item_id is not null then
    select ii.batch, ii.expiry_date into new.batch, new.expiry_date
    from public.invoice_items ii where ii.id = new.invoice_item_id;
  end if;
  return new;
end;
$$;
drop trigger if exists sales_return_items_snapshot_lot on public.sales_return_items;
create trigger sales_return_items_snapshot_lot
before insert on public.sales_return_items
for each row execute function public.snapshot_return_item_lot();

create or replace function public.snapshot_invoice_item_lot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.product_id is not null then
    select p.batch, p.expiry_date
      into new.batch, new.expiry_date
    from public.products p
    where p.id = new.product_id and p.store_id = new.store_id;
  end if;
  return new;
end;
$$;

drop trigger if exists invoice_items_snapshot_lot on public.invoice_items;
create trigger invoice_items_snapshot_lot
before insert on public.invoice_items
for each row execute function public.snapshot_invoice_item_lot();

create or replace function public.get_invoice_returnable_items(invoice_id_input uuid)
returns table (
  invoice_item_id uuid, product_id uuid, product_name text, hsn_code text,
  gst_rate numeric, price numeric, batch text, original_quantity integer,
  already_returned_quantity bigint, returnable_quantity bigint, line_total numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return query
  select ii.id, ii.product_id, ii.product_name, ii.hsn_code, ii.gst_rate,
         ii.price, coalesce(ii.batch, p.batch), ii.quantity,
         coalesce(sum(sri.quantity_returned), 0)::bigint,
         (ii.quantity - coalesce(sum(sri.quantity_returned), 0))::bigint,
         ii.line_total
  from public.invoice_items ii
  left join public.products p on p.id = ii.product_id
  left join public.sales_return_items sri on sri.invoice_item_id = ii.id
  where ii.invoice_id = invoice_id_input
  group by ii.id, ii.product_id, ii.product_name, ii.hsn_code, ii.gst_rate,
           ii.price, ii.batch, p.batch, ii.quantity, ii.line_total
  order by ii.product_name;
end;
$$;

create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  order_no text not null unique,
  supplier text not null,
  status text not null default 'ordered' check (status in ('ordered', 'partially_received', 'received', 'cancelled')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  received_at timestamptz
);

create table if not exists public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  product_name text not null,
  ordered_quantity integer not null check (ordered_quantity > 0),
  received_quantity integer not null default 0 check (received_quantity >= 0 and received_quantity <= ordered_quantity),
  unit_cost numeric(12,2) not null default 0 check (unit_cost >= 0),
  batch text,
  expiry_date date,
  created_at timestamptz not null default now()
);

create index if not exists purchase_orders_store_created_idx
  on public.purchase_orders(store_id, created_at desc);
create index if not exists purchase_order_items_order_idx
  on public.purchase_order_items(purchase_order_id);
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_items enable row level security;

drop policy if exists purchase_orders_select_store on public.purchase_orders;
create policy purchase_orders_select_store on public.purchase_orders for select
using (public.current_user_role()::text = 'admin' or public.is_store_owner(store_id));
drop policy if exists purchase_order_items_select_store on public.purchase_order_items;
create policy purchase_order_items_select_store on public.purchase_order_items for select
using (exists (select 1 from public.purchase_orders po where po.id = purchase_order_id));

create or replace function public.create_purchase_order(
  supplier_input text,
  items_input jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_store uuid := public.current_store_id();
  actor_role text := public.current_user_role()::text;
  order_id uuid;
  order_number text;
  item jsonb;
  product_row public.products;
begin
  if auth.uid() is null or target_store is null then
    raise exception 'Sign in with an active branch to create a purchase order';
  end if;
  if actor_role not in ('owner', 'admin') then
    raise exception 'Only owners and admins can create purchase orders';
  end if;
  if length(trim(coalesce(supplier_input, ''))) < 2 then
    raise exception 'Enter a supplier name';
  end if;
  if jsonb_typeof(items_input) <> 'array' or jsonb_array_length(items_input) = 0 then
    raise exception 'Select at least one item for the purchase order';
  end if;

  order_id := gen_random_uuid();
  order_number := 'PO-' || to_char(now() at time zone 'Asia/Kolkata', 'YYMMDD') || '-' || upper(substr(replace(order_id::text, '-', ''), 1, 6));
  insert into public.purchase_orders (id, store_id, order_no, supplier, created_by)
  values (order_id, target_store, order_number, trim(supplier_input), auth.uid());

  for item in select value from jsonb_array_elements(items_input)
  loop
    select * into product_row from public.products
    where id = (item->>'product_id')::uuid and store_id = target_store and active
    for share;
    if product_row.id is null then
      raise exception 'A selected product is not available in the active branch';
    end if;
    insert into public.purchase_order_items (
      purchase_order_id, product_id, product_name, ordered_quantity, unit_cost, batch, expiry_date
    ) values (
      order_id, product_row.id, product_row.name,
      greatest(1, (item->>'quantity')::integer),
      greatest(0, coalesce((item->>'unit_cost')::numeric, product_row.price)),
      nullif(trim(item->>'batch'), ''), nullif(item->>'expiry_date', '')::date
    );
  end loop;
  insert into public.audit_log (store_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (target_store, auth.uid(), 'purchase_order_created', 'purchase_order', order_id,
          jsonb_build_object('order_no', order_number, 'supplier', trim(supplier_input)));
  return order_id;
end;
$$;

create or replace function public.receive_purchase_order_item(
  order_item_id_input uuid,
  received_quantity_input integer,
  batch_input text default null,
  expiry_date_input date default null
)
returns public.purchase_orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  item_row public.purchase_order_items;
  order_row public.purchase_orders;
  product_row public.products;
  new_received integer;
begin
  if auth.uid() is null or public.current_user_role()::text not in ('owner', 'admin') then
    raise exception 'Only owners and admins can receive purchase orders';
  end if;
  if received_quantity_input <= 0 then
    raise exception 'Received quantity must be greater than zero';
  end if;
  select poi.* into item_row
  from public.purchase_order_items poi
  join public.purchase_orders po on po.id = poi.purchase_order_id
  where poi.id = order_item_id_input
    and (po.store_id = public.current_store_id() or public.current_user_role()::text = 'admin')
  for update of poi;
  if item_row.id is null then raise exception 'Purchase order item not found'; end if;
  select * into order_row from public.purchase_orders where id = item_row.purchase_order_id for update;
  if order_row.status in ('received', 'cancelled') then
    raise exception 'This purchase order is already closed';
  end if;
  if item_row.received_quantity + received_quantity_input > item_row.ordered_quantity then
    raise exception 'Received quantity exceeds the outstanding quantity';
  end if;
  select * into product_row from public.products where id = item_row.product_id for update;
  if product_row.id is null then raise exception 'Product no longer exists'; end if;
  if product_row.stock > 0 and nullif(trim(batch_input), '') is not null
     and product_row.batch is not null and product_row.batch <> trim(batch_input) then
    raise exception 'This product already has stock from batch %. Receive the new batch after the existing lot is cleared or track lots as separate products.', product_row.batch;
  end if;
  if product_row.stock > 0 and expiry_date_input is not null
     and product_row.expiry_date is not null and product_row.expiry_date <> expiry_date_input then
    raise exception 'This product already has stock with a different expiry date. Clear the existing lot before receiving this one.';
  end if;

  perform set_config('app.stock_movement_reason', 'Purchase order ' || order_row.order_no, true);
  update public.products set stock = stock + received_quantity_input,
    batch = coalesce(nullif(trim(batch_input), ''), item_row.batch, batch),
    expiry_date = coalesce(expiry_date_input, item_row.expiry_date, expiry_date),
    updated_at = now()
  where id = product_row.id;
  new_received := item_row.received_quantity + received_quantity_input;
  update public.purchase_order_items set received_quantity = new_received where id = item_row.id;
  update public.purchase_orders po set
    status = case when not exists (
      select 1 from public.purchase_order_items open_item
      where open_item.purchase_order_id = po.id
        and open_item.received_quantity < open_item.ordered_quantity
        and open_item.id <> item_row.id
    ) and new_received = item_row.ordered_quantity then 'received'
    else 'partially_received' end,
    received_at = case when not exists (
      select 1 from public.purchase_order_items open_item
      where open_item.purchase_order_id = po.id
        and open_item.received_quantity < open_item.ordered_quantity
        and open_item.id <> item_row.id
    ) and new_received = item_row.ordered_quantity then now() else null end
  where po.id = order_row.id returning * into order_row;
  insert into public.audit_log (store_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (order_row.store_id, auth.uid(), 'purchase_order_stock_received', 'purchase_order', order_row.id,
          jsonb_build_object('order_no', order_row.order_no, 'product', item_row.product_name,
                             'quantity', received_quantity_input, 'status', order_row.status));
  return order_row;
end;
$$;

create table if not exists public.daily_closings (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  closing_date date not null,
  expected_cash numeric(12,2) not null default 0,
  expected_upi numeric(12,2) not null default 0,
  expected_card numeric(12,2) not null default 0,
  counted_cash numeric(12,2) not null check (counted_cash >= 0),
  counted_upi numeric(12,2) not null check (counted_upi >= 0),
  counted_card numeric(12,2) not null check (counted_card >= 0),
  note text,
  closed_by uuid references auth.users(id) on delete set null,
  closed_at timestamptz not null default now(),
  unique (store_id, closing_date)
);
alter table public.daily_closings enable row level security;
drop policy if exists daily_closings_select_store on public.daily_closings;
create policy daily_closings_select_store on public.daily_closings for select
using (public.current_user_role()::text = 'admin' or public.is_store_owner(store_id) or store_id = public.current_store_id());

create table if not exists public.customer_sms_consents (
  store_id uuid not null references public.stores(id) on delete cascade,
  normalized_phone text not null,
  consented boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (store_id, normalized_phone)
);
create table if not exists public.sms_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  phone text not null,
  message text not null,
  status text not null check (status in ('sent', 'failed')),
  provider_message_id text,
  error_message text,
  sent_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists sms_delivery_logs_store_created_idx
  on public.sms_delivery_logs(store_id, created_at desc);
alter table public.customer_sms_consents enable row level security;
alter table public.sms_delivery_logs enable row level security;
drop policy if exists sms_delivery_logs_select_store on public.sms_delivery_logs;
create policy sms_delivery_logs_select_store on public.sms_delivery_logs for select
using (public.current_user_role()::text = 'admin' or public.is_store_owner(store_id));

create or replace function public.save_customer_sms_consent(phone_input text, consent_input boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_store uuid := public.current_store_id();
  normalized text := public.normalize_store_credit_phone(phone_input);
begin
  if auth.uid() is null or target_store is null then raise exception 'Sign in to save customer consent'; end if;
  if normalized is null or length(normalized) < 10 then raise exception 'Enter a valid customer phone number'; end if;
  insert into public.customer_sms_consents (store_id, normalized_phone, consented, updated_by, updated_at)
  values (target_store, normalized, consent_input, auth.uid(), now())
  on conflict (store_id, normalized_phone) do update
    set consented = excluded.consented, updated_by = excluded.updated_by, updated_at = now();
end;
$$;

create or replace function public.has_customer_sms_consent(phone_input text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.customer_sms_consents c
    where c.store_id = public.current_store_id()
      and c.normalized_phone = public.normalize_store_credit_phone(phone_input)
      and c.consented
  );
$$;

create or replace function public.log_customer_sms_delivery(
  phone_input text, message_input text, status_input text,
  provider_id_input text default null, error_input text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_store uuid := public.current_store_id();
  entry_id uuid;
begin
  if auth.uid() is null or target_store is null then raise exception 'Sign in to log an SMS'; end if;
  if status_input not in ('sent', 'failed') then raise exception 'Invalid SMS status'; end if;
  if not public.has_customer_sms_consent(phone_input) then raise exception 'Customer SMS consent is required'; end if;
  insert into public.sms_delivery_logs (store_id, phone, message, status, provider_message_id, error_message, sent_by)
  values (target_store, phone_input, left(message_input, 500), status_input,
          nullif(provider_id_input, ''), nullif(error_input, ''), auth.uid())
  returning id into entry_id;
  return entry_id;
end;
$$;

create or replace function public.close_daily_register(
  closing_date_input date,
  counted_cash_input numeric,
  counted_upi_input numeric,
  counted_card_input numeric,
  note_input text default null
)
returns public.daily_closings
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_store uuid := public.current_store_id();
  actor_role text := public.current_user_role()::text;
  result public.daily_closings;
begin
  if auth.uid() is null or target_store is null or actor_role not in ('owner', 'billing', 'admin') then
    raise exception 'Sign in with a branch profile to close the register';
  end if;
  if closing_date_input > current_date then raise exception 'Closing date cannot be in the future'; end if;
  if least(counted_cash_input, counted_upi_input, counted_card_input) < 0 then
    raise exception 'Counted payment amounts cannot be negative';
  end if;
  insert into public.daily_closings (
    store_id, closing_date, expected_cash, expected_upi, expected_card,
    counted_cash, counted_upi, counted_card, note, closed_by
  )
  select target_store, closing_date_input,
    coalesce(sum(case when payment_mode = 'Cash' then total - coalesce(store_credit_applied, 0) else 0 end), 0),
    coalesce(sum(case when payment_mode = 'UPI' then total - coalesce(store_credit_applied, 0) else 0 end), 0),
    coalesce(sum(case when payment_mode = 'Card' then total - coalesce(store_credit_applied, 0) else 0 end), 0),
    counted_cash_input, counted_upi_input, counted_card_input, nullif(trim(note_input), ''), auth.uid()
  from public.invoices
  where store_id = target_store and status = 'active'
    and (created_at at time zone 'Asia/Kolkata')::date = closing_date_input
  on conflict (store_id, closing_date) do update set
    expected_cash = excluded.expected_cash, expected_upi = excluded.expected_upi,
    expected_card = excluded.expected_card, counted_cash = excluded.counted_cash,
    counted_upi = excluded.counted_upi, counted_card = excluded.counted_card,
    note = excluded.note, closed_by = excluded.closed_by, closed_at = now()
  returning * into result;
  insert into public.audit_log (store_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (target_store, auth.uid(), 'daily_register_closed', 'daily_closing', result.id,
          jsonb_build_object('date', closing_date_input,
            'cash_variance', result.counted_cash - result.expected_cash,
            'upi_variance', result.counted_upi - result.expected_upi,
            'card_variance', result.counted_card - result.expected_card));
  return result;
end;
$$;

revoke all on function public.create_purchase_order(text, jsonb) from public, anon;
revoke all on function public.receive_purchase_order_item(uuid, integer, text, date) from public, anon;
revoke all on function public.close_daily_register(date, numeric, numeric, numeric, text) from public, anon;
revoke all on function public.save_customer_sms_consent(text, boolean) from public, anon;
revoke all on function public.has_customer_sms_consent(text) from public, anon;
revoke all on function public.log_customer_sms_delivery(text, text, text, text, text) from public, anon;
grant execute on function public.create_purchase_order(text, jsonb) to authenticated;
grant execute on function public.receive_purchase_order_item(uuid, integer, text, date) to authenticated;
grant execute on function public.close_daily_register(date, numeric, numeric, numeric, text) to authenticated;
grant execute on function public.save_customer_sms_consent(text, boolean) to authenticated;
grant execute on function public.has_customer_sms_consent(text) to authenticated;
grant execute on function public.log_customer_sms_delivery(text, text, text, text, text) to authenticated;

commit;
