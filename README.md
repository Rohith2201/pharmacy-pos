# Sree Rama Medical & Fancy Stores

Next.js App Router retail billing application for Medical and Fancy products. Currency is INR and totals are calculated server-side.

## Run locally

1. Create a Supabase project.
2. Run every SQL file in `supabase/migrations/` in filename order in the Supabase SQL editor.
3. Copy `.env.example` to `.env.local` and add the project URL and anon key.
4. Install dependencies with `npm install`.
5. Start the development server with `npm run dev`.

The browser Supabase helper is available at `src/lib/supabase.ts`. It returns `null` until the environment variables are configured.

## Main features

- Billing counter with Cash, UPI, Card, discounts, customer details, prescribed-by, and address fields.
- Barcode entry by scanner, keyboard, or camera.
- Product label OCR for batch number and `MM/YYYY` manufacturing/expiry dates.
- Product categories: Medical and Fancy.
- Invoice history with PDF downloads, batch details, discounts, payment mode, address, and authorized signature.
- Owner dashboard with sales, inventory, payment-type pie chart, and payment revenue graph.
- Admin dashboard with all-branch summaries, historical sales, and payment analytics.
- Stock movement history and manual stock adjustments.
- Audit logging and branch-specific data access.

## Authentication and roles

Users sign in at `/sign-in` and are redirected based on their role:

- `owner`: dashboard, billing, products, invoices, customers, stock, audit, and settings.
- `billing`: dashboard, billing, products, and invoice history. Billing users can view/download only invoices they created.
- `admin`: `/admin/dashboard` plus branch, product, invoice, report, user, stock, audit, and settings supervision.

Owners can switch between linked branches from the sidebar. To link another store, run this as an owner in the SQL editor:

```sql
insert into public.owner_store_access (user_id, store_id)
values ('AUTH_USER_UUID', 'BRANCH_STORE_UUID')
on conflict do nothing;
```

Admins can supervise and switch between every branch. Assign an admin profile with:

```sql
update public.profiles
set role = 'admin'
where user_id = 'AUTH_USER_UUID';
```

After running migrations `005_admin_dashboards.sql`, `006_admin_sales_history.sql`, and `007_admin_user_management.sql`, admins can use `/admin/dashboard` for the combined branch view and open an individual branch from its card.

After running `007_admin_user_management.sql`, admins can assign an existing Supabase Auth user to a branch and role from `/admin/users`. New Auth accounts must still be created through Supabase Authentication; the admin page manages their application access.

Migrations `010_billing_own_invoice_access.sql`, `011_payment_summary_dashboard.sql`, and `012_invoice_prescription_address.sql` configure billing invoice visibility, payment charts, and invoice prescription/address fields.

## First owner

Create the first user in Supabase Auth (email/password), insert a `stores` row, then insert a matching `profiles` row with `role = 'owner'` and a `store_settings` row. Additional users can be invited from the owner settings flow once connected.
