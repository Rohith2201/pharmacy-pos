begin;

-- -----------------------------------------------------------------------------
-- Sales Returns & Credit Notes Table
-- -----------------------------------------------------------------------------

create table if not exists public.sales_returns (
    id uuid primary key default gen_random_uuid(),
    store_id uuid not null references public.stores(id) on delete cascade,
    invoice_id uuid not null references public.invoices(id) on delete cascade,
    credit_note_no text not null,
    customer_name text,
    customer_phone text,
    refund_mode text not null default 'Cash',
    return_reason text not null,
    subtotal numeric(12, 2) not null default 0,
    tax_refund numeric(12, 2) not null default 0,
    total_refund numeric(12, 2) not null default 0,
    created_by uuid references auth.users(id),
    created_at timestamptz not null default now(),
    constraint sales_returns_store_cn_unique unique (store_id, credit_note_no),
    constraint sales_returns_amounts_positive check (total_refund >= 0)
);

create index if not exists sales_returns_store_created_idx
    on public.sales_returns(store_id, created_at desc);

create index if not exists sales_returns_invoice_id_idx
    on public.sales_returns(invoice_id);

-- -----------------------------------------------------------------------------
-- Sales Return Items Table
-- -----------------------------------------------------------------------------

create table if not exists public.sales_return_items (
    id uuid primary key default gen_random_uuid(),
    sales_return_id uuid not null references public.sales_returns(id) on delete cascade,
    invoice_item_id uuid references public.invoice_items(id) on delete set null,
    product_id uuid references public.products(id) on delete set null,
    product_name text not null,
    hsn_code text not null default '',
    gst_rate numeric(5, 2) not null default 0,
    unit_price numeric(12, 2) not null,
    quantity_returned integer not null check (quantity_returned > 0),
    refund_amount numeric(12, 2) not null,
    restock_item boolean not null default true,
    created_at timestamptz not null default now()
);

create index if not exists sales_return_items_return_id_idx
    on public.sales_return_items(sales_return_id);

create index if not exists sales_return_items_product_id_idx
    on public.sales_return_items(product_id);

-- -----------------------------------------------------------------------------
-- Next Credit Note Number Generator per Store
-- -----------------------------------------------------------------------------

