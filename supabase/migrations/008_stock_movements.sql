begin;

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  actor_user_id uuid references auth.users(id) on delete set null,
  quantity_change integer not null check (quantity_change <> 0),
  stock_before integer not null check (stock_before >= 0),
  stock_after integer not null check (stock_after >= 0),
  reason text not null,
  created_at timestamptz not null default now(),
  constraint stock_movement_math check (stock_after = stock_before + quantity_change)
);

create index stock_movements_store_created_idx
  on public.stock_movements(store_id, created_at desc);

alter table public.stock_movements enable row level security;

create policy stock_movements_select_owner_or_admin
on public.stock_movements for select
using (
  public.current_user_role()::text = 'admin'
  or public.is_store_owner(store_id)
);

create or replace function public.log_product_stock_movement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  change integer := new.stock - old.stock;
  movement_reason text := coalesce(
    nullif(current_setting('app.stock_movement_reason', true), ''),
    'Inventory updated'
  );
  actor uuid := (select auth.uid());
begin
  if change = 0 then return new; end if;

  insert into public.stock_movements (
    store_id, product_id, product_name, actor_user_id,
    quantity_change, stock_before, stock_after, reason
  ) values (
    new.store_id, new.id, new.name, actor,
    change, old.stock, new.stock, movement_reason
  );

  insert into public.audit_log (store_id, actor_user_id, action, entity_type, entity_id, metadata)
  values (
    new.store_id, actor, 'stock_changed', 'product', new.id,
    jsonb_build_object(
      'product_name', new.name,
      'quantity_change', change,
      'stock_before', old.stock,
      'stock_after', new.stock,
      'reason', movement_reason
    )
  );
  return new;
end;
$$;

create trigger products_log_stock_movement
after update of stock on public.products
for each row when (old.stock is distinct from new.stock)
execute function public.log_product_stock_movement();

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
  target_store uuid := public.current_store_id();
  product_row public.products;
  movement public.stock_movements;
  reason_value text := trim(coalesce(reason_input, ''));
begin
  if actor is null or target_store is null then
    raise exception 'You must be signed in with a store profile';
  end if;
  if not (public.is_store_owner(target_store) or public.current_user_role()::text = 'admin') then
    raise exception 'Only owners or admins can adjust stock';
  end if;
  if quantity_change_input = 0 then
    raise exception 'Stock adjustment cannot be zero';
  end if;
  if length(reason_value) < 3 then
    raise exception 'Please provide a reason of at least 3 characters';
  end if;

  select * into product_row
  from public.products
  where id = target_product_id and store_id = target_store
  for update;
  if product_row.id is null then
    raise exception 'Product was not found in the active branch';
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

commit;
