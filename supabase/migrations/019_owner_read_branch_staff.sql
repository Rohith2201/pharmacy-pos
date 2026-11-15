begin;

drop policy if exists profiles_select_same_store on public.profiles;

create policy profiles_select_same_store
on public.profiles for select
using (
  user_id = (select auth.uid())
  or public.current_user_role()::text = 'admin'
  or store_id = public.current_store_id()
  or (
    public.current_user_role()::text = 'owner'
    and public.is_store_owner(store_id)
  )
);

commit;
