begin;

create or replace function public.owner_store_summaries(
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
  if public.current_user_role()::text <> 'owner' then
    raise exception 'Only owners can view branch summaries';
  end if;

  if from_date > to_date then
    raise exception 'The start date must be before the end date';
  end if;

  return query
  select
    s.id,
    s.name,
    coalesce((
      select sum(i.total)
      from public.invoices as i
      where i.store_id = s.id
        and i.status = 'active'
        and i.created_at >= from_date::timestamptz
        and i.created_at < (to_date + 1)::timestamptz
    ), 0)::numeric,
    (
      select count(*)
      from public.invoices as i
      where i.store_id = s.id
        and i.status = 'active'
        and i.created_at >= from_date::timestamptz
        and i.created_at < (to_date + 1)::timestamptz
    )::bigint,
    coalesce((
      select avg(i.total)
      from public.invoices as i
      where i.store_id = s.id
        and i.status = 'active'
        and i.created_at >= from_date::timestamptz
        and i.created_at < (to_date + 1)::timestamptz
    ), 0)::numeric,
    (
      select count(*)
      from public.products as p
      where p.store_id = s.id and p.active
    )::bigint,
    (
      select count(*)
      from public.products as p
      where p.store_id = s.id and p.active and p.stock <= p.low_stock_threshold
    )::bigint
  from public.owner_store_access as access
  join public.stores as s on s.id = access.store_id
  where access.user_id = (select auth.uid())
  order by s.name;
end;
$$;

revoke all on function public.owner_store_summaries(date, date) from public;
grant execute on function public.owner_store_summaries(date, date) to authenticated;

commit;
