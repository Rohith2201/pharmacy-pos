import { jsPDF } from "jspdf";

export type CreditNotePDFData = {
  credit_note_no: string;
  created_at: string;
  invoice_no: string;
  invoice_date?: string;
  customer_name: string | null;
  customer_phone?: string | null;
  refund_mode: string;
  return_reason: string;
  total_refund: number;
  store_name: string;
  branch_name?: string;
  store_address?: string;
  store_phone?: string | null;
  gstin?: string | null;
  drug_licence_no?: string | null;
  items: {
    product_name: string;
    hsn_code?: string;
    batch?: string;
    unit_price: number;
    quantity_returned: number;
    refund_amount: number;
    restock_item?: boolean;
  }[];
};

function formatCurrency(val: number): string {
  return `Rs. ${Number(val || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function downloadCreditNotePDF(data: CreditNotePDFData) {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a5",
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 148 mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210 mm
  const left = 10;
  const right = pageWidth - 10; // 138 mm
  const printableWidth = right - left; // 128 mm
  let y = 10;

  // 1. Top Header Banner (Dark theme matching official invoices)
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(left, y, printableWidth, 25, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11.5);
  doc.text("SREE RAMA MEDICAL & FANCY STORES", left + 4, y + 6);

  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(226, 232, 240);
  const branchText = data.branch_name
    ? `Branch: ${data.branch_name}`
    : "Branch: Main Store";
  doc.text(branchText, left + 4, y + 11.5);

  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(203, 213, 225);
  const addressText = data.store_address || "Medical & Fancy General Stores";
  const addressLines = doc.splitTextToSize(addressText, 70);
  doc.text(addressLines[0] || addressText, left + 4, y + 16.5);
  if (data.store_phone) {
    doc.text(`Phone: ${data.store_phone}`, left + 4, y + 20.5);
  }

  // Right Header Meta
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(244, 63, 94); // rose-500
  doc.text("CREDIT NOTE", right - 4, y + 6, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.8);
  doc.setTextColor(226, 232, 240);
  doc.text("SALES RETURN MEMO", right - 4, y + 10.5, { align: "right" });

  if (data.gstin) {
    doc.text(`GSTIN: ${data.gstin}`, right - 4, y + 15.5, { align: "right" });
  }
  if (data.drug_licence_no) {
    doc.text(`D.L. No: ${data.drug_licence_no}`, right - 4, y + 19.5, {
      align: "right",
    });
  }

  y += 28;

  // 2. Metadata Box
  doc.setFillColor(248, 250, 252); // slate-50
  doc.rect(left, y, printableWidth, 23, "F");
  doc.setDrawColor(226, 232, 240);
  doc.rect(left, y, printableWidth, 23, "S");

  doc.setTextColor(51, 65, 85);
  doc.setFontSize(7.2);

  const col1X = left + 4;
  const col1ValX = left + 28;
  const col2X = left + 68;
  const col2ValX = left + 92;

  // Line 1
  doc.setFont("helvetica", "bold");
  doc.text("Credit Note #:", col1X, y + 5);
  doc.setTextColor(190, 18, 60); // rose-700
  doc.text(data.credit_note_no, col1ValX, y + 5);
  doc.setTextColor(51, 65, 85);

  doc.text("Original Inv #:", col2X, y + 5);
  doc.setFont("helvetica", "normal");
  doc.text(data.invoice_no, col2ValX, y + 5);

  // Line 2
  doc.setFont("helvetica", "bold");
  doc.text("Return Date:", col1X, y + 10.5);
  doc.setFont("helvetica", "normal");
  const returnDateStr = new Date(data.created_at).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  doc.text(returnDateStr, col1ValX, y + 10.5);

  doc.setFont("helvetica", "bold");
  doc.text("Refund Mode:", col2X, y + 10.5);
  doc.setFont("helvetica", "normal");
  doc.text(data.refund_mode, col2ValX, y + 10.5);

  // Line 3
  doc.setFont("helvetica", "bold");
  doc.text("Customer:", col1X, y + 16);
  doc.setFont("helvetica", "normal");
  const custText = `${data.customer_name || "Walk-in"}${
    data.customer_phone ? ` (${data.customer_phone})` : ""
  }`;
  doc.text(doc.splitTextToSize(custText, 38)[0] || custText, col1ValX, y + 16);

  doc.setFont("helvetica", "bold");
  doc.text("Return Reason:", col2X, y + 16);
  doc.setFont("helvetica", "normal");
  const reasonLines = doc.splitTextToSize(data.return_reason, 34);
  doc.text(reasonLines[0] || data.return_reason, col2ValX, y + 16);

  y += 26;

  // 3. Items Table Geometry
  const colSNo = left + 3; // #
  const colProduct = left + 10; // Name (width ~52mm)
  const productWidth = 52;
  const colBatch = left + 65; // Batch (width ~18mm)
  const colRate = left + 85; // Rate (width ~18mm)
  const colQty = left + 106; // Qty (width ~12mm)
  const colAmount = right - 3; // Refund Amount
  const headerHeight = 9.5;

  function drawCreditNoteHeader(curY: number) {
    doc.setFillColor(241, 245, 249); // slate-100
    doc.rect(left, curY, printableWidth, headerHeight, "F");
    doc.setDrawColor(203, 213, 225);
    doc.rect(left, curY, printableWidth, headerHeight, "S");

    doc.setTextColor(30, 41, 59);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.5);

    doc.text("#", colSNo, curY + 5.8, { align: "center" });
    doc.text("ITEM &", colProduct, curY + 3.9);
    doc.text("HSN CODE", colProduct, curY + 7.2);
    doc.text("BATCH", colBatch, curY + 5.8);
    doc.text("UNIT RATE", colRate + 14, curY + 3.9, { align: "right" });
    doc.text("(Rs.)", colRate + 14, curY + 7.2, { align: "right" });
    doc.text("RETURN", colQty, curY + 3.9, { align: "center" });
    doc.text("QTY", colQty, curY + 7.2, { align: "center" });
    doc.text("REFUND", colAmount, curY + 3.9, { align: "right" });
    doc.text("(Rs.)", colAmount, curY + 7.2, { align: "right" });
  }

  drawCreditNoteHeader(y);
  y += headerHeight;

  // Table Body
  let totalUnits = 0;

  for (let i = 0; i < data.items.length; i++) {
    const item = data.items[i];
    totalUnits += item.quantity_returned;

    const itemDesc = item.hsn_code
      ? `${item.product_name}\nHSN: ${item.hsn_code}`
      : item.product_name;
    const nameLines = doc.splitTextToSize(itemDesc, productWidth);
    const rowHeight = Math.max(7, nameLines.length * 3.4 + 2.5);

    // Page overflow safety
    if (y + rowHeight > pageHeight - 35) {
      doc.addPage("a5", "portrait");
      y = 12;
      drawCreditNoteHeader(y);
      y += headerHeight;
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.8);
    doc.setTextColor(51, 65, 85);

    // S.No
    doc.text(String(i + 1), colSNo, y + 3.8, { align: "center" });

    // Item & HSN
    doc.text(nameLines, colProduct, y + 3.8);

    // Batch
    doc.text((item.batch || "—").slice(0, 10), colBatch, y + 3.8);

    // Rate
    doc.text(Number(item.unit_price).toFixed(2), colRate + 14, y + 3.8, {
      align: "right",
    });

    // Qty
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(String(item.quantity_returned), colQty, y + 3.8, {
      align: "center",
    });
    doc.setFont("helvetica", "normal");
    doc.setTextColor(51, 65, 85);

    // Amount
    doc.setFont("helvetica", "bold");
    doc.text(Number(item.refund_amount).toFixed(2), colAmount, y + 3.8, {
      align: "right",
    });
    doc.setFont("helvetica", "normal");

    y += rowHeight;

    // Row divider
    doc.setDrawColor(226, 232, 240);
    doc.line(left, y, right, y);
  }

  // 4. Totals Box
  y += 3;
  if (y > pageHeight - 40) {
    doc.addPage("a5", "portrait");
    y = 15;
  }

  doc.setFillColor(255, 241, 242); // rose-50
  doc.rect(left, y, printableWidth, 8, "F");
  doc.setDrawColor(254, 205, 211); // rose-200
  doc.rect(left, y, printableWidth, 8, "S");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(159, 18, 57); // rose-900

  doc.text(
    `Items: ${data.items.length}   |   Units Returned: ${totalUnits}`,
    left + 4,
    y + 5.2,
  );

  doc.setFontSize(8.5);
  doc.text(
    `TOTAL REFUND: ${formatCurrency(data.total_refund)}`,
    right - 4,
    y + 5.2,
    { align: "right" },
  );

  y += 12;

  // Restock & Compliance note
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.2);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "* Verified: Returned items inspected in intact packaging and restocked into active store inventory.",
    left,
    y,
  );
  doc.text(
    "* Statutory credit memo issued pursuant to pharmacy sales return policies.",
    left,
    y + 3.2,
  );

  y += 14;
  if (y > pageHeight - 15) {
    doc.addPage("a5", "portrait");
    y = 20;
  }

  // Signatures
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(51, 65, 85);

  doc.setDrawColor(203, 213, 225);
  doc.line(left + 5, y, left + 45, y);
  doc.text("Customer Signature", left + 8, y + 4);

  doc.line(right - 50, y, right - 5, y);
  doc.text("Authorized Pharmacist", right - 45, y + 4);

  // Save PDF
  doc.save(`${data.credit_note_no}_Return.pdf`);
}
