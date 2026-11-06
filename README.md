# Med & More Billing

Next.js App Router starter for an Indian retail store selling Medical and Fancy products. Currency is INR and totals use server-side numeric calculations.

## Run locally

1. Create a Supabase project.
2. Run the SQL files in `supabase/migrations/` in filename order in the Supabase SQL editor. Migration `010_billing_own_invoice_access.sql` keeps invoice history scoped to the billing user who created each bill, while owners and admins can view all invoices in their store. Migration `011_payment_summary_dashboard.sql` enables payment-type dashboard charts. Migration `012_invoice_prescription_address.sql` adds prescribed-by and address details to invoices.
3. Copy `.env.example` to `.env.local` and add the project URL and anon key.
4. Run `npm run dev`.

The interface includes a responsive dashboard, counter billing flow, product inventory, invoice history and settings. The migration provides multi-store profiles, RLS, invoice snapshots, safe store-scoped invoice numbering, transactional stock reduction, cancellation/stock restoration, and audit logging. The browser Supabase helper is available at `src/lib/supabase.ts`; it returns `null` until the environment variables are configured.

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

After running migrations `005_admin_dashboards.sql`, `006_admin_sales_history.sql`, and `007_admin_user_management.sql`, admins can use `/admin/dashboard`
for the combined branch view and open an individual branch from its card.

After running `007_admin_user_management.sql`, admins can assign an existing Supabase Auth user to a branch and role from `/admin/users`. New Auth accounts must still be created through Supabase Authentication; the admin page manages their application access.

## First owner

Create the first user in Supabase Auth (email/password), insert a `stores` row, then insert a matching `profiles` row with `role = 'owner'` and a `store_settings` row. Additional users can be invited from the owner settings flow once connected.
