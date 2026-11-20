begin;

-- 1. Extend store_settings with additional formatting and contact fields
alter table public.store_settings
  add column if not exists phone_number text,
  add column if not exists contact_email text,
  add column if not exists invoice_prefix text not null default 'INV-',
  add column if not exists invoice_title text not null default 'TAX INVOICE',
  add column if not exists terms_and_conditions text not null default 'Goods once sold cannot be returned without invoice. Consult registered medical practitioner before medicine intake.',
  add column if not exists paper_format text not null default 'a5',
  add column if not exists show_prescription_info boolean not null default true,
  add column if not exists show_tax_breakup boolean not null default true,
  add column if not exists show_drug_licence boolean not null default true,
  add column if not exists show_signatory boolean not null default true,
  add column if not exists signatory_label text not null default 'Authorized Signatory';

-- Ensure constraint on paper_format
alter table public.store_settings
  drop constraint if exists store_settings_paper_format_check;

alter table public.store_settings
  add constraint store_settings_paper_format_check
  check (paper_format in ('a5', 'a4', 'thermal'));

-- 2. Create user_preferences table
create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  auto_print_invoice boolean not null default false,
  sound_alerts boolean not null default true,
  compact_tables boolean not null default false,
  low_stock_alerts boolean not null default true,
  default_payment_mode text not null default 'Cash' check (default_payment_mode in ('Cash', 'UPI', 'Card')),
  default_date_range text not null default '30d' check (default_date_range in ('today', '7d', '30d', '90d')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Trigger for updated_at on user_preferences
drop trigger if exists user_preferences_touch_updated_at on public.user_preferences;
create trigger user_preferences_touch_updated_at
before update on public.user_preferences
for each row execute function public.touch_updated_at();

-- Enable RLS on user_preferences
alter table public.user_preferences enable row level security;

-- 3. RLS Policies on user_preferences
drop policy if exists user_preferences_select on public.user_preferences;
create policy user_preferences_select
on public.user_preferences for select
using (
  user_id = (select auth.uid())
  or public.current_user_role()::text = 'admin'
);

drop policy if exists user_preferences_insert on public.user_preferences;
create policy user_preferences_insert
on public.user_preferences for insert
with check (
  user_id = (select auth.uid())
  or public.current_user_role()::text = 'admin'
);

drop policy if exists user_preferences_update on public.user_preferences;
create policy user_preferences_update
on public.user_preferences for update
using (
  user_id = (select auth.uid())
  or public.current_user_role()::text = 'admin'
)
with check (
  user_id = (select auth.uid())
  or public.current_user_role()::text = 'admin'
);

-- 4. Update RLS policies on store_settings for admin and owners
drop policy if exists settings_select_member on public.store_settings;
create policy settings_select_member
on public.store_settings for select
using (
  public.current_user_role()::text = 'admin'
  or public.is_store_owner(store_id)
  or store_id = public.current_store_id()
);

drop policy if exists settings_insert_owner on public.store_settings;
create policy settings_insert_owner
on public.store_settings for insert
with check (
  public.current_user_role()::text = 'admin'
  or public.is_store_owner(store_id)
);

drop policy if exists settings_update_owner on public.store_settings;
create policy settings_update_owner
on public.store_settings for update
using (
  public.current_user_role()::text = 'admin'
  or public.is_store_owner(store_id)
)
with check (
  public.current_user_role()::text = 'admin'
  or public.is_store_owner(store_id)
);

-- 5. RPC function: admin_save_store_settings (admin can manage everything)
create or replace function public.admin_save_store_settings(
  target_store_id uuid,
  target_store_name text,
  target_address text,
  target_phone_number text,
  target_contact_email text,
  target_gstin text,
  target_drug_licence_no text,
  target_max_discount_percent numeric,
  target_invoice_prefix text,
  target_invoice_title text,
  target_invoice_footer text,
  target_terms_and_conditions text,
  target_paper_format text,
  target_show_prescription_info boolean,
  target_show_tax_breakup boolean,
  target_show_drug_licence boolean,
  target_show_signatory boolean,
  target_signatory_label text
)
returns public.store_settings
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_role text := public.current_user_role()::text;
  actor_id uuid := (select auth.uid());
  result public.store_settings;
begin
  if actor_role <> 'admin' then
    raise exception 'Permission denied: Only administrators can update all store settings';
  end if;

  if not exists (select 1 from public.stores where id = target_store_id) then
    raise exception 'Branch not found';
  end if;

  -- Update store display name in stores table
  if trim(coalesce(target_store_name, '')) <> '' then
    update public.stores
    set name = trim(target_store_name)
    where id = target_store_id;
  end if;

  -- Upsert store settings
  insert into public.store_settings (
    store_id,
    store_name,
    address,
    phone_number,
    contact_email,
    gstin,
    drug_licence_no,
    max_discount_percent,
    invoice_prefix,
    invoice_title,
    invoice_footer,
    terms_and_conditions,
    paper_format,
    show_prescription_info,
    show_tax_breakup,
    show_drug_licence,
    show_signatory,
    signatory_label
  ) values (
    target_store_id,
    coalesce(nullif(trim(target_store_name), ''), 'Medical Store'),
    coalesce(target_address, ''),
    nullif(trim(target_phone_number), ''),
    nullif(trim(target_contact_email), ''),
    nullif(trim(target_gstin), ''),
    nullif(trim(target_drug_licence_no), ''),
    least(greatest(coalesce(target_max_discount_percent, 5.0), 0.0), 100.0),
    coalesce(nullif(trim(target_invoice_prefix), ''), 'INV-'),
    coalesce(nullif(trim(target_invoice_title), ''), 'TAX INVOICE'),
    coalesce(nullif(trim(target_invoice_footer), ''), 'Thank you for shopping with us.'),
    coalesce(target_terms_and_conditions, ''),
    coalesce(target_paper_format, 'a5'),
    coalesce(target_show_prescription_info, true),
    coalesce(target_show_tax_breakup, true),
    coalesce(target_show_drug_licence, true),
    coalesce(target_show_signatory, true),
    coalesce(nullif(trim(target_signatory_label), ''), 'Authorized Signatory')
  )
  on conflict (store_id) do update
  set
    store_name = excluded.store_name,
    address = excluded.address,
    phone_number = excluded.phone_number,
    contact_email = excluded.contact_email,
    gstin = excluded.gstin,
    drug_licence_no = excluded.drug_licence_no,
    max_discount_percent = excluded.max_discount_percent,
    invoice_prefix = excluded.invoice_prefix,
    invoice_title = excluded.invoice_title,
    invoice_footer = excluded.invoice_footer,
    terms_and_conditions = excluded.terms_and_conditions,
    paper_format = excluded.paper_format,
    show_prescription_info = excluded.show_prescription_info,
    show_tax_breakup = excluded.show_tax_breakup,
    show_drug_licence = excluded.show_drug_licence,
    show_signatory = excluded.show_signatory,
    signatory_label = excluded.signatory_label,
    updated_at = now()
  returning * into result;

  insert into public.audit_log (
    store_id,
    actor_user_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) values (
    target_store_id,
    actor_id,
    'admin_store_settings_updated',
    'store_settings',
    target_store_id,
    jsonb_build_object(
      'store_name', result.store_name,
      'gstin', result.gstin,
      'drug_licence_no', result.drug_licence_no,
      'max_discount_percent', result.max_discount_percent,
      'invoice_prefix', result.invoice_prefix,
      'paper_format', result.paper_format
    )
  );

  return result;
end;
$$;

-- 6. RPC function: owner_save_store_settings (owner can manage few)
create or replace function public.owner_save_store_settings(
  target_store_id uuid,
  target_address text,
  target_phone_number text,
  target_contact_email text,
  target_invoice_footer text,
  target_paper_format text
)
returns public.store_settings
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_role text := public.current_user_role()::text;
  actor_id uuid := (select auth.uid());
  result public.store_settings;
begin
  if not (actor_role = 'admin' or (actor_role = 'owner' and public.is_store_owner(target_store_id))) then
    raise exception 'Permission denied: You do not have owner access to this branch';
  end if;

  if not exists (select 1 from public.store_settings where store_id = target_store_id) then
    -- Insert initial default row preserving default legal settings
    insert into public.store_settings (
      store_id,
      store_name,
      address,
      phone_number,
      contact_email,
      invoice_footer,
      paper_format
    )
    select
      target_store_id,
      s.name,
      coalesce(target_address, ''),
      nullif(trim(target_phone_number), ''),
      nullif(trim(target_contact_email), ''),
      coalesce(nullif(trim(target_invoice_footer), ''), 'Thank you for shopping with us.'),
      coalesce(target_paper_format, 'a5')
    from public.stores s
    where s.id = target_store_id;
  end if;

  -- Update ONLY the permitted fields (address, phone, email, invoice_footer, paper_format)
  update public.store_settings
  set
    address = coalesce(target_address, address),
    phone_number = nullif(trim(target_phone_number), ''),
    contact_email = nullif(trim(target_contact_email), ''),
    invoice_footer = coalesce(nullif(trim(target_invoice_footer), ''), invoice_footer),
    paper_format = coalesce(target_paper_format, paper_format),
    updated_at = now()
  where store_id = target_store_id
  returning * into result;

  insert into public.audit_log (
    store_id,
    actor_user_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) values (
    target_store_id,
    actor_id,
    'owner_store_settings_updated',
    'store_settings',
    target_store_id,
    jsonb_build_object(
      'address', result.address,
      'phone_number', result.phone_number,
      'contact_email', result.contact_email,
      'invoice_footer', result.invoice_footer,
      'paper_format', result.paper_format
    )
  );

  return result;
end;
$$;

revoke all on function public.admin_save_store_settings from public;
grant execute on function public.admin_save_store_settings to authenticated;

revoke all on function public.owner_save_store_settings from public;
grant execute on function public.owner_save_store_settings to authenticated;

commit;
