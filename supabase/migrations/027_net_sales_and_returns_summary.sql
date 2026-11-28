-- Migration 027: Net Sales and Returns on Dashboards
-- Adjusts sales_summary, owner_store_summaries, and admin_store_summaries
-- to deduct sales_returns from gross sales, giving true Net Sales (Realized Revenue).

begin;

-- 1. Single Store / Current Store Sales Summary
drop function if exists public.sales_summary(date, date);

create or replace function public.sales_summary(
    from_date date,
    to_date date
)
returns table (
    sales_total numeric,
    gross_sales numeric,
    returns_total numeric,
    returns_count bigint,
    bill_count bigint,
    average_bill numeric
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
    current_store uuid := public.current_store_id();
    v_gross numeric := 0;
    v_returns numeric := 0;
    v_returns_count bigint := 0;
    v_bills bigint := 0;
    v_net numeric := 0;
    v_avg numeric := 0;
begin
    -- Compute Gross Sales & Bill Count
    select
        coalesce(sum(i.total), 0)::numeric,
        count(*)::bigint
    into
        v_gross,
        v_bills
    from public.invoices as i
    where i.store_id = current_store
      and i.status = 'active'
      and i.created_at >= from_date::timestamptz
      and i.created_at < (to_date + 1)::timestamptz;

    -- Compute Sales Returns
    select
        coalesce(sum(r.total_refund), 0)::numeric,
        count(*)::bigint
    into
        v_returns,
        v_returns_count
    from public.sales_returns as r
    where r.store_id = current_store
      and r.created_at >= from_date::timestamptz
      and r.created_at < (to_date + 1)::timestamptz;

    v_net := v_gross - v_returns;
    if v_bills > 0 then
        v_avg := (v_net / v_bills)::numeric;
    else
        v_avg := 0;
    end if;

    return query
    select
        v_net as sales_total,
        v_gross as gross_sales,
        v_returns as returns_total,
        v_returns_count as returns_count,
        v_bills as bill_count,
        v_avg as average_bill;
end;
$$;

revoke all on function public.sales_summary(date, date) from public;
grant execute on function public.sales_summary(date, date) to authenticated;


-- 2. Owner Multi-Branch Store Summaries
drop function if exists public.owner_store_summaries(date, date);

create or replace function public.owner_store_summaries(
  from_date date,
  to_date date
)
returns table (
  store_id uuid,
  store_name text,
  sales_total numeric,
  gross_sales numeric,
  returns_total numeric,
  returns_count bigint,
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
  with branch_gross as (
    select
      i.store_id,
      coalesce(sum(i.total), 0)::numeric as gross_amt,
      count(*)::bigint as bills
    from public.invoices as i
    where i.status = 'active'
      and i.created_at >= from_date::timestamptz
      and i.created_at < (to_date + 1)::timestamptz
    group by i.store_id
  ),
  branch_returns as (
    select
      r.store_id,
      coalesce(sum(r.total_refund), 0)::numeric as ret_amt,
      count(*)::bigint as ret_count
    from public.sales_returns as r
    where r.created_at >= from_date::timestamptz
      and r.created_at < (to_date + 1)::timestamptz
    group by r.store_id
  )
  select
    s.id as store_id,
    s.name as store_name,
    (coalesce(bg.gross_amt, 0) - coalesce(br.ret_amt, 0))::numeric as sales_total,
    coalesce(bg.gross_amt, 0)::numeric as gross_sales,
    coalesce(br.ret_amt, 0)::numeric as returns_total,
    coalesce(br.ret_count, 0)::bigint as returns_count,
    coalesce(bg.bills, 0)::bigint as bill_count,
    (case
      when coalesce(bg.bills, 0) > 0 then
        ((coalesce(bg.gross_amt, 0) - coalesce(br.ret_amt, 0)) / bg.bills)::numeric
      else 0
    end) as average_bill,
    (select count(*) from public.products as p where p.store_id = s.id and p.active)::bigint as product_count,
    (select count(*) from public.products as p where p.store_id = s.id and p.active and p.stock <= p.low_stock_threshold)::bigint as low_stock_count
  from public.stores as s
  inner join public.owner_store_access as osa
    on osa.store_id = s.id
   and osa.user_id = (select auth.uid())
  left join branch_gross as bg on bg.store_id = s.id
  left join branch_returns as br on br.store_id = s.id
  order by s.name;
end;
$$;

revoke all on function public.owner_store_summaries(date, date) from public;
grant execute on function public.owner_store_summaries(date, date) to authenticated;


-- 3. Admin Cross-Branch Store Summaries
drop function if exists public.admin_store_summary(uuid, date, date);
drop function if exists public.admin_store_summaries(date, date) cascade;

create or replace function public.admin_store_summaries(
  from_date date,
  to_date date
)
returns table (
  store_id uuid,
  store_name text,
  sales_total numeric,
  gross_sales numeric,
  returns_total numeric,
  returns_count bigint,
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
  with branch_gross as (
    select
      i.store_id,
      coalesce(sum(i.total), 0)::numeric as gross_amt,
      count(*)::bigint as bills
    from public.invoices as i
    where i.status = 'active'
      and i.created_at >= from_date::timestamptz
      and i.created_at < (to_date + 1)::timestamptz
    group by i.store_id
  ),
  branch_returns as (
    select
      r.store_id,
      coalesce(sum(r.total_refund), 0)::numeric as ret_amt,
      count(*)::bigint as ret_count
    from public.sales_returns as r
    where r.created_at >= from_date::timestamptz
      and r.created_at < (to_date + 1)::timestamptz
    group by r.store_id
  )
  select
    s.id as store_id,
    s.name as store_name,
    (coalesce(bg.gross_amt, 0) - coalesce(br.ret_amt, 0))::numeric as sales_total,
    coalesce(bg.gross_amt, 0)::numeric as gross_sales,
    coalesce(br.ret_amt, 0)::numeric as returns_total,
    coalesce(br.ret_count, 0)::bigint as returns_count,
    coalesce(bg.bills, 0)::bigint as bill_count,
    (case
      when coalesce(bg.bills, 0) > 0 then
        ((coalesce(bg.gross_amt, 0) - coalesce(br.ret_amt, 0)) / bg.bills)::numeric
      else 0
    end) as average_bill,
    (select count(*) from public.products as p where p.store_id = s.id and p.active)::bigint as product_count,
    (select count(*) from public.products as p where p.store_id = s.id and p.active and p.stock <= p.low_stock_threshold)::bigint as low_stock_count
  from public.stores as s
  left join branch_gross as bg on bg.store_id = s.id
  left join branch_returns as br on br.store_id = s.id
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
  gross_sales numeric,
  returns_total numeric,
  returns_count bigint,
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

commit;
