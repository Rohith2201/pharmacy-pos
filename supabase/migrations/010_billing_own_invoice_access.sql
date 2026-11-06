begin;

drop policy if exists invoices_select_store_members on public.invoices;
drop policy if exists invoices_select_owner_or_today on public.invoices;

create policy invoices_select_role_scoped
on public.invoices for select
using (
  store_id = public.current_store_id()
  and (
    public.current_user_role()::text in ('owner', 'admin')
    or (
      public.current_user_role()::text = 'billing'
      and created_by = (select auth.uid())
    )
  )
);

commit;
