alter table public.products
  add column company text,
  add column batch text,
  add column manufacturing_date date,
  add column expiry_date date;

alter table public.products
  add constraint products_expiry_after_manufacturing
  check (
    manufacturing_date is null
    or expiry_date is null
    or expiry_date >= manufacturing_date
  );
