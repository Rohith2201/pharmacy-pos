"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { jsPDF } from "jspdf";
import { useApp } from "@/components/app-provider";
import { AdminOnly } from "@/app/admin/admin-access";
import { inr } from "@/components/shared";

export default function AdminInvoicesPage() {
  const { client, invoices, profile } = useApp();
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = new Date();
  monthStart.setDate(monthStart.getDate() - 30);
  const [fromDate, setFromDate] = useState(monthStart.toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(today);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  function downloadPdf(rows: Array<{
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
  }>, itemsByInvoice: Map<string, Array<{
    product_name: string;
    batch: string;
    hsn_code: string;
    quantity: number;
    price: number;
    gst_rate: number;
    line_total: number;
  }>>, storeDetails: { address: string; gstin: string | null; drug_licence_no: string | null; invoice_footer: string }) {
    const pdf = new jsPDF({ format: "a5", orientation: "portrait", unit: "mm" });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    rows.forEach((invoice, invoiceIndex) => {
      if (invoiceIndex > 0) pdf.addPage();
      let y = 12;
      const left = 10;
      const right = pageWidth - 10;
      pdf.setDrawColor(0, 0, 0);
      pdf.setTextColor(0, 0, 0);
      pdf.setFillColor(0, 0, 0);
      pdf.rect(left, y, pageWidth - 20, 22, "F");
      pdf.setTextColor(255, 255, 255);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(15);
      pdf.text("SREE RAMA MEDICALS", left + 5, y + 8);
      pdf.setFontSize(7);
      pdf.setFont("helvetica", "normal");
      const addressLines = pdf.splitTextToSize(storeDetails.address || "Medical & General Stores", 78);
      pdf.text(addressLines.slice(0, 2), left + 5, y + 14);
      if (storeDetails.gstin) pdf.text(`GSTIN: ${storeDetails.gstin}`, right - 5, y + 8, { align: "right" });
      if (storeDetails.drug_licence_no) pdf.text(`DL: ${storeDetails.drug_licence_no}`, right - 5, y + 14, { align: "right" });
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(9);
      pdf.text("TAX INVOICE", right - 5, y + 20, { align: "right" });
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.setTextColor(0, 0, 0);
      y += 28;
      pdf.setFontSize(8);
      pdf.setFont("helvetica", "bold");
      pdf.text(`Customer: ${invoice.customer_name || "Walk-in customer"}`, left, y);
      pdf.setFont("helvetica", "normal");
      pdf.text(`Invoice: ${invoice.invoice_no}`, right, y, { align: "right" });
      pdf.text(`Date: ${new Date(invoice.created_at).toLocaleString("en-IN")}`, left, y + 6);
      let detailsBottom = y + 6;
      if (invoice.prescribed_by) {
        pdf.text(`Prescribed by: ${invoice.prescribed_by}`, left, y + 13);
        detailsBottom = y + 13;
      }
      if (invoice.address) {
        const addressLines = pdf.splitTextToSize(`Address: ${invoice.address}`, 95);
        pdf.text(addressLines, left, y + 20);
        detailsBottom = y + 20 + (addressLines.length - 1) * 4;
      }
      pdf.text(`Payment: ${invoice.payment_mode}`, right, y + 6, { align: "right" });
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
      y += 4;
      pdf.line(left, y, right, y);
      y += 5;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
      for (const item of itemsByInvoice.get(invoice.id) || []) {
        const itemLines = pdf.splitTextToSize(`${item.product_name}\nHSN: ${item.hsn_code || "-"}`, 52);
        pdf.text(itemLines, left, y);
        pdf.text(item.batch || "-", 65, y);
        pdf.text(String(item.quantity), 85, y);
        pdf.text(`Rs.${Number(item.price).toFixed(2)}`, 94, y);
        pdf.text(`${Number(item.gst_rate).toFixed(0)}%`, 108, y);
        pdf.setFontSize(6.5);
        pdf.text(`Rs.${Number(item.line_total).toFixed(2)}`, right, y, { align: "right" });
        pdf.setFontSize(7);
        y += Math.max(9, itemLines.length * 4);
      }
      y += 2;
      pdf.line(83, y, right, y);
      y += 7;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      const discountAmount = Number(invoice.subtotal) * (Number(invoice.discount_percent) / 100);
      pdf.text("Total amount", 83, y);
      pdf.text(`Rs.${Number(invoice.subtotal).toFixed(2)}`, right, y, { align: "right" });
      y += 5;
      if (discountAmount > 0) {
        pdf.setTextColor(45, 45, 45);
        pdf.text(`Discount (${Number(invoice.discount_percent).toFixed(2)}%)`, 83, y);
        pdf.text(`- Rs.${discountAmount.toFixed(2)}`, right, y, { align: "right" });
        y += 5;
      }
      pdf.setDrawColor(0, 0, 0);
      pdf.line(83, y - 1, right, y - 1);
      pdf.setFontSize(10);
      pdf.setTextColor(0, 0, 0);
      pdf.text("FINAL TOTAL", 83, y + 2);
      pdf.text(`Rs.${Number(invoice.total).toFixed(2)}`, right, y + 2, { align: "right" });
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
      pdf.text(invoice.status === "cancelled" ? "CANCELLED" : storeDetails.invoice_footer || "Thank you for shopping with us.", left, pageHeight - 14);
      pdf.line(right - 42, pageHeight - 29, right, pageHeight - 29);
      pdf.text("Authorized signature", right, pageHeight - 24, { align: "right" });
      pdf.text("Computer-generated invoice", right, pageHeight - 14, { align: "right" });
    });
    pdf.save(`invoices-${fromDate}-to-${toDate}.pdf`);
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
      .select("id,invoice_no,customer_name,prescribed_by,address,payment_mode,subtotal,discount_percent,tax_total,total,status,created_at")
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
        .select("invoice_id,product_id,product_name,hsn_code,gst_rate,price,quantity,taxable_value,cgst,sgst,line_total")
        .in("invoice_id", rows.map((invoice) => invoice.id))
      : { data: [], error: null };
    if (itemsError) {
      setExporting(false);
      setError(itemsError.message);
      return;
    }
    const productIds = (items || []).map((item) => item.product_id).filter((id): id is string => Boolean(id));
    const { data: products, error: productsError } = productIds.length
      ? await client.from("products").select("id,batch").in("id", productIds)
      : { data: [], error: null };
    const { data: storeSettings, error: settingsError } = await client
      .from("store_settings")
      .select("address,gstin,drug_licence_no,invoice_footer")
      .eq("store_id", profile.active_store_id)
      .maybeSingle();
    setExporting(false);
    if (productsError || settingsError) {
      setExporting(false);
      setError((productsError || settingsError)?.message || "Unable to load bill details.");
      return;
    }
    const batches = new Map((products || []).map((product) => [product.id, product.batch || ""]));
    const itemsByInvoice = new Map<string, Array<{
      product_name: string;
      batch: string;
      hsn_code: string;
      quantity: number;
      price: number;
      gst_rate: number;
      line_total: number;
    }>>();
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
    downloadPdf(rows, itemsByInvoice, storeSettings || { address: "", gstin: null, drug_licence_no: null, invoice_footer: "Thank you for shopping with us." });
    setExporting(false);
  }

  return <AdminOnly><div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-sm font-medium text-amber-600 dark:text-amber-300">Active branch · {profile?.store_name}</p><h1 className="mt-1 text-2xl font-bold">Invoice supervision</h1></div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs text-slate-500">From<input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} className="mt-1 block rounded-lg border bg-white px-2.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" /></label>
        <label className="text-xs text-slate-500">To<input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} className="mt-1 block rounded-lg border bg-white px-2.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" /></label>
        <button onClick={() => void downloadInvoices()} disabled={exporting} className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-amber-600 disabled:opacity-60"><Download size={16} />{exporting ? "Preparing..." : "Download bills PDF"}</button>
      </div>
    </div>
    {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <div className="overflow-auto rounded-2xl border border-amber-200 bg-white shadow-sm dark:border-amber-900 dark:bg-slate-900"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/50"><tr><th className="p-4">Invoice</th><th className="p-4">Customer</th><th className="p-4">Payment</th><th className="p-4">Amount</th><th className="p-4">Status</th></tr></thead><tbody>{invoices.map((invoice) => <tr key={invoice.id} className="border-t dark:border-slate-800"><td className="p-4 font-semibold">{invoice.invoice_no}</td><td className="p-4">{invoice.customer_name || "Walk-in customer"}</td><td className="p-4">{invoice.payment_mode}</td><td className="p-4">{inr(Number(invoice.total))}</td><td className="p-4">{invoice.status}</td></tr>)}</tbody></table></div>
  </div></AdminOnly>;
}
