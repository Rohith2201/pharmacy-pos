-- Seed 100 products for the selected store: 50 Medical and 50 Fancy.
delete from public.products
where store_id = 'c4666600-2b26-4786-bc2c-8392eb21cc6d'::uuid
  and barcode like '89012345%';

insert into public.products (
  store_id, name, barcode, company, batch, manufacturing_date,
  expiry_date, category, hsn_code, gst_rate, price, stock, low_stock_threshold
)
select
  'c4666600-2b26-4786-bc2c-8392eb21cc6d'::uuid,
  case when data.category = 'Medical'
    then 'Medical Product ' || lpad(data.product_no::text, 3, '0')
    else 'Fancy Product ' || lpad(data.product_no::text, 3, '0')
  end,
  '89012345' || lpad(data.product_no::text, 4, '0'),
  case when data.category = 'Medical'
    then (array['Sun Pharma', 'GSK', 'P&G', 'Dr Reddy''s', 'Reckitt'])[1 + ((data.product_no - 1) % 5)]
    else (array['Himalaya', 'Beiersdorf', 'Unilever', 'Lakme', 'Nivea'])[1 + ((data.product_no - 1) % 5)]
  end,
  data.category::text || '-BATCH-' || lpad(data.product_no::text, 3, '0'),
  make_date(2026, 1 + ((data.product_no - 1) % 12), 1),
  make_date(2028, 1 + ((data.product_no - 1) % 12), 1),
  data.category::public.product_category,
  case when data.category = 'Medical' then '30049099' else '33049990' end,
  case when data.category = 'Medical' then 5::numeric else 18::numeric end,
  case when data.category = 'Medical'
    then (20 + data.product_no * 2)::numeric
    else (100 + data.product_no * 5)::numeric
  end,
  (20 + ((data.product_no * 17) % 180)),
  10
from (
  select series.product_no, 'Medical' as category
  from generate_series(1, 50) as series(product_no)
  union all
  select series.product_no + 50, 'Fancy' as category
  from generate_series(1, 50) as series(product_no)
) as data
;
