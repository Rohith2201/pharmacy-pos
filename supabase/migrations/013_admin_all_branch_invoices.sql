begin;

drop policy if exists invoices_select_role_scoped on public.invoices;
create policy invoices_select_role_scoped
on public.invoices for select
using (
  public.current_user_role()::text = 'admin'
  or (
    store_id = public.current_store_id()
    and (
      public.current_user_role()::text = 'owner'
      or (
        public.current_user_role()::text = 'billing'
        and created_by = (select auth.uid())
      )
    )
  )
);

commit;
