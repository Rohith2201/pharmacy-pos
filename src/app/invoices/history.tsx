"use client";

import { useMemo, useState } from "react";
import { Download, Eye, Trash2, X } from "lucide-react";
import { jsPDF } from "jspdf";
import { Invoice, InvoiceItem, inr } from "@/components/shared";
import { createSupabaseBrowserClient } from "@/lib/supabase";

export function History({
  invoices,
  allBranches,
  activeStoreId,
  onChanged,
}: {
  invoices: Invoice[];
  allBranches: boolean;
  activeStoreId?: string;
  onChanged: () => void;
}) {
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const [search, setSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selected, setSelected] = useState<{
    invoice: Invoice;
    items: (InvoiceItem & { batch?: string })[];
    settings?: {
      address: string;
      gstin: string | null;
      drug_licence_no: string | null;
      invoice_footer: string;
    };
  } | null>(null);
  const list = invoices.filter((i) => {
    const date = i.created_at.slice(0, 10);
    return (
      `${i.invoice_no} ${i.customer_name || ""} ${i.store_name || ""}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (!paymentFilter || i.payment_mode === paymentFilter) &&
      (!statusFilter || i.status === statusFilter) &&
      (!fromDate || date >= fromDate) &&
      (!toDate || date <= toDate)
    );
  });
  async function cancel(id: string) {
    const reason = prompt("Reason for cancellation:");
    if (!reason || !client) return;
    const { error } = await client.rpc("cancel_invoice", {
      invoice_id_input: id,
      cancel_reason_input: reason,
    });
    if (error) alert(error.message);
    else onChanged();
  }
  function downloadInvoice(
    invoice: Invoice,
    items: (InvoiceItem & { batch?: string })[],
    settings?: {
      address: string;
      gstin: string | null;
      drug_licence_no: string | null;
      invoice_footer: string;
    },
  ) {
    const pdf = new jsPDF({
      format: "a5",
      orientation: "portrait",
      unit: "mm",
    });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const left = 10;
    const right = pageWidth - 10;
    let y = 12;
    pdf.setFillColor(0, 0, 0);
    pdf.rect(left, y, pageWidth - 20, 22, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(15);
    pdf.text("SREE RAMA MEDICALS", 15, y + 8);
    pdf.setFontSize(7);
    pdf.setFont("helvetica", "normal");
    pdf.text(settings?.address || "Medical & General Stores", 15, y + 15);
    if (settings?.gstin)
      pdf.text(`GSTIN: ${settings.gstin}`, right - 5, y + 8, {
        align: "right",
      });
    if (settings?.drug_licence_no)
      pdf.text(`DL: ${settings.drug_licence_no}`, right - 5, y + 14, {
        align: "right",
      });
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.text("TAX INVOICE", right - 5, y + 20, { align: "right" });
    pdf.setFontSize(10);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(0, 0, 0);
    y += 28;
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
      y + 7,
    );
    let detailsBottom = y + 7;
    if (invoice.prescribed_by)
      pdf.text(`Prescribed by: ${invoice.prescribed_by}`, left, y + 14);
    if (invoice.prescribed_by) detailsBottom = y + 14;
    if (invoice.address) {
      const addressLines = pdf.splitTextToSize(
        `Address: ${invoice.address}`,
        95,
      );
      pdf.text(addressLines, left, y + 21);
      detailsBottom = y + 21 + (addressLines.length - 1) * 4;
    }
    pdf.text(`Payment: ${invoice.payment_mode}`, right, y + 7, {
      align: "right",
    });
    y = detailsBottom + 8;
    pdf.line(left, y, right, y);
    y += 6;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7);
    pdf.text("PRODUCT / HSN", left, y);
    pdf.text("BATCH", 65, y);
    pdf.text("QTY", 84, y);
    pdf.text("RATE", 94, y);
    pdf.text("GST", 108, y);
    pdf.text("AMOUNT", right, y, { align: "right" });
    y += 9;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    items.forEach((item) => {
      const itemLines = pdf.splitTextToSize(
        `${item.product_name}\nHSN: ${item.hsn_code || "-"}`,
        52,
      );
      pdf.text(itemLines, left, y);
      pdf.text(item.batch || "-", 65, y);
      pdf.text(String(item.quantity), 85, y);
      pdf.text(inr(Number(item.price)), 94, y);
      pdf.text(`${Number(item.gst_rate).toFixed(0)}%`, 108, y);
      pdf.setFontSize(6.5);
      pdf.text(inr(Number(item.line_total)), right, y, { align: "right" });
      pdf.setFontSize(7);
      y += Math.max(9, itemLines.length * 4);
    });
    y += 2;
    pdf.line(83, y, right, y);
    y += 7;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    const subtotal = Number(invoice.subtotal ?? invoice.total);
    const discount = subtotal * (Number(invoice.discount_percent || 0) / 100);
    pdf.text("Total amount", 83, y);
    pdf.text(inr(subtotal), right, y, { align: "right" });
    if (discount > 0) {
      y += 5;
      pdf.text(
        `Discount (${Number(invoice.discount_percent).toFixed(2)}%)`,
        83,
        y,
      );
      pdf.text(`- ${inr(discount)}`, right, y, { align: "right" });
    }
    y += 6;
    pdf.line(83, y - 1, right, y - 1);
    pdf.setFontSize(10);
    pdf.text("FINAL TOTAL", 83, y + 2);
    pdf.text(inr(Number(invoice.total)), right, y + 2, { align: "right" });
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.text(
      invoice.status === "cancelled"
        ? "CANCELLED"
        : settings?.invoice_footer || "Thank you for shopping with us.",
      left,
      pageHeight - 14,
    );
    pdf.line(right - 42, pageHeight - 29, right, pageHeight - 29);
    pdf.text("Authorized signature", right, pageHeight - 24, {
      align: "right",
    });
    pdf.save(`${invoice.invoice_no}.pdf`);
  }
  async function view(invoice: Invoice, downloadAfter = false) {
    if (!client) return;
    const [
      { data, error },
      { data: invoiceDetails, error: invoiceError },
      { data: settings, error: settingsError },
    ] = await Promise.all([
      client
        .from("invoice_items")
        .select(
          "product_id,product_name,hsn_code,gst_rate,price,quantity,taxable_value,cgst,sgst,line_total",
        )
        .eq("invoice_id", invoice.id),
      client
        .from("invoices")
        .select("subtotal,discount_percent,prescribed_by,address")
        .eq("id", invoice.id)
        .single(),
      client
        .from("store_settings")
        .select("address,gstin,drug_licence_no,invoice_footer")
        .eq("store_id", invoice.store_id || activeStoreId || "")
        .maybeSingle(),
    ]);
    if (error || invoiceError || settingsError)
      alert((error || invoiceError || settingsError)?.message);
    else {
      const productIds = (data || [])
        .map((item) => item.product_id)
        .filter((id): id is string => Boolean(id));
      const { data: products, error: productsError } = productIds.length
        ? await client.from("products").select("id,batch").in("id", productIds)
        : { data: [], error: null };
      if (productsError) {
        alert(productsError.message);
        return;
      }
      const batches = new Map(
        (products || []).map((product) => [product.id, product.batch || ""]),
      );
      const items = (data || []).map((item) => ({
        ...item,
        batch: batches.get(item.product_id) || "",
      }));
      const completeInvoice = { ...invoice, ...invoiceDetails };
      setSelected({
        invoice: completeInvoice,
        items,
        settings: settings || undefined,
      });
      if (downloadAfter)
        downloadInvoice(completeInvoice, items, settings || undefined);
    }
  }
  function download() {
    if (!selected) return;
    downloadInvoice(selected.invoice, selected.items, selected.settings);
  }
  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-slate-500">Live transaction list</p>
        <h1 className="text-2xl font-bold">Invoice history</h1>
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/70 p-2 dark:bg-slate-900/60">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search invoice or customer..."
          className="min-w-52 flex-1 rounded-xl bg-slate-100 px-4 py-2.5 dark:bg-slate-800"
        />
        <select
          aria-label="Filter by payment mode"
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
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
          aria-label="Filter by invoice status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl bg-slate-100 px-3 py-2.5 text-sm dark:bg-slate-800"
        >
          <option value="">All statuses</option>
          {Array.from(new Set(invoices.map((invoice) => invoice.status))).map(
            (status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ),
          )}
        </select>
        <input
          aria-label="Invoices from date"
          type="date"
          value={fromDate}
          max={toDate || undefined}
          onChange={(e) => setFromDate(e.target.value)}
          className="rounded-xl bg-slate-100 px-3 py-2.5 text-sm dark:bg-slate-800"
        />
        <input
          aria-label="Invoices to date"
          type="date"
          value={toDate}
          min={fromDate || undefined}
          onChange={(e) => setToDate(e.target.value)}
          className="rounded-xl bg-slate-100 px-3 py-2.5 text-sm dark:bg-slate-800"
        />
      </div>
      <div className="overflow-auto rounded-2xl border bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/50">
            <tr>
              <th className="p-4">Invoice</th>
              {allBranches && <th className="p-4">Branch</th>}
              <th className="p-4">Customer</th>
              <th className="p-4">Date</th>
              <th className="p-4">Payment</th>
              <th className="p-4">Amount</th>
              <th className="p-4">Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.map((i) => (
              <tr key={i.id} className="border-t dark:border-slate-800">
                <td className="p-4 font-semibold text-blue-600">
                  {i.invoice_no}
                </td>
                {allBranches && (
                  <td className="p-4">{i.store_name || "Unknown branch"}</td>
                )}
                <td className="p-4">{i.customer_name || "Walk-in customer"}</td>
                <td className="p-4 text-slate-500">
                  {new Date(i.created_at).toLocaleString("en-IN")}
                </td>
                <td className="p-4">{i.payment_mode}</td>
                <td className="p-4 font-semibold">{inr(Number(i.total))}</td>
                <td className="flex gap-3 p-4">
                  <button
                    aria-label={`View ${i.invoice_no}`}
                    title="View invoice"
                    onClick={() => void view(i)}
                    className="rounded-lg p-2 text-blue-600 hover:bg-blue-50"
                  >
                    <Eye size={16} />
                  </button>
                  <button
                    aria-label={`Download ${i.invoice_no}`}
                    title="Download invoice"
                    onClick={() => {
                      void view(i, true);
                    }}
                    className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                  >
                    <Download size={16} />
                  </button>
                  {i.status === "active" &&
                  (!allBranches || i.store_id === activeStoreId) ? (
                    <button
                      aria-label={`Delete ${i.invoice_no}`}
                      title="Cancel invoice"
                      onClick={() => void cancel(i.id)}
                      className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 size={16} />
                    </button>
                  ) : (
                    <span className="text-xs text-slate-500">
                      {i.status === "active"
                        ? "Switch to branch to cancel"
                        : "Cancelled"}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {selected && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-slate-500">Invoice preview</p>
                <h2 className="text-xl font-bold">
                  {selected.invoice.invoice_no}
                </h2>
              </div>
              <button
                aria-label="Close invoice preview"
                title="Close"
                onClick={() => setSelected(null)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>
            <p className="mt-4 text-sm text-slate-500">
              {selected.invoice.customer_name || "Walk-in customer"} ·{" "}
              {selected.invoice.payment_mode} ·{" "}
              {new Date(selected.invoice.created_at).toLocaleString("en-IN")}
            </p>
            <table className="mt-5 w-full text-left text-sm">
              <thead>
                <tr className="border-b">
                  <th className="py-2">Item</th>
                  <th className="py-2">Qty</th>
                  <th className="py-2">Rate</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {selected.items.map((item, index) => (
                  <tr
                    key={`${item.product_name}-${index}`}
                    className="border-b"
                  >
                    <td className="py-3">{item.product_name}</td>
                    <td className="py-3">{item.quantity}</td>
                    <td className="py-3">{inr(Number(item.price))}</td>
                    <td className="py-3 text-right">
                      {inr(Number(item.line_total))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-5 flex items-center justify-between">
              <b>Total</b>
              <b className="text-xl">{inr(Number(selected.invoice.total))}</b>
            </div>
            <button
              aria-label="Download invoice"
              title="Download invoice"
              onClick={download}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
            >
              <Download size={16} /> Download
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
