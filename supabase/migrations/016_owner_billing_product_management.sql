begin;

drop policy if exists products_insert_owner on public.products;
create policy products_insert_owner
on public.products for insert
with check (
  public.current_user_role()::text in ('owner', 'billing', 'admin')
  and (
    public.current_user_role()::text = 'admin'
    or store_id = public.current_store_id()
  )
);

drop policy if exists products_update_owner on public.products;
create policy products_update_owner
on public.products for update
using (
  public.current_user_role()::text in ('owner', 'billing', 'admin')
  and (
    public.current_user_role()::text = 'admin'
    or store_id = public.current_store_id()
  )
)
with check (
  public.current_user_role()::text in ('owner', 'billing', 'admin')
  and (
    public.current_user_role()::text = 'admin'
    or store_id = public.current_store_id()
  )
);

commit;