create or replace function public.next_credit_note_number(target_store_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
    current_year text := to_char(now(), 'YYYY');
    seq_number bigint;
begin
    select count(*) + 1
    into seq_number
    from public.sales_returns
    where store_id = target_store_id;

    return 'CN-' || current_year || '-' || lpad(seq_number::text, 4, '0');
end;
$$;

-- -----------------------------------------------------------------------------
-- Get Returnable Items for an Invoice
-- -----------------------------------------------------------------------------

create or replace function public.get_invoice_returnable_items(invoice_id_input uuid)
returns table (
    invoice_item_id uuid,
    product_id uuid,
    product_name text,
    hsn_code text,
    gst_rate numeric,
    price numeric,
    batch text,
    original_quantity integer,
    already_returned_quantity bigint,
    returnable_quantity bigint,
    line_total numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
    return query
    select
        ii.id as invoice_item_id,
        ii.product_id,
        ii.product_name,
        ii.hsn_code,
        ii.gst_rate,
        ii.price,
        p.batch,
        ii.quantity as original_quantity,
        coalesce(sum(sri.quantity_returned), 0)::bigint as already_returned_quantity,
        (ii.quantity - coalesce(sum(sri.quantity_returned), 0))::bigint as returnable_quantity,
        ii.line_total
    from public.invoice_items ii
    left join public.products p on p.id = ii.product_id
    left join public.sales_return_items sri on sri.invoice_item_id = ii.id
    where ii.invoice_id = invoice_id_input
    group by ii.id, ii.product_id, ii.product_name, ii.hsn_code, ii.gst_rate, ii.price, p.batch, ii.quantity, ii.line_total
    order by ii.product_name;
end;
$$;

-- -----------------------------------------------------------------------------
-- Core Atomic Process Sales Return Function
-- -----------------------------------------------------------------------------

create or replace function public.process_sales_return(
    invoice_id_input uuid,
    returned_items jsonb,
    refund_mode_input text default 'Cash',
    return_reason_input text default 'Prescription change'
)
returns public.sales_returns
language plpgsql
security definer
set search_path = ''
as $$
declare
    actor_user_id uuid := (select auth.uid());
    target_store_id uuid := public.current_store_id();
    actor_role public.user_role := public.current_user_role();
    inv_row public.invoices;
    new_return public.sales_returns;
    new_cn_no text;
    item jsonb;
    item_id uuid;
    item_row public.invoice_items;
    prod_row public.products;
    qty_return integer;
    restock boolean;
    already_returned bigint;
    item_unit_price numeric(12, 2);
    item_refund numeric(12, 2);
    total_refund_acc numeric(12, 2) := 0;
    subtotal_acc numeric(12, 2) := 0;
    tax_acc numeric(12, 2) := 0;
    reason_clean text := trim(coalesce(return_reason_input, ''));
begin
    if actor_user_id is null or target_store_id is null then
        raise exception 'You must be signed in with a store profile';
    end if;

    if length(reason_clean) < 3 then
        raise exception 'A valid return reason of at least 3 characters is required';
    end if;

    if jsonb_typeof(returned_items) <> 'array' or jsonb_array_length(returned_items) = 0 then
        raise exception 'At least one item must be selected for return';
    end if;

    select *
    into inv_row
    from public.invoices
    where id = invoice_id_input
      and store_id = target_store_id;

    if inv_row.id is null then
        raise exception 'Invoice not found';
    end if;

    if inv_row.status = 'cancelled' then
        raise exception 'Cannot return items from a cancelled invoice';
    end if;

    new_cn_no := public.next_credit_note_number(target_store_id);

    -- Calculate total refunds and validate quantities
    for item in select value from jsonb_array_elements(returned_items)
    loop
        item_id := (item ->> 'invoice_item_id')::uuid;
        qty_return := (item ->> 'quantity')::integer;
        restock := coalesce((item ->> 'restock')::boolean, true);

        if qty_return is null or qty_return <= 0 then
            raise exception 'Return quantity must be greater than zero';
        end if;

        select * into item_row
        from public.invoice_items
        where id = item_id and invoice_id = inv_row.id;

        if item_row.id is null then
            raise exception 'Invoice item not found';
        end if;

        select coalesce(sum(quantity_returned), 0)
        into already_returned
        from public.sales_return_items
        where invoice_item_id = item_id;

        if (already_returned + qty_return) > item_row.quantity then
            raise exception 'Cannot return % units of %. Max returnable: %',
                qty_return, item_row.product_name, (item_row.quantity - already_returned);
        end if;

        item_unit_price := item_row.price;
        item_refund := round(item_unit_price * qty_return, 2);
        total_refund_acc := total_refund_acc + item_refund;
    end loop;

    -- Create Sales Return / Credit Note record
    insert into public.sales_returns (
        store_id,
        invoice_id,
        credit_note_no,
        customer_name,
        customer_phone,
        refund_mode,
        return_reason,
        subtotal,
        tax_refund,
        total_refund,
        created_by
    ) values (
        target_store_id,
        inv_row.id,
        new_cn_no,
        inv_row.customer_name,
        inv_row.customer_phone,
        coalesce(nullif(trim(refund_mode_input), ''), 'Cash'),
        reason_clean,
        total_refund_acc,
        0,
        total_refund_acc,
        actor_user_id
    )
    returning * into new_return;

    -- Insert return line items and restock inventory
    perform set_config('app.stock_movement_reason', 'Sales return: ' || new_cn_no || ' (' || reason_clean || ')', true);

    for item in select value from jsonb_array_elements(returned_items)
    loop
        item_id := (item ->> 'invoice_item_id')::uuid;
        qty_return := (item ->> 'quantity')::integer;
        restock := coalesce((item ->> 'restock')::boolean, true);

        select * into item_row
        from public.invoice_items
        where id = item_id and invoice_id = inv_row.id;

        item_unit_price := item_row.price;
        item_refund := round(item_unit_price * qty_return, 2);

        insert into public.sales_return_items (
            sales_return_id,
            invoice_item_id,
            product_id,
            product_name,
            hsn_code,
            gst_rate,
            unit_price,
            quantity_returned,
            refund_amount,
            restock_item
        ) values (
            new_return.id,
            item_row.id,
            item_row.product_id,
            item_row.product_name,
            item_row.hsn_code,
            item_row.gst_rate,
            item_unit_price,
            qty_return,
            item_refund,
            restock
        );

        -- Restock product into active inventory if requested
        if restock and item_row.product_id is not null then
            update public.products
            set stock = stock + qty_return,
                updated_at = now()
            where id = item_row.product_id
              and store_id = target_store_id;
        end if;
    end loop;

    -- Audit log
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
        'sales_return_created',
        'sales_return',
        new_return.id,
        jsonb_build_object(
            'credit_note_no', new_return.credit_note_no,
            'invoice_no', inv_row.invoice_no,
            'total_refund', new_return.total_refund,
            'refund_mode', new_return.refund_mode,
            'reason', reason_clean
        )
    );

    return new_return;
end;
$$;

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------

alter table public.sales_returns enable row level security;
alter table public.sales_return_items enable row level security;

create policy sales_returns_select_store
on public.sales_returns for select
using (
    public.current_user_role()::text = 'admin'
    or public.is_store_owner(store_id)
    or store_id = public.current_store_id()
);

create policy sales_return_items_select_store
on public.sales_return_items for select
using (
    exists (
        select 1 from public.sales_returns sr
        where sr.id = sales_return_items.sales_return_id
          and (
              public.current_user_role()::text = 'admin'
              or public.is_store_owner(sr.store_id)
              or sr.store_id = public.current_store_id()
          )
    )
);

grant execute on function public.next_credit_note_number(uuid) to authenticated;
grant execute on function public.get_invoice_returnable_items(uuid) to authenticated;
grant execute on function public.process_sales_return(uuid, jsonb, text, text) to authenticated;

commit;
