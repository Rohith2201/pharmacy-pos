# Sree Rama Medical & Fancy Stores

A modern, comprehensive browser-based retail billing, inventory management, and pharmacy compliance application designed for medical and general fancy stores. It supports multi-branch operations, real-time inventory tracking, statutory drug regulatory registers (Schedule H & H1), distributor purchase order generation, doctor/prescriber performance analytics, and role-based staff access. 

The primary currency is Indian Rupees (INR); all billing totals, tax calculations, discounts, and inventory deductions are executed safely through transactional PostgreSQL functions and Row Level Security (RLS) policies in Supabase.

---

## Contents

- [Core Capabilities](#core-capabilities)
- [Technology Stack](#technology-stack)
- [Prerequisites](#prerequisites)
- [Local Development Setup](#local-development-setup)
- [Creating the Initial Owner and Store](#creating-the-initial-owner-and-store)
- [Roles and Access Control](#roles-and-access-control)
- [Application Routes](#application-routes)
- [Key Feature Modules](#key-feature-modules)
  - [1. Schedule H / H1 Drug Regulatory Register](#1-schedule-h--h1-drug-regulatory-register)
  - [2. Low-Stock Reorder & Distributor Purchase Orders (PO)](#2-low-stock-reorder--distributor-purchase-orders-po)
  - [3. Doctor & Prescriber Analytics](#3-doctor--prescriber-analytics)
  - [4. Invoice Formats & Audio Feedback](#4-invoice-formats--audio-feedback)
  - [5. Cancellations Audit & Tracking](#5-cancellations-audit--tracking)
  - [6. Store Credits, Purchase Receiving & Register Close](#6-store-credits-purchase-receiving--register-close)
  - [7. Customer SMS Receipts & Data Export](#7-customer-sms-receipts--data-export)
- [Database Migrations](#database-migrations)
- [Production Deployment](#production-deployment)
- [Project Architecture](#project-architecture)
- [Security Guidelines](#security-guidelines)
- [Troubleshooting](#troubleshooting)

---

## Core Capabilities

- **Retail POS & Billing:** Fast barcode scanning, camera label OCR (batch/expiry extraction), audio beep feedback, customizable discount limits, and multiple payment methods (Cash, UPI, Card).
- **Multi-Format Invoicing:** 1-click printable and downloadable invoices in **Thermal (80mm)**, **A4 Sheet**, and **A5 Sheet** layouts with distinct brand and branch headers.
- **Regulatory Compliance (Schedule H / H1):** Statutory drug registers maintained under Rule 65(9) & Rule 65(4)(4) of the Drugs & Cosmetics Rules, 1945. Exports to formal landscape inspection PDFs and Excel workbooks.
- **Item-Level Sales Returns & Credit Notes:** Partial patient returns for unused strips/bottles when prescriptions change. Pick returnable items, choose refund mode (Cash, UPI, Store Credit), restock inventory back to active stock automatically, and print/download formal Credit Note memos.
- **Automated Reordering & PO Generation:** Identifies depleted items (`stock <= threshold` or zero stock) and fast-moving items sold in the last 7 days. Groups by distributor/company and generates formal Purchase Order PDFs and `.xlsx` sheets.
- **Doctor / Prescriber Insights:** Deep analytics tracking top prescribing doctors, revenue per prescriber, prescription volume, and frequently prescribed medicines per clinic (`/doctor` and `/doctor/[slug]`).
- **Store Analytics & Performance:** Daily revenue trends, payment mode breakdowns, and product velocity rankings (fast-moving vs. dead stock).
- **Invoice Cancellations Tracker:** Reason breakdown, temporal cancellation trends, and staff audit log.
- **Store Credit Ledger:** Issue credit for returns, redeem balances during checkout, configure expiry and branch redemption policy, and review adjustments and reconciliation.
- **Purchase Order Receiving:** Track ordered and received quantities, supplier batches, and expiry dates while updating inventory.
- **Daily Register Close:** Reconcile expected Cash, UPI, and Card totals against counted amounts, with notes for variances and handovers.
- **Consent-Based SMS Receipts:** Record customer consent and delivery outcomes for invoice receipts; owners and admins can review the SMS log.
- **Operational Records:** Shared search, filters, pagination, and in-app notifications across supported workflows.
- **Branch Data Export:** Download branch inventory, invoices, returns, stock movements, purchase orders, daily closes, settings, and SMS logs as JSON.
- **Multi-Branch Operations:** Real-time branch switching for owners and consolidated platform management for administrators.

---

## Technology Stack

- **Framework:** Next.js App Router (`next` 16)
- **UI & Styling:** React 19, TypeScript, Tailwind CSS 4, Lucide React icons
- **Backend & Database:** Supabase Auth, PostgreSQL 15+, Supabase SSR (`@supabase/ssr`)
- **Data Visualization:** Recharts for analytics and performance dashboards
- **Document Generation:** jsPDF for invoices, purchase orders, and statutory inspection registers
- **Spreadsheets:** SheetJS (`xlsx`) for `.xlsx` export of purchase orders and drug registers
- **Vision & Scanning:** Tesseract.js and HTML5 Camera APIs for optical label and barcode recognition
- **Telemetry:** Vercel Web Analytics (`@vercel/analytics`)

---

## Prerequisites

- **Node.js:** `>=20.9.0` and npm.
- **Supabase Account:** Access to a Supabase project with SQL Editor and Authentication dashboard enabled.
- **Browser Camera & HTTPS:** Required for camera-based barcode scanning in production. Localhost is supported out of the box.

---

## Local Development Setup

### 1. Clone Repository and Install Dependencies

```bash
git clone https://github.com/your-username/sree-rama.git
cd sree-rama
npm ci
```

### 2. Configure Environment Variables

Create a `.env.local` file in the root directory:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-or-publishable-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
TWILIO_ACCOUNT_SID=your-twilio-account-sid
TWILIO_AUTH_TOKEN=your-twilio-auth-token
TWILIO_FROM_NUMBER=+10000000000
```

> **Note:** Never expose the Supabase `service_role` key in client environment variables. All operations in the application are secured by database-level Row Level Security (RLS) policies.

### 3. Run Database Migrations

In your Supabase project's **SQL Editor**, run all SQL migration scripts located in `supabase/migrations/` sequentially in ascending numeric order:

- All SQL migration scripts in `supabase/migrations/` through `030_operations_workflows.sql`.

The latest operations migration adds purchase order receiving, batch snapshots, register closes, SMS consent and delivery logs. SMS receipts require the Twilio variables above; without them, checkout still completes and reports that the SMS was not sent.

The migration directory contains two files prefixed `027`. Apply the files in dependency order: `027_net_sales_and_returns_summary.sql`, then `027_store_credit_ledger.sql`, followed by `028_store_credit_management.sql`, `029_store_credit_receipt_details.sql`, and `030_operations_workflows.sql`.

---

## Creating the Initial Owner and Store

1. In the Supabase Dashboard, navigate to **Authentication → Users → Add user**. Create a user with email and password, then copy the generated **User UID**.
2. In the Supabase **SQL Editor**, execute the bootstrap script below (replace `'AUTH_USER_UUID'` with the copied UID):

```sql
do $$
declare
  owner_user_id uuid := 'AUTH_USER_UUID';
  new_store_id uuid;
begin
  insert into public.stores (store_code, name)
  values ('MAIN', 'Sree Rama Medical & Fancy Stores')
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
    'Sree Rama Medical & Fancy Stores',
    'Main Road, Store Location',
    'Thank you for your visit. Get well soon!',
    10.00
  );
end;
$$;
```

3. Start the development server:

```bash
npm run dev
```

Visit [http://localhost:3000/sign-in](http://localhost:3000/sign-in) and log in with your credentials.

---

## Roles and Access Control

| Role | Permitted Workspaces & Capabilities |
|---|---|
| **`owner`** | Full access to linked branches: Dashboard, Billing, Inventory, Expiry Tracking, Reorder & POs, Product Performance, Doctor Insights, Sales Analytics, Invoice History, Customer Ledger, Cancellations, Stock Movements, Audit Log, Settings, and Staff Directory. Multi-branch owners can toggle between individual branches or aggregate across all branches. |
| **`billing`** | Scoped operational access to the assigned branch: Dashboard, Billing, Product Lookup, Expiry Tracking, and Invoice History (limited to their own created invoices). Restricted from administrative settings, team management, and financial summaries. |
| **`admin`** | Platform-wide administrator console: Cross-branch dashboard, Branch hierarchy management, Product management, Centralized Invoices, Reports, User assignment, Regulatory Registers, and System Configuration. |

---

## Application Routes

### Public Routes
- `/sign-in` — Secure user authentication
- `/forgot-password` — Password reset request
- `/reset-password` — Password recovery completion

### Operational & Staff Workspace (Owner & Billing)
- `/dashboard` — Store operational metrics and sales overview
- `/billing` — Fast POS checkout with barcode scanner, cart line edits, and instant invoice generation
- `/invoices` — Invoice history with PDF printing (A4, A5, Thermal) and cancellation workflow
- `/returns` — Item-level sales returns, credit notes, and refund or store-credit processing
- `/register-close` — Daily Cash, UPI, and Card reconciliation against active invoices
- `/store-credits` — Search credit balances, review activity, and view reconciliation

### Inventory & Supply Chain
- `/products` — Live product catalog, stock counts, batch numbers, and manual Drug Schedule tagging
- `/expiry-tracking` — Near-expiry (90-day window) and expired stock management
- `/reorder` — Low-stock reorder dashboard and distributor Purchase Order (PO) generator
- `/stock-movements` — Detailed stock audit trails (sales, manual adjustments, returns)
- Purchase orders can be received from the reorder workflow, including received quantities and batch/expiry details.

### Performance & Clinical Insights
- `/product-performance` — Sales velocity, fast-moving items, and slow-seller detection
- `/doctor` — Prescriber analytics directory, revenue rankings, and prescription volumes
- `/doctor/[slug]` — Individual doctor profile, 90-day prescription trends, top prescribed medicines, and patient bill log

### Analytics & Compliance Records
- `/analytics` — Sales velocity trends, revenue by payment mode (Cash, UPI, Card, Credit), and average basket value
- `/schedule-h` — Statutory Schedule H & H1 Drug Regulatory Register with landscape PDF and Excel export
- `/cancellations` — Invoice cancellation audit log with reason metrics and breakdown charts
- `/customers` — Customer purchase history lookup by phone or name
- `/audit-log` — Administrative audit events
- `/sms-log` — Consent-based receipt delivery results (owner/admin)

### Management & Configuration
- `/settings` — Store details, D.L. number, GSTIN, invoice paper layout (A4/A5/Thermal), and scanner audio preferences
- `/settings/store-credits` — Store-credit expiry and branch redemption policy
- `/settings/data` — Download a JSON branch data export (owner/admin)
- `/team` — Store staff directory across assigned branches
- `/admin/*` — Centralized administration console (Branches, Users, Cross-Branch Reports, Global Settings)

---

## Key Feature Modules

### 1. Schedule H / H1 Drug Regulatory Register
Maintained in accordance with Indian drug regulatory statutes (**Rule 65(9) & Rule 65(4)(4) of the Drugs & Cosmetics Rules, 1945**):
- **Manual Regulatory Tagging:** In the Product Master, medicines can be categorized as `Schedule H`, `Schedule H1`, or `None / OTC`.
- **Automatic Sales Capture:** Whenever a scheduled medicine is dispensed under an active prescription bill, the system logs the sale with Patient Name, Address/Phone, Doctor Name, Batch Number, Quantity, and Date.
- **Formal Inspection PDF:** Generates a landscape A4 inspection document containing the pharmacy's Drug Licence Number, GSTIN, store address, statutory tabular entries, and formal **Registered Pharmacist** and **Drug Inspector** signature verification lines.
- **Excel Export:** 1-click download of the complete logbook in `.xlsx` format.

### 2. Low-Stock Reorder & Distributor Purchase Orders (PO)
Eliminates stockouts and manual daily inventory counting:
- **Automatic Depletion Scan:** Flags items where `stock <= low_stock_threshold` or items with zero stock.
- **7-Day Sales Velocity:** Calculates units sold over the trailing 7 days to suggest optimal reorder quantities.
- **Company Grouping:** Automatically groups required items by pharmaceutical manufacturer/distributor (e.g. *Sun Pharma, Cipla, Mankind, Abbott*).
- **Interactive Adjustments:** Cashiers and owners can adjust quantities inline, select/unselect items, and calculate estimated PO costs.
- **1-Click PO Export:** Generates an official Purchase Order PDF (with P.O. Number, vendor recipient, itemized table, and stamp block) or formatted Excel spreadsheet.

### 3. Doctor & Prescriber Analytics
Leverages the `prescribed_by` field captured during billing:
- **All-Doctor Directory (`/doctor`):** Ranks prescribers by total revenue driven, bill volume, and average order size.
- **Drill-Down Profile (`/doctor/[slug]`):** Dedicated prescriber page showing daily/monthly prescription trends, a breakdown of the doctor's top prescribed medicines (units and revenue share), and a chronological invoice log.

### 4. Invoice Formats & Audio Feedback
- **Thermal Print Mode:** Optimized 80mm continuous roll layout for thermal POS receipt printers.
- **A4 & A5 Sheet Mode:** Clean, tabular tax invoices with detailed CGST/SGST tax breakups, drug licence info, and signature blocks.
- **Store vs. Branch Distinction:** Clearly displays the brand name (*Sree Rama Medical & Fancy Stores*) alongside the specific branch name.
- **Barcode Audio Feedback:** Audio scan beep utility integrated into camera and USB handheld barcode scans.

### 5. Cancellations Audit & Tracking
- **Cancellation Reason Logging:** Requires a mandatory cancellation note on invoice voiding.
- **Audit Dashboard (`/cancellations`):** Tracks cancellation counts, total value voided, top cancellation reasons, and the identity of the staff member who executed the cancellation.

### 6. Store Credits, Purchase Receiving & Register Close
- **Store Credit:** Refund a return as store credit, apply eligible balances at checkout, and manage expiry, cross-branch policy, voids, redemption reversals, and reconciliation.
- **Purchase Order Receiving:** Record partial or full supplier deliveries, including item quantities and batch/expiry details, against an existing order.
- **Daily Register Close:** Save counted Cash, UPI, and Card totals for a business date and compare them with active invoice totals.

### 7. Customer SMS Receipts & Data Export
- **SMS Consent:** Save customer opt-in status and send invoice receipts only when consent is recorded. Twilio credentials are required; checkout remains saved if SMS delivery fails.
- **SMS Delivery Log (`/sms-log`):** Owners and admins can inspect sent and failed receipt records.
- **Backup & Export (`/settings/data`):** Owners and admins can download branch records in JSON, including customer and sales information.

---

## Database Migrations

All schema changes and security policies are versioned in `supabase/migrations/`:

| Migration | Scope & Description |
|---|---|
| `001_billing_schema.sql` | Core schema: `stores`, `profiles`, `products`, `invoices`, `invoice_items`, RLS, and triggers |
| `002_product_inventory_fields.sql` | Product company, batch number, manufacturing date, and expiry date |
| `003_owner_branch_switching.sql` | Multi-branch switching functions and `owner_store_access` |
| `004_admin_role.sql` — `007_admin_user_management.sql` | Administrator role, per-branch summaries, sales history, and user administration |
| `008_stock_movements.sql` | Stock movements table, automated ledger triggers, and stock adjustment RPC |
| `009_billing_invoice_download_access.sql` — `010_billing_own_invoice_access.sql` | Role-based invoice visibility and download restrictions |
| `011_payment_summary_dashboard.sql` | Aggregated payment method summaries (Cash, UPI, Card) |
| `012_invoice_prescription_address.sql` | Doctor prescriber and customer address fields on invoices |
| `013_admin_all_branch_invoices.sql` — `017_admin_view_owner_branches.sql` | Admin cross-branch management, stock adjustments, and store views |
| `018_user_communication_details.sql` — `020_owner_team_all_branches.sql` | Communication details and owner multi-branch team visibility |
| `021_owner_all_branch_summaries.sql` — `022_owner_global_all_branches.sql` | Owner all-branches consolidated views and payment analytics |
| `023_product_sales_performance.sql` | Aggregated product sales performance function with stock comparisons |
| `024_settings_management.sql` | Store settings, invoice formatting preferences, and user preferences |
| `025_product_schedule_type.sql` | Statutory drug schedule classification (`H1`, `H`) on products |
| `026_sales_returns_credit_notes.sql` | Sales returns, partial item returns, credit notes, and atomic restock RPC |
| `027_net_sales_and_returns_summary.sql` | Net sales revenue calculation deducting sales returns across all dashboards |
| `027_store_credit_ledger.sql` | Store-credit balances, issuance on returns, and checkout redemption |
| `028_store_credit_management.sql` | Credit expiry, same-branch or all-branch policy, voids, reversals, and reconciliation |
| `029_store_credit_receipt_details.sql` | Authorized store-credit receipt details |
| `030_operations_workflows.sql` | Lot snapshots, purchase order receiving, daily register closes, SMS consent, and delivery logs |

---

## Production Deployment

### Vercel Deployment
1. Push your code to a Git repository (GitHub/GitLab).
2. Import the project into Vercel.
3. Configure the Production Environment Variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_SITE_URL` (e.g. `https://billing.sreerama.com`)
   - `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM_NUMBER` (to enable consent-based invoice SMS)
4. In your Supabase Dashboard under **Authentication → URL Configuration**, add your production domain to the **Redirect URLs**.
5. Deploy.

---

## Project Architecture

```text
src/
├── app/
│   ├── admin/                # Administrator routes (branches, users, reports)
│   ├── analytics/            # Sales velocity and payment mode analytics
│   ├── billing/              # Point-of-Sale (POS) counter interface
│   ├── cancellations/        # Invoice cancellation records & metrics
│   ├── customers/            # Customer purchase ledger
│   ├── doctor/               # Prescriber directory & profile pages ([slug])
│   ├── expiry-tracking/      # Batch expiry & near-expiry monitor
│   ├── invoices/             # Invoice history and PDF generation
│   ├── product-performance/  # Product sales velocity rankings
│   ├── products/             # Product catalog & stock management
│   ├── reorder/              # Low-stock reorder & Purchase Order generator
│   ├── register-close/       # Daily payment reconciliation
│   ├── returns/              # Sales returns, credit notes & store-credit issuance
│   ├── schedule-h/           # Schedule H & H1 Drug Regulatory Register
│   ├── settings/             # Store settings, credit policy & data export
│   ├── stock-movements/      # Stock movement audit ledger
│   ├── sms-log/              # Customer receipt delivery log
│   ├── store-credits/        # Store-credit ledger and reconciliation
│   └── team/                 # Multi-branch staff directory
├── components/
│   ├── app-provider.tsx      # App-wide global state and branch scope
│   ├── app-shell.tsx         # Responsive sidebar layout & route groups
│   ├── barcode-scanner.tsx   # Camera scanner with audio beep feedback
│   └── shared.ts             # TypeScript definitions and currency helpers
├── lib/
│   ├── sound.ts              # Web Audio API scanner beep generator
│   └── supabase.ts           # Supabase browser client initialization
└── supabase/
    └── migrations/           # Versioned SQL migrations (001 to 030)
```

---

## Security Guidelines

- **Zero Secret Exposure:** Only the public `NEXT_PUBLIC_SUPABASE_ANON_KEY` is bundled into the client application.
- **Row Level Security (RLS):** Every database table enforces RLS. Client queries cannot read or write data outside the active user's assigned store and role.
- **Transactional Billing:** Invoices and stock adjustments are created through atomic PostgreSQL functions (`security definer`) with strict checks against negative pricing, invalid discounts, and stock mismatch.

---

## Troubleshooting

| Issue | Resolution |
|---|---|
| **App enters Demo Mode** | Verify that `.env.local` contains valid `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` values, then restart the Next.js dev server. |
| **User sees "Access Restricted"** | Verify that the user's UUID exists in the `public.profiles` table with the appropriate role (`owner`, `admin`, or `billing`). |
| **Owner cannot view multiple branches** | Ensure rows exist in `public.owner_store_access` linking the owner's `user_id` to each assigned `store_id`. |
| **Barcode camera scanner does not open** | Ensure the application is served over HTTPS or `localhost` and camera permissions are granted in the browser. |
| **Database missing column or function error** | Apply all migrations through `030_operations_workflows.sql` in dependency order; apply `027_net_sales_and_returns_summary.sql` before `027_store_credit_ledger.sql`. |
| **Build fails on a route `runtime` export** | This project enables Next.js Cache Components. Remove `export const runtime` from the route; Cache Components uses the default Node.js runtime and does not support that route segment config. |

---

## License

Private & Proprietary — Sree Rama Medical & Fancy Stores.
