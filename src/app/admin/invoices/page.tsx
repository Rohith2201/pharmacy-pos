"use client";

import { useEffect, useState, useCallback } from "react";
import { Download, Eye, RotateCcw, X } from "lucide-react";
import { jsPDF } from "jspdf";
import { useApp } from "@/components/app-provider";
import { AdminOnly } from "@/app/admin/admin-access";
import { inr } from "@/components/shared";
import { SalesReturnModal } from "@/components/sales-return-modal";
import { useRecordsPagination } from "@/components/records-pagination";

export default function AdminInvoicesPage() {
  const { client, profile } = useApp();
  const [invoices, setInvoices] = useState<
    Array<{
      id: string;
      invoice_no: string;
      customer_name: string | null;
      payment_mode: string;
      total: number;
      status: string;
      created_at: string;
      store_id: string;
      store_name: string;
    }>
  >([]);
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = new Date();
  monthStart.setDate(monthStart.getDate() - 30);
  const [fromDate, setFromDate] = useState(
    monthStart.toISOString().slice(0, 10),
  );
  const [toDate, setToDate] = useState(today);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [busyInvoiceId, setBusyInvoiceId] = useState("");
  const [returnInvoice, setReturnInvoice] = useState<
    (typeof invoices)[number] | null
  >(null);
  const [viewingInvoice, setViewingInvoice] = useState<
    (typeof invoices)[number] | null
  >(null);
  const [viewingItems, setViewingItems] = useState<
    Array<{
      product_name: string;
      quantity: number;
      price: number;
      line_total: number;
    }>
  >([]);

  const loadInvoices = useCallback(() => {
    if (!client || profile?.role !== "admin") return;
    void client
      .from("invoices")
      .select(
        "id,invoice_no,customer_name,payment_mode,total,status,created_at,store_id,stores(name)",
      )
      .order("created_at", { ascending: false })
      .then(({ data, error: queryError }) => {
        if (queryError) {
          setError(queryError.message);
          return;
        }
        setInvoices(
          (data || []).map((invoice) => ({
            ...invoice,
            store_name:
              (Array.isArray(invoice.stores)
                ? invoice.stores[0]
                : invoice.stores
              )?.name || "Unknown branch",
          })),
        );
      });
  }, [client, profile?.role]);

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  const visibleInvoices = invoices.filter((invoice) => {
    const date = invoice.created_at.slice(0, 10);
    return (
      `${invoice.invoice_no} ${invoice.customer_name || ""} ${invoice.store_name}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (!branchFilter || invoice.store_id === branchFilter) &&
      (!paymentFilter || invoice.payment_mode === paymentFilter) &&
      (!statusFilter || invoice.status === statusFilter) &&
      date >= fromDate &&
      date <= toDate
    );
  });
  const invoiceBranches = [
    ...new Map(
      invoices.map((invoice) => [invoice.store_id, invoice.store_name]),
    ).entries(),
  ];
  const { pageItems: pagedInvoices, pagination } = useRecordsPagination(visibleInvoices);

  function downloadPdf(
    rows: Array<{
      id: string;
      invoice_no: string;
      customer_name: string | null;
      prescribed_by: string | null;
      address: string | null;
      payment_mode: string;
      subtotal: number;
      discount_percent: number;
      tax_total: number;
      total: number;
      status: string;
      created_at: string;
    }>,
    itemsByInvoice: Map<
      string,
      Array<{
        product_name: string;
        batch: string;
        hsn_code: string;
        quantity: number;
        price: number;
        gst_rate: number;
        line_total: number;
      }>
    >,
    storeDetails: {
      address: string;
      phone_number?: string | null;
      gstin: string | null;
      drug_licence_no: string | null;
      invoice_footer: string;
      invoice_title?: string | null;
      terms_and_conditions?: string | null;
      paper_format?: string | null;
      show_drug_licence?: boolean | null;
      show_signatory?: boolean | null;
      signatory_label?: string | null;
    },
    filename = `invoices-${fromDate}-to-${toDate}.pdf`,
  ) {
    const savedFormat =
      typeof window !== "undefined"
        ? (window.localStorage.getItem(
            `sreerama_paper_format_${profile?.active_store_id || ""}`,
          ) as string | null) ||
          window.localStorage.getItem("sreerama_paper_format")
        : null;
    const effectiveFormat = storeDetails.paper_format || savedFormat || "a5";
    const isThermal = effectiveFormat === "thermal";
    const isA4 = effectiveFormat === "a4";

    const pdf = new jsPDF({
      format: isThermal ? [80, 200] : isA4 ? "a4" : "a5",
      orientation: "portrait",
      unit: "mm",
    });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    rows.forEach((invoice, invoiceIndex) => {
      if (invoiceIndex > 0) pdf.addPage();
      let y = 12;
      const left = isThermal ? 5 : 10;
      const right = pageWidth - (isThermal ? 5 : 10);
      pdf.setDrawColor(0, 0, 0);
      pdf.setTextColor(0, 0, 0);
      pdf.setFillColor(0, 0, 0);
      pdf.rect(
        left,
        y,
        pageWidth - (isThermal ? 10 : 20),
        isThermal ? 26 : 24,
        "F",
      );
      pdf.setTextColor(255, 255, 255);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(isThermal ? 11 : 13.5);
      pdf.text("SREE RAMA MEDICALS", left + 5, y + 6);
      pdf.setFontSize(isThermal ? 7.5 : 8.5);
      pdf.setFont("helvetica", "bold");
      const branchName = profile?.store_name || "Main Branch";
      pdf.text(`Branch: ${branchName}`, left + 5, y + 11.5);
      pdf.setFontSize(6.8);
      pdf.setFont("helvetica", "normal");
      const addressLines = pdf.splitTextToSize(
        storeDetails.address || "Medical & General Stores",
        isThermal ? 40 : 78,
      );
      pdf.text(addressLines.slice(0, 2), left + 5, y + 16.5);
      if (storeDetails.phone_number) {
        pdf.text(`Tel: ${storeDetails.phone_number}`, left + 5, y + 20.5);
      }
      if (storeDetails.gstin)
        pdf.text(`GSTIN: ${storeDetails.gstin}`, right - 5, y + 7, {
          align: "right",
        });
      if (storeDetails.drug_licence_no)
        pdf.text(`DL: ${storeDetails.drug_licence_no}`, right - 5, y + 13, {
          align: "right",
        });
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(9);
      pdf.text(storeDetails.invoice_title || "TAX INVOICE", right - 5, y + 19, {
        align: "right",
      });
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.setTextColor(0, 0, 0);
      y += isThermal ? 31 : 29;
      pdf.setFontSize(8);
      pdf.setFont("helvetica", "bold");
      pdf.text(
        `Customer: ${invoice.customer_name || "Walk-in customer"}`,
        left,
        y,
      );
      pdf.setFont("helvetica", "normal");
      pdf.text(`Invoice: ${invoice.invoice_no}`, right, y, { align: "right" });
      pdf.text(
        `Date: ${new Date(invoice.created_at).toLocaleString("en-IN")}`,
        left,
        y + 6,
      );
      let detailsBottom = y + 6;
      if (invoice.prescribed_by) {
        pdf.text(`Prescribed by: ${invoice.prescribed_by}`, left, y + 13);
        detailsBottom = y + 13;
      }
      if (invoice.address) {
        const addressLines = pdf.splitTextToSize(
          `Address: ${invoice.address}`,
          95,
        );
        pdf.text(addressLines, left, y + 20);
        detailsBottom = y + 20 + (addressLines.length - 1) * 4;
      }
      pdf.text(`Payment: ${invoice.payment_mode}`, right, y + 6, {
        align: "right",
      });
      y = detailsBottom + 6;

      const invoiceItems = itemsByInvoice.get(invoice.id) || [];
      const totalQty = invoiceItems.reduce(
        (sum, item) => sum + (Number(item.quantity) || 0),
        0,
      );
      const colSNo = left + (isA4 ? 4 : 3);
      const colProduct = left + (isA4 ? 12 : 9);
      const productWidth = isA4 ? 70 : 48;
      const colBatch = isA4 ? 94 : 64;
      const colQty = isA4 ? 124 : 85;
      const colRate = isA4 ? 152 : 101;
      const colGst = isA4 ? 170 : 116;
      const colAmount = right - (isA4 ? 2 : 1);
      const totalsLeft = isA4 ? 128 : 83;

      // Table Header Box
      pdf.setFillColor(243, 244, 246);
      pdf.rect(left, y, right - left, isA4 ? 8 : 7, "F");
      pdf.setDrawColor(209, 213, 219);
      pdf.rect(left, y, right - left, isA4 ? 8 : 7, "S");
      pdf.setTextColor(30, 41, 59);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(isA4 ? 7.5 : 6.8);
      pdf.text("#", colSNo, y + (isA4 ? 5.2 : 4.6), { align: "center" });
      pdf.text("PRODUCT / HSN CODE", colProduct, y + (isA4 ? 5.2 : 4.6));
      pdf.text("BATCH", colBatch, y + (isA4 ? 5.2 : 4.6));
      pdf.text("QUANTITY", colQty, y + (isA4 ? 5.2 : 4.6), { align: "center" });
      pdf.text("RATE", colRate, y + (isA4 ? 5.2 : 4.6), { align: "right" });
      pdf.text("GST", colGst, y + (isA4 ? 5.2 : 4.6), { align: "right" });
      pdf.text("AMOUNT", colAmount, y + (isA4 ? 5.2 : 4.6), { align: "right" });
      y += isA4 ? 10 : 9;

      for (let i = 0; i < invoiceItems.length; i++) {
        const item = invoiceItems[i];
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(isA4 ? 7.5 : 6.8);
        pdf.setTextColor(51, 65, 85);

        // S.No
        pdf.text(String(i + 1), colSNo, y + 2, { align: "center" });

        // Product & HSN
        const itemLines = pdf.splitTextToSize(
          `${item.product_name}\nHSN: ${item.hsn_code || "-"}`,
          productWidth,
        );
        pdf.text(itemLines, colProduct, y + 2);

        // Batch
        pdf.text(item.batch || "-", colBatch, y + 2);

        // Quantity (bold & centered)
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(isA4 ? 8 : 7.2);
        pdf.setTextColor(15, 23, 42);
        pdf.text(String(item.quantity), colQty, y + 2, { align: "center" });
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(isA4 ? 7.5 : 6.8);
        pdf.setTextColor(51, 65, 85);

        // Rate
        pdf.text(`Rs.${Number(item.price).toFixed(2)}`, colRate, y + 2, {
          align: "right",
        });

        // GST
        pdf.text(`${Number(item.gst_rate).toFixed(0)}%`, colGst, y + 2, {
          align: "right",
        });

        // Amount
        pdf.setFont("helvetica", "bold");
        pdf.text(`Rs.${Number(item.line_total).toFixed(2)}`, colAmount, y + 2, {
          align: "right",
        });
        pdf.setFont("helvetica", "normal");

        const rowHeight = Math.max(isA4 ? 10 : 8.5, itemLines.length * 4.2 + 2);
        y += rowHeight;

        pdf.setDrawColor(226, 232, 240);
        pdf.line(left, y, right, y);
        y += 2;
      }

      // Summary Row with Total Items & Total Quantity
      y += 1;
      pdf.setFillColor(248, 250, 252);
      pdf.rect(left, y, right - left, isA4 ? 7 : 6, "F");
      pdf.setDrawColor(209, 213, 219);
      pdf.rect(left, y, right - left, isA4 ? 7 : 6, "S");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(isA4 ? 7.5 : 6.8);
      pdf.setTextColor(15, 23, 42);
      pdf.text(
        `Total: ${invoiceItems.length} items   |   Total Quantity: ${totalQty} units`,
        left + 4,
        y + (isA4 ? 4.8 : 4.2),
      );
      y += isA4 ? 11 : 9;

      // Totals Box
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8.5);
      const discountAmount =
        Number(invoice.subtotal) * (Number(invoice.discount_percent) / 100);
      pdf.text("Total amount", totalsLeft, y);
      pdf.text(`Rs.${Number(invoice.subtotal).toFixed(2)}`, colAmount, y, {
        align: "right",
      });
      y += 5;
      if (discountAmount > 0) {
        pdf.setTextColor(45, 45, 45);
        pdf.text(
          `Discount (${Number(invoice.discount_percent).toFixed(2)}%)`,
          totalsLeft,
          y,
        );
        pdf.text(`- Rs.${discountAmount.toFixed(2)}`, colAmount, y, {
          align: "right",
        });
        y += 5;
      }
      pdf.setDrawColor(0, 0, 0);
      pdf.line(totalsLeft, y - 1, colAmount, y - 1);
      pdf.setFontSize(10);
      pdf.setTextColor(0, 0, 0);
      pdf.text("FINAL TOTAL", totalsLeft, y + 2);
      pdf.text(`Rs.${Number(invoice.total).toFixed(2)}`, colAmount, y + 2, {
        align: "right",
      });
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
      pdf.text(
        invoice.status === "cancelled"
          ? "CANCELLED"
          : storeDetails.invoice_footer || "Thank you for shopping with us.",
        left,
        pageHeight - 14,
      );
      pdf.line(right - 42, pageHeight - 29, right, pageHeight - 29);
      pdf.text("Authorized signature", right, pageHeight - 24, {
        align: "right",
      });
      pdf.text("Computer-generated invoice", right, pageHeight - 14, {
        align: "right",
      });
    });
    pdf.save(filename);
  }

  async function downloadInvoices() {
    if (!client || !profile?.active_store_id) return;
    if (fromDate > toDate) {
      setError("Choose a start date before the end date.");
      return;
    }
    setExporting(true);
    setError("");
    const start = new Date(`${fromDate}T00:00:00`);
    const end = new Date(`${toDate}T00:00:00`);
    end.setDate(end.getDate() + 1);
    const { data, error: queryError } = await client
      .from("invoices")
      .select(
        "id,invoice_no,customer_name,prescribed_by,address,payment_mode,subtotal,discount_percent,tax_total,total,status,created_at",
      )
      .eq("store_id", profile.active_store_id)
      .gte("created_at", start.toISOString())
      .lt("created_at", end.toISOString())
      .order("created_at", { ascending: true });
    if (queryError) {
      setExporting(false);
      setError(queryError.message);
      return;
    }
    const rows = data || [];
    const { data: items, error: itemsError } = rows.length
      ? await client
          .from("invoice_items")
          .select(
            "invoice_id,product_id,product_name,hsn_code,gst_rate,price,quantity,taxable_value,cgst,sgst,line_total",
          )
          .in(
            "invoice_id",
            rows.map((invoice) => invoice.id),
          )
      : { data: [], error: null };
    if (itemsError) {
      setExporting(false);
      setError(itemsError.message);
      return;
    }
    const productIds = (items || [])
      .map((item) => item.product_id)
      .filter((id): id is string => Boolean(id));
    const { data: products, error: productsError } = productIds.length
      ? await client.from("products").select("id,batch").in("id", productIds)
      : { data: [], error: null };
    const { data: storeSettings, error: settingsError } = await client
      .from("store_settings")
      .select(
        "address,phone_number,gstin,drug_licence_no,invoice_footer,invoice_title,terms_and_conditions,paper_format,show_drug_licence,show_signatory,signatory_label",
      )
      .eq("store_id", profile.active_store_id)
      .maybeSingle();
    setExporting(false);
    if (productsError || settingsError) {
      setExporting(false);
      setError(
        (productsError || settingsError)?.message ||
          "Unable to load bill details.",
      );
      return;
    }
    const batches = new Map(
      (products || []).map((product) => [product.id, product.batch || ""]),
    );
    const itemsByInvoice = new Map<
      string,
      Array<{
        product_name: string;
        batch: string;
        hsn_code: string;
        quantity: number;
        price: number;
        gst_rate: number;
        line_total: number;
      }>
    >();
    (items || []).forEach((item) => {
      const invoiceItems = itemsByInvoice.get(item.invoice_id) || [];
      invoiceItems.push({
        product_name: item.product_name,
        batch: batches.get(item.product_id) || "",
        hsn_code: item.hsn_code,
        quantity: Number(item.quantity),
        price: Number(item.price),
        gst_rate: Number(item.gst_rate),
        line_total: Number(item.line_total),
      });
      itemsByInvoice.set(item.invoice_id, invoiceItems);
    });
    downloadPdf(
      rows,
      itemsByInvoice,
      storeSettings || {
        address: "",
        gstin: null,
        drug_licence_no: null,
        invoice_footer: "Thank you for shopping with us.",
      },
    );
    setExporting(false);
  }

  async function viewInvoice(invoice: (typeof invoices)[number]) {
    if (!client) return;
    setError("");
    setBusyInvoiceId(invoice.id);
    const { data, error: itemsError } = await client
      .from("invoice_items")
      .select("product_name,quantity,price,line_total")
      .eq("invoice_id", invoice.id);
    setBusyInvoiceId("");
    if (itemsError) {
      setError(itemsError.message);
      return;
    }
    setViewingItems(
      (data || []).map((item) => ({
        ...item,
        quantity: Number(item.quantity),
        price: Number(item.price),
        line_total: Number(item.line_total),
      })),
    );
    setViewingInvoice(invoice);
  }

  async function downloadInvoice(invoiceId: string) {
    if (!client) return;
    setBusyInvoiceId(invoiceId);
    setError("");
    const { data: invoice, error: invoiceError } = await client
      .from("invoices")
      .select(
        "id,invoice_no,customer_name,prescribed_by,address,payment_mode,subtotal,discount_percent,tax_total,total,status,created_at,store_id",
      )
      .eq("id", invoiceId)
      .single();
    if (invoiceError || !invoice) {
      setError(invoiceError?.message || "Unable to load invoice.");
      setBusyInvoiceId("");
      return;
    }
    const [
      { data: items, error: itemsError },
      { data: settings, error: settingsError },
    ] = await Promise.all([
      client
        .from("invoice_items")
        .select(
          "product_id,product_name,hsn_code,gst_rate,price,quantity,line_total",
        )
        .eq("invoice_id", invoiceId),
      client
        .from("store_settings")
        .select(
          "address,phone_number,gstin,drug_licence_no,invoice_footer,invoice_title,terms_and_conditions,paper_format,show_drug_licence,show_signatory,signatory_label",
        )
        .eq("store_id", invoice.store_id)
        .maybeSingle(),
    ]);
    if (itemsError || settingsError) {
      setError(
        (itemsError || settingsError)?.message ||
          "Unable to load invoice details.",
      );
      setBusyInvoiceId("");
      return;
    }
    const productIds = (items || [])
      .map((item) => item.product_id)
      .filter((id): id is string => Boolean(id));
    const { data: products, error: productsError } = productIds.length
      ? await client.from("products").select("id,batch").in("id", productIds)
      : { data: [], error: null };
    if (productsError) {
      setError(productsError.message);
      setBusyInvoiceId("");
      return;
    }
    const batches = new Map(
      (products || []).map((product) => [product.id, product.batch || ""]),
    );
    const itemsByInvoice = new Map([
      [
        invoice.id,
        (items || []).map((item) => ({
          product_name: item.product_name,
          batch: item.product_id ? batches.get(item.product_id) || "" : "",
          hsn_code: item.hsn_code || "",
          quantity: Number(item.quantity),
          price: Number(item.price),
          gst_rate: Number(item.gst_rate),
          line_total: Number(item.line_total),
        })),
      ],
    ]);
    downloadPdf(
      [invoice],
      itemsByInvoice,
      settings || {
        address: "",
        gstin: null,
        drug_licence_no: null,
        invoice_footer: "Thank you for shopping with us.",
      },
      `${invoice.invoice_no}.pdf`,
    );
    setBusyInvoiceId("");
  }

  return (
    <AdminOnly>
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-amber-600 dark:text-amber-300">
              All branches
            </p>
            <h1 className="mt-1 text-2xl font-bold">Invoice supervision</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 rounded-2xl p-2 dark:bg-slate-900/60">
            <input
              aria-label="Search invoices"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search invoice, customer, or branch..."
              className="min-w-48 flex-1 rounded-xl bg-slate-100 px-4 py-2.5 text-sm dark:bg-slate-800"
            />
            <label className="text-xs text-slate-500">
              From
              <input
                aria-label="From date"
                type="date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(event) => setFromDate(event.target.value)}
                className="mt-1 block rounded-xl bg-slate-100 px-3 py-2 text-sm dark:bg-slate-800"
              />
            </label>
            <label className="text-xs text-slate-500">
              To
              <input
                aria-label="To date"
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(event) => setToDate(event.target.value)}
                className="mt-1 block rounded-xl bg-slate-100 px-3 py-2 text-sm dark:bg-slate-800"
              />
            </label>
            <select
              aria-label="Filter invoices by branch"
              value={branchFilter}
              onChange={(event) => setBranchFilter(event.target.value)}
              className="rounded-xl bg-slate-100 px-3 py-2.5 text-sm dark:bg-slate-800"
            >
              <option value="">All branches</option>
              {invoiceBranches.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter invoices by payment"
              value={paymentFilter}
              onChange={(event) => setPaymentFilter(event.target.value)}
              className="rounded-xl bg-slate-100 px-3 py-2.5 text-sm dark:bg-slate-800"
            >
              <option value="">All payments</option>
              {Array.from(
                new Set(invoices.map((invoice) => invoice.payment_mode)),
              ).map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter invoices by status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="rounded-xl bg-slate-100 px-3 py-2.5 text-sm dark:bg-slate-800"
            >
              <option value="">All statuses</option>
              {Array.from(
                new Set(invoices.map((invoice) => invoice.status)),
              ).map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/70 p-3 dark:bg-slate-900/60">
          <div>
            <p className="text-sm font-semibold">Invoice export</p>
            <p className="text-xs text-slate-500">
              Selected date range: {fromDate} to {toDate}
            </p>
          </div>
          <button
            onClick={() => void downloadInvoices()}
            disabled={exporting}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-amber-600 disabled:opacity-60"
          >
            <Download size={16} />
            {exporting ? "Preparing..." : "Download bills PDF"}
          </button>
        </div>
        {error && (
          <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="overflow-auto rounded-2xl border border-amber-200 bg-white shadow-sm dark:border-amber-900 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/50">
              <tr>
                <th className="p-4">Invoice</th>
                <th className="p-4">Branch</th>
                <th className="p-4">Customer</th>
                <th className="p-4">Payment</th>
                <th className="p-4">Amount</th>
                <th className="p-4">Status</th>
                <th className="p-4">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pagedInvoices.map((invoice) => (
                <tr key={invoice.id} className="border-t dark:border-slate-800">
                  <td className="p-4 font-semibold">{invoice.invoice_no}</td>
                  <td className="p-4">{invoice.store_name}</td>
                  <td className="p-4">
                    {invoice.customer_name || "Walk-in customer"}
                  </td>
                  <td className="p-4">{invoice.payment_mode}</td>
                  <td className="p-4">{inr(Number(invoice.total))}</td>
                  <td className="p-4">{invoice.status}</td>
                  <td className="p-4">
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => void viewInvoice(invoice)}
                        disabled={busyInvoiceId === invoice.id}
                        aria-label={`View invoice ${invoice.invoice_no}`}
                        title="View invoice"
                        className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Eye size={16} />
                      </button>
                      <button
                        onClick={() => void downloadInvoice(invoice.id)}
                        disabled={busyInvoiceId === invoice.id}
                        aria-label={`Download invoice ${invoice.invoice_no}`}
                        title="Download invoice PDF"
                        className="rounded-lg p-2 text-amber-600 hover:bg-amber-50 disabled:opacity-50 dark:hover:bg-amber-950/40"
                      >
                        <Download size={16} />
                      </button>
                      {invoice.status === "active" && (
                        <button
                          onClick={() => setReturnInvoice(invoice)}
                          disabled={busyInvoiceId === invoice.id}
                          aria-label={`Return items from ${invoice.invoice_no}`}
                          title="Sales Return / Credit Note"
                          className="rounded-lg p-2 text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:hover:bg-rose-950/40"
                        >
                          <RotateCcw size={16} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!visibleInvoices.length && (
                <tr>
                  <td className="p-6 text-slate-500" colSpan={7}>
                    No invoices match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {pagination}
        {viewingInvoice && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
            <div className="max-h-[85vh] w-full max-w-2xl overflow-auto rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-slate-500">Invoice details</p>
                  <h2 className="text-xl font-bold">
                    {viewingInvoice.invoice_no}
                  </h2>
                </div>
                <button
                  onClick={() => setViewingInvoice(null)}
                  aria-label="Close invoice details"
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X size={18} />
                </button>
              </div>
              <p className="mt-3 text-sm text-slate-500">
                {viewingInvoice.store_name} ·{" "}
                {viewingInvoice.customer_name || "Walk-in customer"} ·{" "}
                {new Date(viewingInvoice.created_at).toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-sm">
                {viewingInvoice.payment_mode} · {viewingInvoice.status}
              </p>
              <table className="mt-5 w-full text-left text-sm">
                <thead>
                  <tr className="border-b dark:border-slate-700">
                    <th className="py-2">Product</th>
                    <th className="py-2">Qty</th>
                    <th className="py-2">Rate</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {viewingItems.map((item, index) => (
                    <tr
                      key={`${item.product_name}-${index}`}
                      className="border-b dark:border-slate-800"
                    >
                      <td className="py-3">{item.product_name}</td>
                      <td className="py-3">{item.quantity}</td>
                      <td className="py-3">{inr(item.price)}</td>
                      <td className="py-3 text-right">
                        {inr(item.line_total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-5 flex justify-between font-semibold">
                <span>Total</span>
                <span>{inr(Number(viewingInvoice.total))}</span>
              </div>
            </div>
          </div>
        )}
        {returnInvoice && (
          <SalesReturnModal
            invoice={returnInvoice}
            onClose={() => setReturnInvoice(null)}
            onSuccess={loadInvoices}
          />
        )}
      </div>
    </AdminOnly>
  );
}
