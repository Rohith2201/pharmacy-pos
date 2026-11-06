alter table public.profiles
  add column active_store_id uuid references public.stores(id);

create table public.owner_store_access (
  user_id uuid not null references auth.users(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, store_id)
);

insert into public.owner_store_access (user_id, store_id)
select user_id, store_id
from public.profiles
where role = 'owner'
on conflict do nothing;

update public.profiles
set active_store_id = store_id
where active_store_id is null;

alter table public.owner_store_access enable row level security;

create or replace function public.current_store_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select p.active_store_id
      from public.profiles p
      where p.user_id = (select auth.uid())
        and p.active_store_id is not null
        and (
          p.role <> 'owner'
          or exists (
            select 1
            from public.owner_store_access a
            where a.user_id = p.user_id
              and a.store_id = p.active_store_id
          )
        )
    ),
    (
      select p.store_id
      from public.profiles p
      where p.user_id = (select auth.uid())
    )
  );
$$;

create or replace function public.is_store_owner(target_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.owner_store_access a on a.user_id = p.user_id
    where p.user_id = (select auth.uid())
      and a.store_id = target_store_id
      and p.role = 'owner'
  );
$$;

create policy owner_store_access_select
on public.owner_store_access for select
using (user_id = (select auth.uid()));

drop policy if exists stores_select_member on public.stores;
create policy stores_select_member
on public.stores for select
using (
  id = public.current_store_id()
  or (
    public.current_user_role() = 'owner'
    and exists (
      select 1 from public.owner_store_access a
      where a.user_id = (select auth.uid()) and a.store_id = stores.id
    )
  )
);

drop policy if exists profiles_select_same_store on public.profiles;
create policy profiles_select_same_store
on public.profiles for select
using (
  user_id = (select auth.uid())
  or store_id = public.current_store_id()
);

drop policy if exists profiles_update_owner on public.profiles;
create policy profiles_update_owner
on public.profiles for update
using (public.is_store_owner(store_id))
with check (
  public.is_store_owner(store_id)
  and (
    active_store_id is null
    or public.is_store_owner(active_store_id)
  )
);

create or replace function public.switch_store(target_store_id uuid)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  result public.profiles;
begin
  if public.current_user_role() <> 'owner'
     or not exists (
       select 1 from public.owner_store_access a
       where a.user_id = (select auth.uid())
         and a.store_id = target_store_id
     ) then
    raise exception 'You do not have owner access to this branch';
  end if;

  update public.profiles
  set active_store_id = target_store_id
  where user_id = (select auth.uid())
  returning * into result;

  return result;
end;
$$;

revoke all on function public.switch_store(uuid) from public;
grant execute on function public.switch_store(uuid) to authenticated;
