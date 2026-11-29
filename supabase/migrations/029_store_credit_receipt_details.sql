begin;

create or replace function public.get_store_credit_receipt_details(
  credit_id_input uuid
)
returns table (
  store_name text,
  store_address text,
  original_invoice_no text,
  sales_return_no text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor_role text := public.current_user_role()::text;
  target_store_id uuid := public.current_store_id();
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to view store credit receipts';
  end if;

  return query
  select coalesce(nullif(trim(settings.store_name), ''), store_row.name)::text,
         coalesce(settings.address, '')::text,
         invoice_row.invoice_no,
         return_row.credit_note_no
  from public.store_credits credit_row
  join public.sales_returns return_row
    on return_row.id = credit_row.sales_return_id
  join public.invoices invoice_row
    on invoice_row.id = return_row.invoice_id
  join public.stores store_row
    on store_row.id = credit_row.store_id
  left join public.store_settings settings
    on settings.store_id = credit_row.store_id
  where credit_row.id = credit_id_input
    and (
      actor_role = 'admin'
      or credit_row.store_id = target_store_id
      or exists (
        select 1
        from public.owner_store_access access_row
        where access_row.user_id = auth.uid()
          and access_row.store_id = credit_row.store_id
      )
    );
end;
$$;

revoke all on function public.get_store_credit_receipt_details(uuid) from public, anon;
grant execute on function public.get_store_credit_receipt_details(uuid) to authenticated;

commit;
