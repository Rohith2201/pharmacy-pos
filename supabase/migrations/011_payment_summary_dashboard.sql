create or replace function public.payment_summary(from_date date, to_date date)
returns table (payment_mode text, bill_count bigint, sales_total numeric)
language sql stable security invoker set search_path = ''
as $$
  select payment_mode::text, count(*)::bigint, coalesce(sum(total), 0)::numeric
  from public.invoices
  where store_id = public.current_store_id()
    and status = 'active'
    and created_at >= from_date::timestamptz
    and created_at < (to_date + 1)::timestamptz
  group by payment_mode
  order by payment_mode;
$$;

create or replace function public.admin_payment_summary(from_date date, to_date date)
returns table (payment_mode text, bill_count bigint, sales_total numeric)
language sql stable security definer set search_path = ''
as $$
  select payment_mode::text, count(*)::bigint, coalesce(sum(total), 0)::numeric
  from public.invoices
  where public.current_user_role()::text = 'admin'
    and status = 'active'
    and created_at >= from_date::timestamptz
    and created_at < (to_date + 1)::timestamptz
  group by payment_mode
  order by payment_mode;
$$;

revoke all on function public.payment_summary(date, date) from public;
revoke all on function public.admin_payment_summary(date, date) from public;
grant execute on function public.payment_summary(date, date) to authenticated;
grant execute on function public.admin_payment_summary(date, date) to authenticated;
