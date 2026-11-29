"use client";

import { useMemo, useState } from "react";
import { Download, Eye, RotateCcw, Trash2, X } from "lucide-react";
import { jsPDF } from "jspdf";
import { Invoice, InvoiceItem, inr } from "@/components/shared";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { SalesReturnModal } from "@/components/sales-return-modal";
import { useRecordsPagination } from "@/components/records-pagination";
import { RecordsFilterBar } from "@/components/records-filter-bar";
import { useApp } from "@/components/app-provider";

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
  const { notify, updateNotification } = useApp();
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const [returnInvoice, setReturnInvoice] = useState<Invoice | null>(null);
  const [search, setSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selected, setSelected] = useState<{
    invoice: Invoice;
    items: (InvoiceItem & { batch?: string; expiry_date?: string | null })[];
    settings?: {
      address: string;
      phone_number?: string | null;
      gstin: string | null;
      drug_licence_no: string | null;
      invoice_footer: string;
      invoice_title?: string | null;
      terms_and_conditions?: string | null;
      paper_format?: "a5" | "a4" | "thermal" | null;
      show_prescription_info?: boolean | null;
      show_tax_breakup?: boolean | null;
      show_drug_licence?: boolean | null;
      show_signatory?: boolean | null;
      signatory_label?: string | null;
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
  const { pageItems: pagedList, pagination } = useRecordsPagination(list);
  async function cancel(id: string) {
    const reason = prompt("Reason for cancellation:");
    if (!reason || !client) return;
    const notificationId = notify({ type: "loading", title: "Cancelling invoice", message: "Restoring stock and recording the cancellation…" });
    const { error } = await client.rpc("cancel_invoice", {
      invoice_id_input: id,
      cancel_reason_input: reason,
    });
    if (error) {
      alert(error.message);
      updateNotification(notificationId, { type: "error", title: "Invoice not cancelled", message: error.message });
    } else {
      updateNotification(notificationId, { type: "success", title: "Invoice cancelled", message: "Stock was restored and the cancellation was logged." });
      onChanged();
    }
  }
  function downloadInvoice(
    invoice: Invoice,
    items: (InvoiceItem & { batch?: string; expiry_date?: string | null })[],
    settings?: {
      address: string;
      phone_number?: string | null;
      gstin: string | null;
      drug_licence_no: string | null;
      invoice_footer: string;
      invoice_title?: string | null;
      terms_and_conditions?: string | null;
      paper_format?: "a5" | "a4" | "thermal" | null;
      show_prescription_info?: boolean | null;
      show_tax_breakup?: boolean | null;
      show_drug_licence?: boolean | null;
      show_signatory?: boolean | null;
      signatory_label?: string | null;
    },
  ) {
    const savedFormat =
      typeof window !== "undefined"
        ? (window.localStorage.getItem(
            `sreerama_paper_format_${invoice.store_id || activeStoreId || ""}`,
          ) as "a5" | "a4" | "thermal" | null) ||
          (window.localStorage.getItem("sreerama_paper_format") as
            | "a5"
            | "a4"
            | "thermal"
            | null)
        : null;
    const effectiveFormat = settings?.paper_format || savedFormat || "a5";
    const isThermal = effectiveFormat === "thermal";
    const isA4 = effectiveFormat === "a4";

    if (isThermal) {
      // 80mm POS Thermal Receipt Generation
      const estimatedHeight = Math.max(160, 115 + items.length * 9.5);
      const pdf = new jsPDF({
        format: [80, estimatedHeight],
        orientation: "portrait",
        unit: "mm",
      });
      const left = 5;
      const right = 75;
      let y = 8;

      // 1. Brand name (always SREE RAMA MEDICALS)
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(12);
      pdf.setTextColor(0, 0, 0);
      pdf.text("SREE RAMA MEDICALS", 40, y, { align: "center" });
      y += 5;

      // 2. Branch name (distinct from chain brand name)
      pdf.setFontSize(8);
      pdf.setFont("helvetica", "bold");
      pdf.text(
        invoice.store_name
          ? `Branch: ${invoice.store_name}`
          : "Branch: Main Store",
        40,
        y,
        { align: "center" },
      );
      y += 4.5;

      // 3. Address & Contact
      pdf.setFontSize(6.8);
      pdf.setFont("helvetica", "normal");
      if (settings?.address) {
        const addrLines = pdf.splitTextToSize(settings.address, 68);
        pdf.text(addrLines, 40, y, { align: "center" });
        y += addrLines.length * 3.3;
      }
      if (settings?.phone_number) {
        pdf.text(`Tel: ${settings.phone_number}`, 40, y, { align: "center" });
        y += 3.5;
      }

      // 4. Tax & Licence numbers
      if (settings?.gstin) {
        pdf.text(`GSTIN: ${settings.gstin}`, 40, y, { align: "center" });
        y += 3.5;
      }
      if (settings?.show_drug_licence !== false && settings?.drug_licence_no) {
        pdf.text(`DL: ${settings.drug_licence_no}`, 40, y, { align: "center" });
        y += 3.5;
      }

      // 5. Header Title
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8.5);
      pdf.text(settings?.invoice_title || "TAX INVOICE", 40, y, {
        align: "center",
      });
      y += 3.8;

      // Divider
      pdf.setLineDashPattern([1, 1], 0);
      pdf.line(left, y, right, y);
      pdf.setLineDashPattern([], 0);
      y += 4;

      // Metadata
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(6.8);
      pdf.text(`Invoice: ${invoice.invoice_no}`, left, y);
      pdf.text(
        new Date(invoice.created_at).toLocaleDateString("en-IN"),
        right,
        y,
        {
          align: "right",
        },
      );
      y += 3.5;

      pdf.text(
        `Customer: ${invoice.customer_name || "Walk-in Customer"}`,
        left,
        y,
      );
      pdf.text(`Payment: ${invoice.payment_mode}`, right, y, {
        align: "right",
      });
      y += 3.5;

      if (settings?.show_prescription_info !== false && invoice.prescribed_by) {
        pdf.text(`Dr: ${invoice.prescribed_by}`, left, y);
        y += 3.5;
      }
      if (settings?.show_prescription_info !== false && invoice.address) {
        const addrLines = pdf.splitTextToSize(
          `Address: ${invoice.address}`,
          68,
        );
        pdf.text(addrLines, left, y);
        y += addrLines.length * 3.2;
      }

      // Divider
      pdf.setLineDashPattern([1, 1], 0);
      pdf.line(left, y, right, y);
      pdf.setLineDashPattern([], 0);
      y += 3.5;

      // Table Header
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.8);
      pdf.text("ITEM", left, y);
      pdf.text("QTY", 42, y);
      pdf.text("RATE", 53, y);
      pdf.text("AMOUNT", right, y, { align: "right" });
      y += 3.2;

      pdf.setLineDashPattern([1, 1], 0);
      pdf.line(left, y, right, y);
      pdf.setLineDashPattern([], 0);
      y += 3.5;

      // Items
      pdf.setFont("helvetica", "normal");
      items.forEach((item) => {
        const nameLines = pdf.splitTextToSize(item.product_name, 36);
        pdf.text(nameLines, left, y);
        pdf.text(String(item.quantity), 43, y);
        pdf.text(inr(Number(item.price)), 53, y);
        pdf.text(inr(Number(item.line_total)), right, y, { align: "right" });
        y += Math.max(4, nameLines.length * 3.3);
      });

      // Divider
      pdf.setLineDashPattern([1, 1], 0);
      pdf.line(left, y, right, y);
      pdf.setLineDashPattern([], 0);
      y += 3.8;

      // Totals
      const subtotal = Number(invoice.subtotal ?? invoice.total);
      const discount = subtotal * (Number(invoice.discount_percent || 0) / 100);

      pdf.setFontSize(7);
      pdf.text("Subtotal:", left, y);
      pdf.text(inr(subtotal), right, y, { align: "right" });
      y += 3.8;

      if (discount > 0) {
        pdf.text(
          `Discount (${Number(invoice.discount_percent).toFixed(1)}%):`,
          left,
          y,
        );
        pdf.text(`- ${inr(discount)}`, right, y, { align: "right" });
        y += 3.8;
      }

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8.5);
      pdf.text("NET TOTAL:", left, y);
      pdf.text(inr(Number(invoice.total)), right, y, { align: "right" });
      y += 5;

      // Divider
      pdf.setLineDashPattern([1, 1], 0);
      pdf.line(left, y, right, y);
      pdf.setLineDashPattern([], 0);
      y += 4;

      // Footer
      pdf.setFont("helvetica", "italic");
      pdf.setFontSize(6.8);
      const footerLines = pdf.splitTextToSize(
        invoice.status === "cancelled"
          ? "CANCELLED INVOICE"
          : settings?.invoice_footer ||
              "Thank you for shopping with us! Get well soon.",
        70,
      );
      pdf.text(footerLines, 40, y, { align: "center" });
      y += footerLines.length * 3.3 + 3;

      if (settings?.show_signatory !== false) {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(6.5);
        pdf.text(
          settings?.signatory_label || "Authorized Signatory",
          right,
          y,
          {
            align: "right",
          },
        );
      }

      pdf.save(`${invoice.invoice_no}.pdf`);
      return;
    }

    // A5 / A4 Sheet Layout
    const pdf = new jsPDF({
      format: isA4 ? "a4" : "a5",
      orientation: "portrait",
      unit: "mm",
    });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const left = 10;
    const right = pageWidth - 10;
    let y = 12;

    pdf.setFillColor(0, 0, 0);
    pdf.rect(left, y, pageWidth - 20, 24, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(13.5);

    // Keep both "SREE RAMA MEDICALS" brand AND the distinct branch name:
    pdf.text("SREE RAMA MEDICALS", 15, y + 6);

    pdf.setFontSize(8.5);
    pdf.setFont("helvetica", "bold");
    pdf.text(
      invoice.store_name
        ? `Branch: ${invoice.store_name}`
        : "Branch: Main Store",
      15,
      y + 11.5,
    );

    pdf.setFontSize(6.8);
    pdf.setFont("helvetica", "normal");
    pdf.text(settings?.address || "Medical & General Stores", 15, y + 16.5);
    if (settings?.phone_number) {
      pdf.text(`Tel: ${settings.phone_number}`, 15, y + 20.5);
    }

    if (settings?.gstin)
      pdf.text(`GSTIN: ${settings.gstin}`, right - 5, y + 7, {
        align: "right",
      });
    if (settings?.show_drug_licence !== false && settings?.drug_licence_no)
      pdf.text(`DL: ${settings.drug_licence_no}`, right - 5, y + 13, {
        align: "right",
      });
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.text(settings?.invoice_title || "TAX INVOICE", right - 5, y + 19, {
      align: "right",
    });
    pdf.setFontSize(10);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(0, 0, 0);
    y += 29;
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
    y = detailsBottom + 6;

    // Calculate dynamic column layout for A4 vs A5
    const totalQty = items.reduce(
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

    // Table Item Rows
    items.forEach((item, index) => {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(isA4 ? 7.5 : 6.8);
      pdf.setTextColor(51, 65, 85);

      // S.No
      pdf.text(String(index + 1), colSNo, y + 2, { align: "center" });

      // Product & HSN
      const itemLines = pdf.splitTextToSize(
        `${item.product_name}\nHSN: ${item.hsn_code || "-"}`,
        productWidth,
      );
      pdf.text(itemLines, colProduct, y + 2);

      // Batch
      pdf.text(item.batch || "-", colBatch, y + 2);

      // Quantity (bold & centered in column)
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(isA4 ? 8 : 7.2);
      pdf.setTextColor(15, 23, 42);
      pdf.text(String(item.quantity), colQty, y + 2, { align: "center" });
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(isA4 ? 7.5 : 6.8);
      pdf.setTextColor(51, 65, 85);

      // Rate
      pdf.text(inr(Number(item.price)), colRate, y + 2, { align: "right" });

      // GST
      pdf.text(`${Number(item.gst_rate).toFixed(0)}%`, colGst, y + 2, {
        align: "right",
      });

      // Amount
      pdf.setFont("helvetica", "bold");
      pdf.text(inr(Number(item.line_total)), colAmount, y + 2, {
        align: "right",
      });
      pdf.setFont("helvetica", "normal");

      const rowHeight = Math.max(isA4 ? 10 : 8.5, itemLines.length * 4.2 + 2);
      y += rowHeight;

      pdf.setDrawColor(226, 232, 240);
      pdf.line(left, y, right, y);
      y += 2;
    });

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
      `Total: ${items.length} items   |   Total Quantity: ${totalQty} units`,
      left + 4,
      y + (isA4 ? 4.8 : 4.2),
    );
    y += isA4 ? 11 : 9;

    // Totals Box
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.5);
    const subtotal = Number(invoice.subtotal ?? invoice.total);
    const discount = subtotal * (Number(invoice.discount_percent || 0) / 100);
    pdf.text("Subtotal", totalsLeft, y);
    pdf.text(inr(subtotal), colAmount, y, { align: "right" });
    if (discount > 0) {
      y += 5;
      pdf.text(
        `Discount (${Number(invoice.discount_percent).toFixed(2)}%)`,
        totalsLeft,
        y,
      );
      pdf.text(`- ${inr(discount)}`, colAmount, y, { align: "right" });
    }
    y += 6;
    pdf.setDrawColor(0, 0, 0);
    pdf.line(totalsLeft, y - 1, colAmount, y - 1);
    pdf.setFontSize(10);
    pdf.text("FINAL TOTAL", totalsLeft, y + 2);
    pdf.text(inr(Number(invoice.total)), colAmount, y + 2, { align: "right" });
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
          "product_id,product_name,hsn_code,gst_rate,price,quantity,taxable_value,cgst,sgst,line_total,batch,expiry_date",
        )
        .eq("invoice_id", invoice.id),
      client
        .from("invoices")
        .select("subtotal,discount_percent,prescribed_by,address")
        .eq("id", invoice.id)
        .single(),
      client
        .from("store_settings")
        .select(
          "address,phone_number,gstin,drug_licence_no,invoice_footer,invoice_title,terms_and_conditions,paper_format,show_prescription_info,show_tax_breakup,show_drug_licence,show_signatory,signatory_label",
        )
        .eq("store_id", invoice.store_id || activeStoreId || "")
        .maybeSingle(),
    ]);
    if (error || invoiceError || settingsError)
      alert((error || invoiceError || settingsError)?.message);
    else {
      const items = (data || []) as (InvoiceItem & { batch?: string; expiry_date?: string | null })[];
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
      <RecordsFilterBar
        fields={[
          {
            key: "search",
            type: "search",
            placeholder: "Search invoice or customer...",
          },
          {
            key: "paymentFilter",
            type: "select",
            label: "Payment mode",
            emptyOption: "All payments",
            options: Array.from(
              new Set(invoices.map((invoice) => invoice.payment_mode)),
            ).map((mode) => ({ value: mode, label: mode })),
          },
          {
            key: "statusFilter",
            type: "select",
            label: "Invoice status",
            emptyOption: "All statuses",
            options: Array.from(
              new Set(invoices.map((invoice) => invoice.status)),
            ).map((status) => ({ value: status, label: status })),
          },
          {
            key: "fromDate",
            type: "date",
            label: "Invoices from date",
            maxKey: "toDate",
          },
          {
            key: "toDate",
            type: "date",
            label: "Invoices to date",
            minKey: "fromDate",
          },
        ]}
        values={{ search, paymentFilter, statusFilter, fromDate, toDate }}
        onChange={(key, value) => {
          if (key === "search") setSearch(value);
          if (key === "paymentFilter") setPaymentFilter(value);
          if (key === "statusFilter") setStatusFilter(value);
          if (key === "fromDate") setFromDate(value);
          if (key === "toDate") setToDate(value);
        }}
        onClear={() => {
          setSearch("");
          setPaymentFilter("");
          setStatusFilter("");
          setFromDate("");
          setToDate("");
        }}
      />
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
            {pagedList.map((i) => (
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
                    (!allBranches || i.store_id === activeStoreId) && (
                      <button
                        aria-label={`Return items from ${i.invoice_no}`}
                        title="Sales Return / Credit Note"
                        onClick={() => setReturnInvoice(i)}
                        className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"
                      >
                        <RotateCcw size={16} />
                      </button>
                    )}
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
      {pagination}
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
            <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-800/80">
                  <tr>
                    <th className="px-3 py-2.5 text-center">#</th>
                    <th className="px-3 py-2.5">Item & HSN</th>
                    <th className="px-3 py-2.5">Batch</th>
                    <th className="px-3 py-2.5 text-center">Quantity</th>
                    <th className="px-3 py-2.5 text-right">Rate</th>
                    <th className="px-3 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {selected.items.map((item, index) => (
                    <tr
                      key={`${item.product_name}-${index}`}
                      className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30"
                    >
                      <td className="px-3 py-3 text-center text-xs text-slate-400">
                        {index + 1}
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {item.product_name}
                        </p>
                        {item.hsn_code && (
                          <p className="text-xs text-slate-400">
                            HSN: {item.hsn_code}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-500">
                        <span>{item.batch || "—"}</span>
                        {item.expiry_date && <span className="block text-[10px] text-slate-400">Exp {item.expiry_date}</span>}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span className="inline-flex items-center rounded-md bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
                          {item.quantity} units
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right text-xs">
                        {inr(Number(item.price))}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold">
                        {inr(Number(item.line_total))}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t bg-slate-50 text-xs dark:bg-slate-800/60">
                  <tr>
                    <td
                      colSpan={3}
                      className="px-3 py-2.5 font-medium text-slate-500"
                    >
                      Total: {selected.items.length} items
                    </td>
                    <td className="px-3 py-2.5 text-center font-bold text-blue-600 dark:text-blue-400">
                      {selected.items.reduce(
                        (s, i) => s + (Number(i.quantity) || 0),
                        0,
                      )}{" "}
                      units
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium text-slate-500">
                      Grand Total:
                    </td>
                    <td className="px-3 py-2.5 text-right text-base font-bold text-slate-900 dark:text-white">
                      {inr(Number(selected.invoice.total))}
                    </td>
                  </tr>
                </tfoot>
              </table>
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
      {returnInvoice && (
        <SalesReturnModal
          invoice={returnInvoice}
          onClose={() => setReturnInvoice(null)}
          onSuccess={onChanged}
        />
      )}
    </div>
  );
}
