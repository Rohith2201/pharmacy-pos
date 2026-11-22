begin;

alter table public.products
  add column if not exists schedule_type text check (schedule_type in ('H1', 'H'));

comment on column public.products.schedule_type is 'Regulatory drug schedule (H1 for monitored antibiotics/habit-forming, H for prescription, null for OTC/General)';

commit;
