export type Product = {
  id: string;
  name: string;
  barcode: string;
  company: string | null;
  batch: string | null;
  manufacturing_date: string | null;
  expiry_date: string | null;
  category: "Medical" | "Fancy";
  price: number;
  gst_rate: number;
  stock: number;
  low_stock_threshold?: number;
  active: boolean;
  hsn_code: string;
  schedule_type?: "H1" | "H" | null;
  store_id?: string;
  store_name?: string;
};
export type CartLine = Product & { quantity: number };
export type Invoice = {
  id: string;
  invoice_no: string;
  customer_name: string | null;
  prescribed_by?: string | null;
  address?: string | null;
  subtotal?: number;
  discount_percent?: number;
  total: number;
  payment_mode: string;
  status: string;
  created_at: string;
  store_id?: string;
  store_name?: string;
};
export type InvoiceItem = {
  product_name: string;
  hsn_code: string;
  gst_rate: number;
  price: number;
  quantity: number;
  taxable_value: number;
  cgst: number;
  sgst: number;
  line_total: number;
};
export type Branch = { id: string; name: string };
export type StoreSettings = {
  store_id: string;
  store_name: string;
  address: string;
  phone_number?: string | null;
  contact_email?: string | null;
  gstin: string | null;
  drug_licence_no: string | null;
  invoice_footer: string;
  max_discount_percent: number;
  invoice_prefix?: string | null;
  invoice_title?: string | null;
  terms_and_conditions?: string | null;
  paper_format?: "a5" | "a4" | "thermal" | null;
  show_prescription_info?: boolean | null;
  show_tax_breakup?: boolean | null;
  show_drug_licence?: boolean | null;
  show_signatory?: boolean | null;
  signatory_label?: string | null;
};
export type UserPreferences = {
  theme: "light" | "dark" | "system";
  auto_print_invoice: boolean;
  sound_alerts: boolean;
  compact_tables: boolean;
  low_stock_alerts: boolean;
  default_payment_mode: "Cash" | "UPI" | "Card";
  default_date_range: "today" | "7d" | "30d" | "90d";
};
export type Profile = {
  store_id: string;
  active_store_id: string;
  store_name: string | null;
  role: "owner" | "admin" | "billing";
  display_name: string | null;
};
export type Summary = {
  sales_total: number;
  gross_sales?: number;
  returns_total?: number;
  returns_count?: number;
  bill_count: number;
  average_bill: number;
};
export type BranchSummary = Summary & {
  store_id: string;
  store_name: string;
  product_count: number;
  low_stock_count: number;
};
export type AdminStoreSummary = Summary & {
  store_id: string;
  store_name: string;
  product_count: number;
  low_stock_count: number;
};
export type AdminSalesHistoryPoint = {
  sales_date: string;
  sales_total: number;
  bill_count: number;
};
export type PaymentSummary = {
  payment_mode: string;
  bill_count: number;
  sales_total: number;
};
export const inr = (n: number) =>
  `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const demoProducts: Product[] = [
  [
    "1",
    "Dolo 650mg Tablet",
    "8901234567890",
    "Sun Pharma",
    "DOL2026A",
    "2026-01-15",
    "2028-01-14",
    "Medical",
    32,
    5,
    120,
    "30049099",
  ],
  [
    "2",
    "Crocin Advance 500mg",
    "8901234567891",
    "GSK",
    "CRO2026B",
    "2026-02-01",
    "2028-01-31",
    "Medical",
    24.5,
    5,
    85,
    "30049099",
  ],
  [
    "3",
    "Vicks Action 500",
    "8901234567892",
    "P&G",
    "VIC2026C",
    "2026-01-20",
    "2028-01-19",
    "Medical",
    145,
    5,
    34,
    "30049099",
  ],
  [
    "4",
    "Himalaya Face Wash",
    "8901234567893",
    "Himalaya",
    "HFW2026A",
    "2026-03-01",
    "2028-02-29",
    "Fancy",
    185,
    18,
    12,
    "33049990",
  ],
  [
    "5",
    "Nivea Soft Cream 100ml",
    "8901234567894",
    "Beiersdorf",
    "NIV2026B",
    "2026-02-15",
    "2028-02-14",
    "Fancy",
    210,
    18,
    7,
    "33049990",
  ],
  [
    "6",
    "Pears Pure & Gentle",
    "8901234567895",
    "Unilever",
    "PEA2026C",
    "2026-01-10",
    "2028-01-09",
    "Fancy",
    72,
    18,
    48,
    "34011190",
  ],
].map(
  ([
    id,
    name,
    barcode,
    company,
    batch,
    manufacturing_date,
    expiry_date,
    category,
    price,
    gst_rate,
    stock,
    hsn_code,
  ]) => ({
    id: String(id),
    name: String(name),
    barcode: String(barcode),
    company: String(company),
    batch: String(batch),
    manufacturing_date: String(manufacturing_date),
    expiry_date: String(expiry_date),
    category: category as Product["category"],
    price: Number(price),
    gst_rate: Number(gst_rate),
    stock: Number(stock),
    active: true,
    hsn_code: String(hsn_code),
  }),
);
