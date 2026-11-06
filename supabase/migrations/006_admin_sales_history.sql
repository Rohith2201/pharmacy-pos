create or replace function public.admin_sales_history(
  from_date date,
  to_date date
)
returns table (
  sales_date date,
  sales_total numeric,
  bill_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.current_user_role()::text <> 'admin' then
    raise exception 'Only admins can view sales history';
  end if;

  if from_date > to_date then
    raise exception 'The start date must be before the end date';
  end if;

  return query
  select
    dates.sales_date::date,
    coalesce(sum(i.total), 0)::numeric,
    count(i.id)::bigint
  from generate_series(from_date::timestamptz, to_date::timestamptz, interval '1 day') as dates(sales_date)
  left join public.invoices i
    on i.status = 'active'
    and i.created_at >= dates.sales_date
    and i.created_at < dates.sales_date + interval '1 day'
  group by dates.sales_date
  order by dates.sales_date;
end;
$$;

revoke all on function public.admin_sales_history(date, date) from public;
grant execute on function public.admin_sales_history(date, date) to authenticated;
