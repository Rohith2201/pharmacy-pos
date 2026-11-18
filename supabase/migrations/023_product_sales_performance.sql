begin;

create or replace function public.product_sales_performance(
  from_date date default null,
  to_date date default null,
  target_store_id uuid default null
)
returns table (
  store_id uuid,
  store_name text,
  product_id uuid,
  product_name text,
  company text,
  barcode text,
  category text,
  stock integer,
  units_sold bigint,
  revenue numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor_role text := public.current_user_role()::text;
begin
  if actor_role is null or actor_role not in ('owner', 'admin') then
    raise exception 'Only owners and admins can view product sales performance';
  end if;

  if from_date is not null and to_date is not null and from_date > to_date then
    raise exception 'The start date must be before the end date';
  end if;

  if target_store_id is not null
    and actor_role = 'owner'
    and not public.is_store_owner(target_store_id)
  then
    raise exception 'You do not have access to this branch';
  end if;

  return query
  with sales as (
    select
      item.store_id as sales_store_id,
      item.product_id as sales_product_id,
      sum(item.quantity)::bigint as sold_units,
      sum(item.line_total)::numeric as sales_revenue
    from public.invoice_items as item
    join public.invoices as invoice on invoice.id = item.invoice_id
    where item.product_id is not null
      and invoice.status = 'active'
      and (from_date is null or invoice.created_at >= from_date::timestamptz)
      and (to_date is null or invoice.created_at < (to_date + 1)::timestamptz)
      and (
        actor_role = 'admin'
        or (actor_role = 'owner' and public.is_store_owner(item.store_id))
      )
      and (target_store_id is null or item.store_id = target_store_id)
    group by item.store_id, item.product_id
  )
  select
    product.store_id,
    store.name,
    product.id,
    product.name,
    product.company,
    product.barcode,
    product.category::text,
    product.stock,
    coalesce(sales.sold_units, 0)::bigint,
    coalesce(sales.sales_revenue, 0)::numeric
  from public.products as product
  join public.stores as store on store.id = product.store_id
  left join sales
    on sales.sales_store_id = product.store_id
   and sales.sales_product_id = product.id
  where product.active
    and (
      actor_role = 'admin'
      or (actor_role = 'owner' and public.is_store_owner(product.store_id))
    )
    and (target_store_id is null or product.store_id = target_store_id)
  order by coalesce(sales.sales_revenue, 0) desc, product.name;
end;
$$;

revoke all on function public.product_sales_performance(date, date, uuid) from public;
grant execute on function public.product_sales_performance(date, date, uuid) to authenticated;

commit;
