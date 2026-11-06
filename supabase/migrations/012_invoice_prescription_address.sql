begin;

alter table public.invoices
  add column if not exists prescribed_by text,
  add column if not exists address text;

create or replace function public.create_invoice(
    line_items jsonb,
    customer_name_input text default null,
    customer_phone_input text default null,
    payment_mode_input public.invoice_payment_mode default 'Cash',
    discount_percent_input numeric default 0,
    prescribed_by_input text default null,
    address_input text default null
)
returns public.invoices
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_invoice public.invoices;
begin
  new_invoice := public.create_invoice(
    line_items,
    customer_name_input,
    customer_phone_input,
    payment_mode_input,
    discount_percent_input
  );

  update public.invoices
  set prescribed_by = nullif(trim(prescribed_by_input), ''),
      address = nullif(trim(address_input), '')
  where id = new_invoice.id
  returning * into new_invoice;

  return new_invoice;
end;
$$;

grant execute on function public.create_invoice(jsonb, text, text, public.invoice_payment_mode, numeric, text, text) to authenticated;

commit;
