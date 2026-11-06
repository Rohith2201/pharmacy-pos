-- Sreerama Medical & Fancy Stores
-- Velvadam - 521230, Andhra Pradesh, India
-- Supabase/PostgreSQL schema for billing, inventory, invoicing, and audit history.
-- Run this file in the Supabase SQL editor after enabling the pgcrypto extension.

begin;

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Enum types
-- -----------------------------------------------------------------------------

create type public.user_role as enum ('owner', 'billing');
create type public.product_category as enum ('Medical', 'Fancy');
create type public.invoice_payment_mode as enum ('Cash', 'UPI', 'Card');
create type public.invoice_status as enum ('active', 'cancelled');

-- -----------------------------------------------------------------------------
-- Stores and user profiles
-- -----------------------------------------------------------------------------

create table public.stores (
    id uuid primary key default gen_random_uuid(),
    store_code text not null unique,
    name text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table public.profiles (
    user_id uuid primary key references auth.users(id) on delete cascade,
    store_id uuid not null references public.stores(id) on delete cascade,
    role public.user_role not null default 'billing',
    display_name text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index profiles_store_id_idx on public.profiles(store_id);
create index profiles_store_role_idx on public.profiles(store_id, role);

create table public.store_settings (
    store_id uuid primary key references public.stores(id) on delete cascade,
    store_name text not null,
    address text not null default '',
    gstin text,
    drug_licence_no text,
    invoice_footer text not null default 'Thank you for shopping with us.',
    max_discount_percent numeric(5, 2) not null default 5.00,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint store_settings_discount_range
        check (max_discount_percent between 0 and 100)
);

-- -----------------------------------------------------------------------------
-- Products
-- -----------------------------------------------------------------------------

create table public.products (
    id uuid primary key default gen_random_uuid(),
    store_id uuid not null references public.stores(id) on delete cascade,
    name text not null,
    barcode text not null,
    category public.product_category not null,
    hsn_code text not null,
    gst_rate numeric(5, 2) not null default 0,
    price numeric(12, 2) not null,
    stock integer not null default 0,
    low_stock_threshold integer not null default 5,
    active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint products_barcode_not_blank check (length(trim(barcode)) > 0),
    constraint products_name_not_blank check (length(trim(name)) > 0),
    constraint products_gst_rate_range check (gst_rate between 0 and 100),
    constraint products_price_non_negative check (price >= 0),
    constraint products_stock_non_negative check (stock >= 0),
    constraint products_low_stock_non_negative check (low_stock_threshold >= 0),
    constraint products_store_barcode_unique unique (store_id, barcode)
);

create index products_store_name_idx
    on public.products(store_id, lower(name));

create index products_store_barcode_idx
    on public.products(store_id, barcode);

create index products_store_active_idx
    on public.products(store_id, active);

-- -----------------------------------------------------------------------------
-- Invoices and immutable invoice item snapshots
-- -----------------------------------------------------------------------------

create table public.invoice_counters (
    store_id uuid not null references public.stores(id) on delete cascade,
    invoice_year integer not null,
    last_number integer not null default 0,
    primary key (store_id, invoice_year),
    constraint invoice_counters_year_valid check (invoice_year between 2000 and 9999),
    constraint invoice_counters_number_valid check (last_number >= 0)
);

create table public.invoices (
    id uuid primary key default gen_random_uuid(),
    store_id uuid not null references public.stores(id) on delete cascade,
    invoice_no text not null,
    customer_name text,
    customer_phone text,
    payment_mode public.invoice_payment_mode not null,
    discount_percent numeric(5, 2) not null default 0,
    subtotal numeric(12, 2) not null default 0,
    taxable_total numeric(12, 2) not null default 0,
    cgst_total numeric(12, 2) not null default 0,
    sgst_total numeric(12, 2) not null default 0,
    tax_total numeric(12, 2) not null default 0,
    round_off numeric(12, 2) not null default 0,
    total numeric(12, 2) not null default 0,
    status public.invoice_status not null default 'active',
    cancel_reason text,
    cancelled_at timestamptz,
    cancelled_by uuid references auth.users(id) on delete set null,
    created_by uuid not null references auth.users(id) on delete restrict,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint invoices_store_invoice_unique unique (store_id, invoice_no),
    constraint invoices_discount_range check (discount_percent between 0 and 100),
    constraint invoices_amounts_non_negative check (
        subtotal >= 0
        and taxable_total >= 0
        and cgst_total >= 0
        and sgst_total >= 0
        and tax_total >= 0
        and total >= 0
    ),
    constraint invoices_cancel_reason_required check (
        status = 'active'
        or length(trim(coalesce(cancel_reason, ''))) > 0
    )
);

create index invoices_store_created_at_idx
    on public.invoices(store_id, created_at desc);

create index invoices_store_status_idx
    on public.invoices(store_id, status);

create index invoices_store_payment_mode_idx
    on public.invoices(store_id, payment_mode);

create index invoices_store_customer_phone_idx
    on public.invoices(store_id, customer_phone);

create table public.invoice_items (
    id uuid primary key default gen_random_uuid(),
    invoice_id uuid not null references public.invoices(id) on delete restrict,
    store_id uuid not null references public.stores(id) on delete cascade,
    product_id uuid references public.products(id) on delete set null,
    product_name text not null,
    hsn_code text not null,
    gst_rate numeric(5, 2) not null,
    price numeric(12, 2) not null,
    quantity integer not null,
    taxable_value numeric(12, 2) not null,
    cgst numeric(12, 2) not null,
    sgst numeric(12, 2) not null,
    line_total numeric(12, 2) not null,
    created_at timestamptz not null default now(),
    constraint invoice_items_quantity_positive check (quantity > 0),
    constraint invoice_items_gst_rate_range check (gst_rate between 0 and 100),
    constraint invoice_items_price_non_negative check (price >= 0),
    constraint invoice_items_amounts_non_negative check (
        taxable_value >= 0 and cgst >= 0 and sgst >= 0 and line_total >= 0
    )
);

create index invoice_items_invoice_id_idx on public.invoice_items(invoice_id);
create index invoice_items_store_product_idx on public.invoice_items(store_id, product_id);
create index invoice_items_store_name_idx on public.invoice_items(store_id, lower(product_name));

create table public.audit_log (
    id uuid primary key default gen_random_uuid(),
    store_id uuid not null references public.stores(id) on delete cascade,
    actor_user_id uuid references auth.users(id) on delete set null,
    action text not null,
    entity_type text not null,
    entity_id uuid,
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
);

create index audit_log_store_created_at_idx
    on public.audit_log(store_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Shared helper functions
-- -----------------------------------------------------------------------------

create or replace function public.current_store_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
    select store_id
    from public.profiles
    where user_id = (select auth.uid());
$$;

create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
    select role
    from public.profiles
    where user_id = (select auth.uid());
$$;

create or replace function public.is_store_owner(target_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.profiles
        where user_id = (select auth.uid())
          and store_id = target_store_id
          and role = 'owner'
    );
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

create trigger stores_touch_updated_at
before update on public.stores
for each row execute function public.touch_updated_at();

create trigger profiles_touch_updated_at
before update on public.profiles
for each row execute function public.touch_updated_at();

create trigger products_touch_updated_at
before update on public.products
for each row execute function public.touch_updated_at();

create trigger store_settings_touch_updated_at
before update on public.store_settings
for each row execute function public.touch_updated_at();

create trigger invoices_touch_updated_at
before update on public.invoices
for each row execute function public.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Sequential invoice number generation
-- -----------------------------------------------------------------------------

create or replace function public.next_invoice_number(target_store_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
    current_year integer := extract(year from current_date)::integer;
    next_number integer;
    store_code_value text;
begin
    if not public.is_store_owner(target_store_id)
       and not exists (
           select 1
           from public.profiles
           where user_id = (select auth.uid())
             and store_id = target_store_id
             and role = 'billing'
       ) then
        raise exception 'You are not allowed to create invoices for this store';
    end if;

    select store_code
    into store_code_value
    from public.stores
    where id = target_store_id;

    if store_code_value is null then
        raise exception 'Store was not found';
    end if;

    insert into public.invoice_counters (store_id, invoice_year, last_number)
    values (target_store_id, current_year, 1)
    on conflict (store_id, invoice_year)
    do update set last_number = public.invoice_counters.last_number + 1
    returning last_number into next_number;

    return format(
        '%s-%s-%s',
        upper(store_code_value),
        current_year,
        lpad(next_number::text, 4, '0')
    );
end;
$$;

-- -----------------------------------------------------------------------------
-- Transactional invoice creation
-- Prices are GST-inclusive. The function validates stock, discount limits,
-- recomputes all amounts, writes snapshots, and reduces stock atomically.
-- -----------------------------------------------------------------------------

create or replace function public.create_invoice(
    line_items jsonb,
    customer_name_input text default null,
    customer_phone_input text default null,
    payment_mode_input public.invoice_payment_mode default 'Cash',
    discount_percent_input numeric default 0
)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $$
declare
    actor_user_id uuid := (select auth.uid());
    target_store_id uuid := public.current_store_id();
    actor_role public.user_role := public.current_user_role();
    max_discount numeric(5, 2);
    new_invoice_no text;
    new_invoice public.invoices;
    item jsonb;
    product_row public.products;
    item_quantity integer;
    discount_value numeric(5, 2);
    subtotal_value numeric(12, 2) := 0;
    taxable_total_value numeric(12, 2) := 0;
    cgst_total_value numeric(12, 2) := 0;
    sgst_total_value numeric(12, 2) := 0;
    tax_total_value numeric(12, 2) := 0;
    total_before_rounding numeric(12, 2) := 0;
    rounded_total numeric(12, 2) := 0;
    round_off_value numeric(12, 2) := 0;
    line_price numeric(12, 2);
    line_taxable numeric(12, 2);
    line_cgst numeric(12, 2);
    line_sgst numeric(12, 2);
    line_total numeric(12, 2);
begin
    if actor_user_id is null or target_store_id is null then
        raise exception 'You must be signed in with a store profile';
    end if;

    if jsonb_typeof(line_items) <> 'array' or jsonb_array_length(line_items) = 0 then
        raise exception 'At least one product is required';
    end if;

    select max_discount_percent
    into max_discount
    from public.store_settings
    where store_id = target_store_id;

    discount_value := round(coalesce(discount_percent_input, 0), 2);

    if discount_value < 0 then
        raise exception 'Discount cannot be negative';
    end if;

    if actor_role = 'billing' and discount_value > coalesce(max_discount, 5) then
        raise exception 'Discount exceeds the allowed billing limit of % percent', coalesce(max_discount, 5);
    end if;

    new_invoice_no := public.next_invoice_number(target_store_id);

    for item in select value from jsonb_array_elements(line_items)
    loop
        item_quantity := (item ->> 'quantity')::integer;

        if item_quantity is null or item_quantity <= 0 then
            raise exception 'Every item must have a positive quantity';
        end if;

        select *
        into product_row
        from public.products
        where id = (item ->> 'product_id')::uuid
          and store_id = target_store_id
          and active = true
        for update;

        if product_row.id is null then
            raise exception 'One of the selected products is unavailable';
        end if;

        if product_row.stock < item_quantity then
            raise exception 'Insufficient stock for %', product_row.name;
        end if;

        line_price := product_row.price;
        line_total := round(line_price * item_quantity, 2);
        line_taxable := round(line_total / (1 + product_row.gst_rate / 100), 2);
        line_cgst := round((line_total - line_taxable) / 2, 2);
        line_sgst := round((line_total - line_taxable) - line_cgst, 2);

        subtotal_value := subtotal_value + line_total;
        taxable_total_value := taxable_total_value + line_taxable;
        cgst_total_value := cgst_total_value + line_cgst;
        sgst_total_value := sgst_total_value + line_sgst;

        insert into public.invoice_items (
            invoice_id,
            store_id,
            product_id,
            product_name,
            hsn_code,
            gst_rate,
            price,
            quantity,
            taxable_value,
            cgst,
            sgst,
            line_total
        ) values (
            null,
            target_store_id,
            product_row.id,
            product_row.name,
            product_row.hsn_code,
            product_row.gst_rate,
            product_row.price,
            item_quantity,
            line_taxable,
            line_cgst,
            line_sgst,
            line_total
        );
    end loop;

    -- The temporary NULL invoice_id values are replaced after the invoice is created.
    -- This block is intentionally replaced below by a safe savepoint pattern.
    raise exception 'Schema installation complete. Use the replacement create_invoice function below.';
end;
$$;

-- Recreate invoice creation using a temporary item payload so no orphan rows can
-- exist. The function is kept separate from the SQL above for readability.
create or replace function public.create_invoice(
    line_items jsonb,
    customer_name_input text default null,
    customer_phone_input text default null,
    payment_mode_input public.invoice_payment_mode default 'Cash',
    discount_percent_input numeric default 0
)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $$
declare
    actor_user_id uuid := (select auth.uid());
    target_store_id uuid := public.current_store_id();
    actor_role public.user_role := public.current_user_role();
    max_discount numeric(5, 2);
    new_invoice_no text;
    new_invoice public.invoices;
    item jsonb;
    product_row public.products;
    item_quantity integer;
    discount_value numeric(5, 2);
    subtotal_value numeric(12, 2) := 0;
    taxable_total_value numeric(12, 2) := 0;
    cgst_total_value numeric(12, 2) := 0;
    sgst_total_value numeric(12, 2) := 0;
    tax_total_value numeric(12, 2) := 0;
    discounted_subtotal numeric(12, 2);
    total_before_rounding numeric(12, 2);
    rounded_total numeric(12, 2);
    round_off_value numeric(12, 2);
    line_price numeric(12, 2);
    line_taxable numeric(12, 2);
    line_cgst numeric(12, 2);
    line_sgst numeric(12, 2);
    line_total numeric(12, 2);
    item_snapshots jsonb := '[]'::jsonb;
begin
    if actor_user_id is null or target_store_id is null then
        raise exception 'You must be signed in with a store profile';
    end if;

    if jsonb_typeof(line_items) <> 'array' or jsonb_array_length(line_items) = 0 then
        raise exception 'At least one product is required';
    end if;

    select max_discount_percent
    into max_discount
    from public.store_settings
    where store_id = target_store_id;

    discount_value := round(coalesce(discount_percent_input, 0), 2);

    if discount_value < 0 or discount_value > 100 then
        raise exception 'Discount must be between 0 and 100 percent';
    end if;

    if actor_role = 'billing' and discount_value > coalesce(max_discount, 5) then
        raise exception 'Discount exceeds the allowed billing limit of % percent', coalesce(max_discount, 5);
    end if;

    new_invoice_no := public.next_invoice_number(target_store_id);

    for item in select value from jsonb_array_elements(line_items)
    loop
        item_quantity := (item ->> 'quantity')::integer;

        if item_quantity is null or item_quantity <= 0 then
            raise exception 'Every item must have a positive quantity';
        end if;

        select *
        into product_row
        from public.products
        where id = (item ->> 'product_id')::uuid
          and store_id = target_store_id
          and active = true
        for update;

        if product_row.id is null then
            raise exception 'One of the selected products is unavailable';
        end if;

        if product_row.stock < item_quantity then
            raise exception 'Insufficient stock for %', product_row.name;
        end if;

        line_price := product_row.price;
        line_total := round(line_price * item_quantity, 2);
        line_taxable := round(line_total / (1 + product_row.gst_rate / 100), 2);
        line_cgst := round((line_total - line_taxable) / 2, 2);
        line_sgst := round((line_total - line_taxable) - line_cgst, 2);

        subtotal_value := subtotal_value + line_total;
        taxable_total_value := taxable_total_value + line_taxable;
        cgst_total_value := cgst_total_value + line_cgst;
        sgst_total_value := sgst_total_value + line_sgst;

        item_snapshots := item_snapshots || jsonb_build_array(jsonb_build_object(
            'product_id', product_row.id,
            'product_name', product_row.name,
            'hsn_code', product_row.hsn_code,
            'gst_rate', product_row.gst_rate,
            'price', product_row.price,
            'quantity', item_quantity,
            'taxable_value', line_taxable,
            'cgst', line_cgst,
            'sgst', line_sgst,
            'line_total', line_total
        ));
    end loop;

    discounted_subtotal := round(subtotal_value * (1 - discount_value / 100), 2);
    tax_total_value := cgst_total_value + sgst_total_value;
    total_before_rounding := discounted_subtotal;
    rounded_total := round(total_before_rounding);
    round_off_value := rounded_total - total_before_rounding;

    insert into public.invoices (
        store_id,
        invoice_no,
        customer_name,
        customer_phone,
        payment_mode,
        discount_percent,
        subtotal,
        taxable_total,
        cgst_total,
        sgst_total,
        tax_total,
        round_off,
        total,
        created_by
    ) values (
        target_store_id,
        new_invoice_no,
        nullif(trim(customer_name_input), ''),
        nullif(trim(customer_phone_input), ''),
        payment_mode_input,
        discount_value,
        subtotal_value,
        taxable_total_value,
        cgst_total_value,
        sgst_total_value,
        tax_total_value,
        round_off_value,
        rounded_total,
        actor_user_id
    )
    returning * into new_invoice;

    for item in select value from jsonb_array_elements(item_snapshots)
    loop
        insert into public.invoice_items (
            invoice_id,
            store_id,
            product_id,
            product_name,
            hsn_code,
            gst_rate,
            price,
            quantity,
            taxable_value,
            cgst,
            sgst,
            line_total
        ) values (
            new_invoice.id,
            target_store_id,
            (item ->> 'product_id')::uuid,
            item ->> 'product_name',
            item ->> 'hsn_code',
            (item ->> 'gst_rate')::numeric,
            (item ->> 'price')::numeric,
            (item ->> 'quantity')::integer,
            (item ->> 'taxable_value')::numeric,
            (item ->> 'cgst')::numeric,
            (item ->> 'sgst')::numeric,
            (item ->> 'line_total')::numeric
        );

        update public.products
        set stock = stock - (item ->> 'quantity')::integer
        where id = (item ->> 'product_id')::uuid
          and store_id = target_store_id;
    end loop;

    insert into public.audit_log (
        store_id,
        actor_user_id,
        action,
        entity_type,
        entity_id,
        metadata
    ) values (
        target_store_id,
        actor_user_id,
        'invoice_created',
        'invoice',
        new_invoice.id,
        jsonb_build_object('invoice_no', new_invoice.invoice_no, 'total', new_invoice.total)
    );

    return new_invoice;
end;
$$;

-- -----------------------------------------------------------------------------
-- Invoice cancellation: restore stock and record the reason atomically.
-- -----------------------------------------------------------------------------

create or replace function public.cancel_invoice(
    invoice_id_input uuid,
    cancel_reason_input text
)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $$
declare
    actor_user_id uuid := (select auth.uid());
    target_store_id uuid := public.current_store_id();
    invoice_row public.invoices;
    item_row public.invoice_items;
    reason_value text := trim(coalesce(cancel_reason_input, ''));
begin
    if actor_user_id is null or target_store_id is null then
        raise exception 'You must be signed in with a store profile';
    end if;

    if not public.is_store_owner(target_store_id) then
        raise exception 'Only the store owner can cancel an invoice';
    end if;

    if length(reason_value) < 3 then
        raise exception 'A cancellation reason is required';
    end if;

    select *
    into invoice_row
    from public.invoices
    where id = invoice_id_input
      and store_id = target_store_id
    for update;

    if invoice_row.id is null then
        raise exception 'Invoice was not found';
    end if;

    if invoice_row.status = 'cancelled' then
        raise exception 'Invoice is already cancelled';
    end if;

    for item_row in
        select *
        from public.invoice_items
        where invoice_id = invoice_row.id
          and store_id = target_store_id
    loop
        update public.products
        set stock = stock + item_row.quantity
        where id = item_row.product_id
          and store_id = target_store_id;
    end loop;

    update public.invoices
    set status = 'cancelled',
        cancel_reason = reason_value,
        cancelled_at = now(),
        cancelled_by = actor_user_id
    where id = invoice_row.id
    returning * into invoice_row;

    insert into public.audit_log (
        store_id,
        actor_user_id,
        action,
        entity_type,
        entity_id,
        metadata
    ) values (
        target_store_id,
        actor_user_id,
        'invoice_cancelled',
        'invoice',
        invoice_row.id,
        jsonb_build_object('invoice_no', invoice_row.invoice_no, 'reason', reason_value)
    );

    return invoice_row;
end;
$$;

-- -----------------------------------------------------------------------------
-- Dashboard helpers
-- -----------------------------------------------------------------------------

create or replace function public.sales_summary(
    from_date date,
    to_date date
)
returns table (
    sales_total numeric,
    bill_count bigint,
    average_bill numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
    select
        coalesce(sum(total), 0)::numeric as sales_total,
        count(*)::bigint as bill_count,
        coalesce(avg(total), 0)::numeric as average_bill
    from public.invoices
    where store_id = public.current_store_id()
      and status = 'active'
      and created_at >= from_date::timestamptz
      and created_at < (to_date + 1)::timestamptz;
$$;

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------

alter table public.stores enable row level security;
alter table public.profiles enable row level security;
alter table public.store_settings enable row level security;
alter table public.products enable row level security;
alter table public.invoice_counters enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.audit_log enable row level security;

create policy stores_select_member
on public.stores for select
using (id = public.current_store_id());

create policy stores_update_owner
on public.stores for update
using (public.is_store_owner(id))
with check (public.is_store_owner(id));

create policy profiles_select_same_store
on public.profiles for select
using (store_id = public.current_store_id());

create policy profiles_insert_owner
on public.profiles for insert
with check (public.is_store_owner(store_id));

create policy profiles_update_owner
on public.profiles for update
using (public.is_store_owner(store_id))
with check (public.is_store_owner(store_id));

create policy profiles_delete_owner
on public.profiles for delete
using (public.is_store_owner(store_id));

create policy settings_select_member
on public.store_settings for select
using (store_id = public.current_store_id());

create policy settings_insert_owner
on public.store_settings for insert
with check (public.is_store_owner(store_id));

create policy settings_update_owner
on public.store_settings for update
using (public.is_store_owner(store_id))
with check (public.is_store_owner(store_id));

create policy products_select_member
on public.products for select
using (store_id = public.current_store_id());

create policy products_insert_owner
on public.products for insert
with check (public.is_store_owner(store_id));

create policy products_update_owner
on public.products for update
using (public.is_store_owner(store_id))
with check (public.is_store_owner(store_id));

create policy products_delete_owner
on public.products for delete
using (public.is_store_owner(store_id));

create policy counters_select_owner
on public.invoice_counters for select
using (public.is_store_owner(store_id));

create policy invoices_select_owner_or_today
on public.invoices for select
using (
    store_id = public.current_store_id()
    and (
        public.current_user_role() = 'owner'
        or (
            created_by = (select auth.uid())
            and created_at >= date_trunc('day', now())
        )
    )
);

create policy invoice_items_select_owner_or_today
on public.invoice_items for select
using (
    store_id = public.current_store_id()
    and exists (
        select 1
        from public.invoices
        where invoices.id = invoice_items.invoice_id
    )
);

create policy audit_log_select_owner
on public.audit_log for select
using (public.is_store_owner(store_id));

commit;

-- -----------------------------------------------------------------------------
-- First-run setup example
-- -----------------------------------------------------------------------------
-- 1. Create the owner through Supabase Auth email/password sign-up.
-- 2. Replace the values below and run them while authenticated as that owner.
--
-- insert into public.stores (store_code, name)
-- values ('MS1', 'Sreerama Medical & Fancy Stores')
-- returning id;
--
-- insert into public.profiles (user_id, store_id, role, display_name)
-- values ('AUTH_USER_UUID', 'STORE_UUID', 'owner', 'Store Owner');
--
-- insert into public.store_settings (
--     store_id,
--     store_name,
--     address,
--     invoice_footer,
--     max_discount_percent
-- ) values (
--     'STORE_UUID',
--     'Sreerama Medical & Fancy Stores',
--     'Velvadam - 521230, Andhra Pradesh, India',
--     'Thank you for shopping with us.',
--     5.00
-- );
