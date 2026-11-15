begin;

drop policy if exists owner_store_access_select on public.owner_store_access;

create policy owner_store_access_select
on public.owner_store_access for select
using (
  user_id = (select auth.uid())
  or public.current_user_role()::text = 'admin'
);

commit;
