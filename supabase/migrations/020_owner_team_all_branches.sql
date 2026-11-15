begin;

drop policy if exists profiles_select_same_store on public.profiles;

create policy profiles_select_same_store
on public.profiles for select
using (
  user_id = (select auth.uid())
  or public.current_user_role()::text = 'admin'
  or store_id = public.current_store_id()
);

create or replace function public.owner_team_members()
returns table (
  user_id uuid,
  display_name text,
  store_id uuid,
  store_name text,
  contact_email text,
  phone_number text,
  address text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.current_user_role()::text <> 'owner' then
    raise exception 'Only owners can view their team';
  end if;

  return query
  select
    p.user_id,
    p.display_name,
    p.store_id,
    s.name as store_name,
    p.contact_email,
    p.phone_number,
    p.address
  from public.owner_store_access as access
  join public.profiles as p
    on p.store_id = access.store_id
   and p.role::text = 'billing'
  join public.stores as s on s.id = p.store_id
  where access.user_id = (select auth.uid())
  order by p.display_name nulls last, s.name;
end;
$$;

revoke all on function public.owner_team_members() from public;
grant execute on function public.owner_team_members() to authenticated;

commit;
