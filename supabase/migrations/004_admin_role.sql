alter type public.user_role add value if not exists 'admin';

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
          p.role::text = 'admin'
          or p.role::text <> 'owner'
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

drop policy if exists stores_select_member on public.stores;
create policy stores_select_member
on public.stores for select
using (
  public.current_user_role()::text = 'admin'
  or id = public.current_store_id()
  or (
    public.current_user_role()::text = 'owner'
    and exists (
      select 1
      from public.owner_store_access a
      where a.user_id = (select auth.uid())
        and a.store_id = stores.id
    )
  )
);

drop policy if exists profiles_select_same_store on public.profiles;
create policy profiles_select_same_store
on public.profiles for select
using (
  user_id = (select auth.uid())
  or public.current_user_role()::text = 'admin'
  or store_id = public.current_store_id()
);

drop policy if exists invoices_select_owner_or_today on public.invoices;
create policy invoices_select_owner_or_today
on public.invoices for select
using (
  store_id = public.current_store_id()
  and (
    public.current_user_role()::text in ('owner', 'admin')
    or (
      created_by = (select auth.uid())
      and created_at >= date_trunc('day', now())
    )
  )
);

drop policy if exists counters_select_owner on public.invoice_counters;
create policy counters_select_owner
on public.invoice_counters for select
using (
  public.current_user_role()::text = 'admin'
  or public.is_store_owner(store_id)
);

drop policy if exists audit_log_select_owner on public.audit_log;
create policy audit_log_select_owner
on public.audit_log for select
using (
  public.current_user_role()::text = 'admin'
  or public.is_store_owner(store_id)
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
  if public.current_user_role()::text <> 'admin'
     and (
       public.current_user_role()::text <> 'owner'
       or not exists (
         select 1
         from public.owner_store_access a
         where a.user_id = (select auth.uid())
           and a.store_id = target_store_id
       )
     ) then
    raise exception 'You do not have access to this branch';
  end if;

  update public.profiles
  set active_store_id = target_store_id
  where user_id = (select auth.uid())
  returning * into result;

  return result;
end;
$$;
