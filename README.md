# Sree Rama Medical & Fancy Stores

A browser-based retail billing and inventory application for a medical and general store. It supports multiple branches, invoices, product stock, customer purchase history, staff access, and branch-level reporting. The currency is Indian rupees (INR); invoice totals, discounts, and stock changes are handled by PostgreSQL functions in Supabase.

This guide is for developers who want to run their own copy. You will need to create a Supabase project and configure its database before the application can save or retrieve real store data.

## Contents

- [What the app includes](#what-the-app-includes)
- [Technology](#technology)
- [Prerequisites](#prerequisites)
- [Run a local copy](#run-a-local-copy)
- [Create the first owner and branch](#create-the-first-owner-and-branch)
- [Add users and branches](#add-users-and-branches)
- [Roles and branch scope](#roles-and-branch-scope)
- [Routes](#routes)
- [Database migrations](#database-migrations)
- [Optional sample products](#optional-sample-products)
- [Run and deploy](#run-and-deploy)
- [Project layout](#project-layout)
- [Security notes](#security-notes)
- [Troubleshooting](#troubleshooting)

## What the app includes

- Billing with Cash, UPI, and Card payment methods, customer details, discounts, and invoice generation.
- Product catalog and inventory for Medical and Fancy categories, with barcode scanning and product-label OCR for batch and date entry.
- Expiry tracking for products nearing expiry and expired units still in stock.
- Product sales performance rankings by units and revenue, compared with current stock to identify slow sellers.
- Invoice history with individual PDF downloads and permitted cancellation.
- Customer purchase history, stock movement history, and audit events.
- Branch switching for owners. Owners with multiple branches start in the All branches view; owners with one branch start in their active branch. Branch-specific workflows such as billing and settings require a single selected branch.
- Admin reporting across branches, including sales summaries, invoices, products, stock changes, users, and branch hierarchy.
- Supabase Row Level Security (RLS) policies and database functions for role-aware data access and transactional billing.

## Technology

- Next.js App Router (`next` 16)
- React 19 and TypeScript
- Tailwind CSS 4
- Supabase Auth, PostgreSQL, and `@supabase/ssr`
- Vercel Web Analytics via `@vercel/analytics`, mounted in the root layout
- Recharts for dashboard charts
- jsPDF for invoice PDFs
- Tesseract.js and browser camera APIs for product-label OCR and barcode scanning

## Prerequisites

- Node.js 20.9 or later and npm. The installed Next.js version requires Node.js `>=20.9.0`.
- A Supabase project where you can use the SQL Editor and Authentication dashboard.
- Git, if you plan to clone or fork the repository.

## Run a local copy

### 1. Get the code and install dependencies

Clone or fork the repository, then run these commands from the project directory:

```bash
npm ci
```

`npm ci` installs the exact versions recorded in `package-lock.json`. Use `npm install` if you intentionally need to update the lockfile or dependencies.

### 2. Create a Supabase project

Create a project in Supabase. In **Project Settings → API**, copy the Project URL and the public anon key (or the project's publishable key if your Supabase project presents that format).

Create `.env.local` in the repository root. You can start from `.env.example`:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-public-anon-or-publishable-key
NEXT_PUBLIC_SITE_URL=https://your-production-domain.example
```

The Supabase values are public browser values. `NEXT_PUBLIC_SITE_URL` is the canonical production origin used by the sitemap and crawler rules. Never put a Supabase `service_role` secret in a `NEXT_PUBLIC_` variable or in client-side code. `.env.local` is ignored by Git; keep your own project's values there and enter them separately in your hosting provider for production.

The Supabase browser client is in `src/lib/supabase.ts`. If these values are absent, the UI enters demo mode and data is not saved to Supabase.

### 3. Create the database schema

In your Supabase project's **SQL Editor**, run every SQL file in `supabase/migrations/` exactly once, in ascending numeric filename order, from `001_billing_schema.sql` through `023_product_sales_performance.sql`.

The SQL migrations create the tables, functions, indexes, triggers, and RLS policies expected by the application. They are ordered changes to the schema: apply them all to a new project, and do not rerun an already-applied migration. If you are bringing an existing database up to date, run only migrations that database has not applied.

### 4. Create the first Auth user and owner profile

Create the first user in **Supabase → Authentication → Users → Add user**. Set an email and password, and copy that user's UUID. The app does not create Auth accounts; it signs in existing Supabase Auth users.

After all migrations have run, open the SQL Editor and run the following block. Replace the example store values and `AUTH_USER_UUID` with your own values. It creates a store, links the Auth user as its owner, grants the owner access to the store, and creates invoice settings. Run this only once for the initial owner/store.

```sql
do $$
declare
  owner_user_id uuid := 'AUTH_USER_UUID';
  new_store_id uuid;
begin
  insert into public.stores (store_code, name)
  values ('MAIN', 'My Medical Store')
  returning id into new_store_id;

  insert into public.profiles (
    user_id,
    store_id,
    active_store_id,
    role,
    display_name,
    contact_email
  ) values (
    owner_user_id,
    new_store_id,
    new_store_id,
    'owner',
    'Store Owner',
    (select email from auth.users where id = owner_user_id)
  );

  insert into public.owner_store_access (user_id, store_id)
  values (owner_user_id, new_store_id);

  insert into public.store_settings (
    store_id,
    store_name,
    address,
    invoice_footer,
    max_discount_percent
  ) values (
    new_store_id,
    'My Medical Store',
    'Enter your store address',
    'Thank you for shopping with us.',
    5.00
  );
end;
$$;
```

The email may also be entered later in the app's user communication fields. The owner can fill in store address, GSTIN, drug licence number, invoice footer, and discount limit in **Settings**.

### 5. Start the app

```bash
npm run dev
```

Open [http://localhost:3000/sign-in](http://localhost:3000/sign-in) and sign in with the Auth user email and password. The root route (`/`) redirects signed-in users to the dashboard for their role.

The sign-in page includes a password recovery flow. Add `http://localhost:3000/reset-password` and your production URL ending in `/reset-password` to **Supabase → Authentication → URL Configuration → Redirect URLs** so recovery emails can return users to the app.

## Add users and branches

### Add a billing user or another owner

1. Create the account in **Supabase → Authentication → Users** and copy the user's UUID.
2. Sign in to the app as an admin and open **Users and roles** at `/admin/users`.
3. Choose **Add user**, enter the existing Auth UUID, communication details, branch, and application role, then save.

The user management screen updates the application's `profiles` record; it does not create or invite Auth accounts. Supabase Auth remains responsible for account creation, passwords, email confirmation, and recovery. If you assign a user the `owner` role, also link that user to the branch in `owner_store_access`; the profile form does not create that branch-access row automatically. For example:

```sql
insert into public.owner_store_access (user_id, store_id)
select user_id, store_id
from public.profiles
where user_id = 'OWNER_AUTH_USER_UUID'
  and role = 'owner'
on conflict do nothing;
```

### Add a branch

Create the store and its invoice settings in Supabase, then link its owner in `owner_store_access`. This SQL block creates both records for an existing owner; replace the UUID and store details first:

```sql
do $$
declare
  branch_owner_id uuid := 'OWNER_AUTH_USER_UUID';
  new_branch_id uuid;
begin
  insert into public.stores (store_code, name)
  values ('BR2', 'Second Medical Store')
  returning id into new_branch_id;

  insert into public.store_settings (store_id, store_name, address)
  values (new_branch_id, 'Second Medical Store', 'Enter branch address');

  insert into public.owner_store_access (user_id, store_id)
  values (branch_owner_id, new_branch_id)
  on conflict do nothing;
end;
$$;
```

Use a unique `store_code` for every branch. Owners only see branches linked to their Auth user in `owner_store_access`. Admin branch and user pages can view branch assignments; the user screen assigns a user's primary profile branch and does not provide an Auth invitation flow.

### Bootstrap an administrator

Create the admin account in Supabase Auth. Then use the admin profile form if an administrator already exists, or assign the initial admin in SQL. `profiles.store_id` is required, so assign an existing branch UUID:

```sql
insert into public.profiles (user_id, store_id, active_store_id, role, display_name)
values (
  'ADMIN_AUTH_USER_UUID',
  'EXISTING_BRANCH_UUID',
  'EXISTING_BRANCH_UUID',
  'admin',
  'Store Administrator'
)
on conflict (user_id) do update
set role = excluded.role,
    store_id = excluded.store_id,
    active_store_id = excluded.active_store_id,
    display_name = excluded.display_name;
```

Keep the UUIDs in quotes and replace both placeholders. Once that admin can sign in, use `/admin/users` to add or update other users.

## Roles and branch scope

| Role | Access |
|---|---|
| `owner` | Dashboard, billing, products, expiry tracking, product sales performance, invoice history, customer history, stock movements, audit log, settings, and team directory for linked branches. With multiple linked branches, the initial scope is All branches; a manually selected branch remains selected until changed. |
| `billing` | Dashboard, billing, products, expiry tracking, and invoice history for the active branch. Invoice visibility and cancellation are limited by database rules; billing users can see/download only invoices they created. |
| `admin` | Admin dashboard, branches and branch hierarchy, cross-branch products, expiry tracking, product sales performance, invoices, reports, users, stock movements, audit log, and admin settings. |

The branch selector in the sidebar changes the shared owner data scope across pages. Creating an invoice and editing store settings operate on one branch at a time. Product records and stock history show a branch label in All branches mode. Sidebar destinations are grouped under Inventory, Analytics, Records, and Management. Admin actions are governed by database role checks and RLS, not only by whether a page link is visible.

## Routes

| Route | Access | Purpose |
|---|---|---|
| `/sign-in` | Public | Sign in with an existing Supabase Auth account |
| `/forgot-password` | Public | Request a password reset email |
| `/reset-password` | Public recovery link | Set a new password after opening a valid reset email link |
| `/` | Signed-in users | Redirect to the user's dashboard |
| `/dashboard` | Owner, billing | Store dashboard; owner All branches mode includes branch comparison |
| `/billing` | Owner, billing | Create a single-branch invoice |
| `/products` | Owner, billing | View and manage products permitted for the current role |
| `/expiry-tracking` | Owner, billing, admin | Review products expiring within 90 days and expired stock; owners and admins can filter across branches |
| `/product-performance` | Owner, admin | Rank products by units sold or revenue and compare sales with current stock; supports date and branch filters |
| `/invoices` | Owner, billing | Invoice history, view, download, and permitted cancellation |
| `/customers` | Owner, admin | Search customer purchase history |
| `/stock-movements` | Owner, admin | Review movements and adjust stock |
| `/audit-log` | Owner, admin | Review activity records |
| `/settings` | Owner | Edit active branch invoice and store settings |
| `/team` | Owner | View staff assigned to all linked branches; filter by branch |
| `/admin/dashboard` | Admin | All-branch sales and inventory dashboard |
| `/admin/branches` | Admin | Branch directory |
| `/admin/branch/[storeId]` | Admin | Individual branch metrics and hierarchy |
| `/admin/stores/[storeId]` | Admin | Legacy branch detail route |
| `/admin/products` | Admin | Search, filter, add, edit, remove, and adjust products across branches |
| `/admin/invoices` | Admin | Search, view, and download branch invoices |
| `/admin/reports` | Admin | Date-range branch reports |
| `/admin/users` | Admin | Assign existing Auth users to application roles and branches |
| `/admin/settings` | Admin | View platform branch coverage |

The sidebar keeps Dashboard and Billing as direct links. Inventory contains product, expiry, and stock-movement pages; Analytics contains product performance and admin reports; Records contains invoices, customer history, and audit events; Management contains branches, users, team, and settings.

The shared shell and navigation are in `src/components/app-shell.tsx`; route pages are in `src/app/`.

## Database migrations

Run these in order. The migrations are the source of truth for the app's schema and security policies.

| File | Purpose |
|---|---|
| `001_billing_schema.sql` | Core stores, profiles, products, invoices, billing functions, RLS, and audit history |
| `002_product_inventory_fields.sql` | Product company, batch, manufacturing/expiry dates, and inventory metadata |
| `003_owner_branch_switching.sql` | Owner branch access, active branch, and branch switching |
| `004_admin_role.sql` | Admin role and admin access policies/functions |
| `005_admin_dashboards.sql` | Admin per-branch summary functions |
| `006_admin_sales_history.sql` | Admin daily sales history |
| `007_admin_user_management.sql` | Admin profile assignment for existing Auth users |
| `008_stock_movements.sql` | Stock movement table, trigger, and manual adjustment function |
| `009_billing_invoice_download_access.sql` | Invoice read access for store members |
| `010_billing_own_invoice_access.sql` | Role-specific invoice visibility |
| `011_payment_summary_dashboard.sql` | Payment-mode summaries |
| `012_invoice_prescription_address.sql` | Prescriber and customer address fields on invoices |
| `013_admin_all_branch_invoices.sql` | Admin invoice access across branches |
| `014_admin_product_management.sql` | Admin cross-branch product access |
| `015_admin_cross_branch_stock_adjustment.sql` | Admin stock adjustment for a selected branch product |
| `016_owner_billing_product_management.sql` | Product add/update permissions for owner and billing roles |
| `017_admin_view_owner_branches.sql` | Admin visibility of owner branch assignments |
| `018_user_communication_details.sql` | User email, phone, and address fields; profile upsert updates |
| `019_owner_read_branch_staff.sql` | Owner profile visibility across owned branches |
| `020_owner_team_all_branches.sql` | Owner staff directory across all assigned branches |
| `021_owner_all_branch_summaries.sql` | Owner combined and per-branch sales/inventory summaries |
| `022_owner_global_all_branches.sql` | Owner all-branch reads, payment summary, and cross-branch stock adjustment |
| `023_product_sales_performance.sql` | Role-checked owner/admin product sales aggregation with date and branch filters and current stock |

## Optional sample products

`supabase/seed.sql` inserts 100 demo products, split between Medical and Fancy. It also deletes matching demo barcodes for one hard-coded store UUID before inserting, so it is **not a general-purpose or production seed script**.

Before using it, inspect the file, replace the hard-coded UUID with the UUID of your test branch, and run it only against a development database where replacing those matching demo rows is safe. Do not run it against a production store without adapting and reviewing the delete statement.

## Run and deploy

Available npm scripts:

```bash
npm run dev      # Local development server
npm run lint     # ESLint
npm run build    # Production build
npm start        # Serve a production build
```

For a Vercel deployment, import the repository, set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `NEXT_PUBLIC_SITE_URL` in the project's environment settings, and deploy. Set the site URL to the production domain without a trailing path, for example `https://store.example.com`. Apply the migrations to the target Supabase database before using the deployed app. Configure the Supabase Auth site URL and allowed redirect URLs for the deployed domain and local development domain.

Vercel Web Analytics is included through the `@vercel/analytics` dependency and the `<Analytics />` component in `src/app/layout.tsx`. To collect and view page-view data, open the project's **Analytics** section in the Vercel dashboard and enable Web Analytics. If you enable it after a deployment, deploy the app again. See the [Vercel Web Analytics guide](https://vercel.com/docs/analytics/quickstart) for setup details.

The public sitemap at `/sitemap.xml` lists the store home page and sign-in page. `/robots.txt` points crawlers to it, allows those public pages, and disallows authenticated routes and password recovery forms. `/crawlers.txt` is a brief supplemental note; `robots.txt` is the crawler policy understood by search engines.

Camera-based scanning needs browser camera permission and a secure context; localhost and HTTPS deployments are supported by modern browsers. Barcode text entry remains available without camera access.

## Project layout

```text
src/app/                  Next.js route pages and page-specific UI
src/components/           Shared shell, context, scanners, and selectors
src/lib/supabase.ts       Supabase browser client
supabase/migrations/      Ordered SQL schema and policy changes
supabase/seed.sql         Optional development sample products
```

The app-wide data state and owner branch scope are managed in `src/components/app-provider.tsx`. Product, invoice, stock, and role-specific access rules are enforced in Supabase as well as reflected in the user interface.

## Security notes

- The browser uses only the Supabase project URL and public anon/publishable key. Keep `service_role` credentials on a trusted server and out of this Next.js client application.
- Keep the migration RLS policies and security-definer function checks in place. Do not treat hiding a route or button as database authorization.
- Create Auth identities through Supabase Authentication. An application `profiles` row associates an existing Auth UUID with a store and role.
- Review access policies and the sample seed script before adapting this project for real customer or business data.

## Troubleshooting

| Symptom | Check |
|---|---|
| App says Supabase is not configured | Confirm `.env.local` exists in the project root and contains the two correctly named public variables, then restart `npm run dev`. |
| Sign-in works but a user sees an access message | Confirm the Auth UUID has a `public.profiles` row with the intended role and an existing `store_id`. |
| Owner cannot see a second branch | Confirm there is an `owner_store_access` row linking that owner UUID to the branch, and that migrations through 023 were applied. |
| Database reports a missing function, column, or policy | Apply the missing migration files in order. Avoid rerunning earlier non-idempotent migrations on a database that already has them. |
| Admin user form says Auth user was not found | Create the identity in Supabase Authentication first and copy its UUID exactly. |
| Product or invoice data is empty | Check the active branch, the row's `store_id`, whether the product is active, user role, RLS policy, and whether all migrations are applied. |
| Camera scan does not open | Grant camera permission and use localhost or HTTPS; use barcode search/input if the device has no camera. |
