create or replace function public.admin_upsert_user_profile(
  target_user_id uuid,
  target_store_id uuid,
  target_role public.user_role,
  target_display_name text
)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  result public.profiles;
begin
  if public.current_user_role()::text <> 'admin' then
    raise exception 'Only admins can manage users';
  end if;

  if not exists (select 1 from auth.users where id = target_user_id) then
    raise exception 'Auth user was not found';
  end if;

  if not exists (select 1 from public.stores where id = target_store_id) then
    raise exception 'Branch was not found';
  end if;

  insert into public.profiles (user_id, store_id, active_store_id, role, display_name)
  values (target_user_id, target_store_id, target_store_id, target_role, nullif(trim(target_display_name), ''))
  on conflict (user_id) do update
  set store_id = excluded.store_id,
      active_store_id = excluded.active_store_id,
      role = excluded.role,
      display_name = excluded.display_name,
      updated_at = now()
  returning * into result;

  return result;
end;
$$;

revoke all on function public.admin_upsert_user_profile(uuid, uuid, public.user_role, text) from public;
grant execute on function public.admin_upsert_user_profile(uuid, uuid, public.user_role, text) to authenticated;
