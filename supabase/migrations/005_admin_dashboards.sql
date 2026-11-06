create or replace function public.admin_store_summaries(
  from_date date,
  to_date date
)
returns table (
  store_id uuid,
  store_name text,
  sales_total numeric,
  bill_count bigint,
  average_bill numeric,
  product_count bigint,
  low_stock_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.current_user_role()::text <> 'admin' then
    raise exception 'Only admins can view all branch summaries';
  end if;

  return query
  select
    s.id,
    s.name,
    coalesce((
      select sum(i.total)
      from public.invoices i
      where i.store_id = s.id
        and i.status = 'active'
        and i.created_at >= from_date::timestamptz
        and i.created_at < (to_date + 1)::timestamptz
    ), 0)::numeric,
    (
      select count(*)
      from public.invoices i
      where i.store_id = s.id
        and i.status = 'active'
        and i.created_at >= from_date::timestamptz
        and i.created_at < (to_date + 1)::timestamptz
    )::bigint,
    coalesce((
      select avg(i.total)
      from public.invoices i
      where i.store_id = s.id
        and i.status = 'active'
        and i.created_at >= from_date::timestamptz
        and i.created_at < (to_date + 1)::timestamptz
    ), 0)::numeric,
    (select count(*) from public.products p where p.store_id = s.id and p.active)::bigint,
    (select count(*) from public.products p where p.store_id = s.id and p.active and p.stock <= p.low_stock_threshold)::bigint
  from public.stores s
  order by s.name;
end;
$$;

create or replace function public.admin_store_summary(
  target_store_id uuid,
  from_date date,
  to_date date
)
returns table (
  store_id uuid,
  store_name text,
  sales_total numeric,
  bill_count bigint,
  average_bill numeric,
  product_count bigint,
  low_stock_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.current_user_role()::text <> 'admin' then
    raise exception 'Only admins can view branch summaries';
  end if;

  return query
  select *
  from public.admin_store_summaries(from_date, to_date) as summaries
  where summaries.store_id = target_store_id;
end;
$$;

revoke all on function public.admin_store_summaries(date, date) from public;
revoke all on function public.admin_store_summary(uuid, date, date) from public;
grant execute on function public.admin_store_summaries(date, date) to authenticated;
grant execute on function public.admin_store_summary(uuid, date, date) to authenticated;
