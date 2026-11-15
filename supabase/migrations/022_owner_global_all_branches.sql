begin;

drop policy if exists products_select_member on public.products;
create policy products_select_member
on public.products for select
using (
  public.current_user_role()::text = 'admin'
  or (public.current_user_role()::text = 'owner' and public.is_store_owner(store_id))
  or store_id = public.current_store_id()
);

drop policy if exists invoices_select_role_scoped on public.invoices;
create policy invoices_select_role_scoped
on public.invoices for select
using (
  public.current_user_role()::text = 'admin'
  or (public.current_user_role()::text = 'owner' and public.is_store_owner(store_id))
  or (
    store_id = public.current_store_id()
    and public.current_user_role()::text = 'billing'
    and created_by = (select auth.uid())
  )
);

drop policy if exists invoice_items_select_owner_or_today on public.invoice_items;
create policy invoice_items_select_owner_or_today
on public.invoice_items for select
using (
  public.current_user_role()::text = 'admin'
  or (public.current_user_role()::text = 'owner' and public.is_store_owner(store_id))
  or (
    store_id = public.current_store_id()
    and exists (
      select 1 from public.invoices as i where i.id = invoice_items.invoice_id
    )
  )
);

create or replace function public.admin_adjust_stock(
  target_product_id uuid,
  quantity_change_input integer,
  reason_input text
)
returns public.stock_movements
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := (select auth.uid());
  target_store uuid;
  product_row public.products;
  movement public.stock_movements;
  reason_value text := trim(coalesce(reason_input, ''));
begin
  if actor is null then
    raise exception 'You must be signed in with a store profile';
  end if;
  if quantity_change_input = 0 then
    raise exception 'Stock adjustment cannot be zero';
  end if;
  if length(reason_value) < 3 then
    raise exception 'Please provide a reason of at least 3 characters';
  end if;

  select * into product_row
  from public.products
  where id = target_product_id
    and (
      public.current_user_role()::text = 'admin'
      or (public.current_user_role()::text = 'owner' and public.is_store_owner(store_id))
      or store_id = public.current_store_id()
    )
  for update;
  if product_row.id is null then
    raise exception 'Product was not found in an accessible branch';
  end if;
  target_store := product_row.store_id;
  if public.current_user_role()::text <> 'admin' and not public.is_store_owner(target_store) then
    raise exception 'Only owners or admins can adjust stock';
  end if;
  if product_row.stock + quantity_change_input < 0 then
    raise exception 'Stock cannot be reduced below zero';
  end if;

  perform set_config('app.stock_movement_reason', reason_value, true);
  update public.products
  set stock = stock + quantity_change_input, updated_at = now()
  where id = product_row.id;
  select * into movement from public.stock_movements
  where store_id = target_store and product_id = product_row.id and actor_user_id = actor
    and quantity_change = quantity_change_input and stock_before = product_row.stock
    and stock_after = product_row.stock + quantity_change_input
  order by created_at desc limit 1;
  return movement;
end;
$$;

revoke all on function public.admin_adjust_stock(uuid, integer, text) from public;
grant execute on function public.admin_adjust_stock(uuid, integer, text) to authenticated;

create or replace function public.owner_payment_summary(from_date date, to_date date)
returns table (payment_mode text, bill_count bigint, sales_total numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.current_user_role()::text <> 'owner' then
    raise exception 'Only owners can view all-branch payment summaries';
  end if;

  if from_date > to_date then
    raise exception 'The start date must be before the end date';
  end if;

  return query
  select i.payment_mode::text, count(*)::bigint, coalesce(sum(i.total), 0)::numeric
  from public.invoices as i
  join public.owner_store_access as access on access.store_id = i.store_id
  where access.user_id = (select auth.uid())
    and i.status = 'active'
    and i.created_at >= from_date::timestamptz
    and i.created_at < (to_date + 1)::timestamptz
  group by i.payment_mode
  order by i.payment_mode;
end;
$$;

revoke all on function public.owner_payment_summary(date, date) from public;
grant execute on function public.owner_payment_summary(date, date) to authenticated;

commit;
