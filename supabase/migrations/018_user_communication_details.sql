begin;

alter table public.profiles
  add column if not exists contact_email text,
  add column if not exists phone_number text,
  add column if not exists address text;

update public.profiles as p
set contact_email = coalesce(p.contact_email, u.email),
    phone_number = coalesce(p.phone_number, u.phone)
from auth.users as u
where u.id = p.user_id
  and (p.contact_email is null or p.phone_number is null);

drop function if exists public.admin_upsert_user_profile(uuid, uuid, public.user_role, text);

create function public.admin_upsert_user_profile(
  target_user_id uuid,
  target_store_id uuid,
  target_role public.user_role,
  target_display_name text,
  target_contact_email text,
  target_phone_number text,
  target_address text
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

  insert into public.profiles (user_id, store_id, active_store_id, role, display_name, contact_email, phone_number, address)
  values (
    target_user_id,
    target_store_id,
    target_store_id,
    target_role,
    nullif(trim(target_display_name), ''),
    nullif(trim(target_contact_email), ''),
    nullif(trim(target_phone_number), ''),
    nullif(trim(target_address), '')
  )
  on conflict (user_id) do update
  set store_id = excluded.store_id,
      active_store_id = excluded.active_store_id,
      role = excluded.role,
      display_name = excluded.display_name,
      contact_email = excluded.contact_email,
      phone_number = excluded.phone_number,
      address = excluded.address,
      updated_at = now()
  returning * into result;

  return result;
end;
$$;

revoke all on function public.admin_upsert_user_profile(uuid, uuid, public.user_role, text, text, text, text) from public;
grant execute on function public.admin_upsert_user_profile(uuid, uuid, public.user_role, text, text, text, text) to authenticated;

commit;
