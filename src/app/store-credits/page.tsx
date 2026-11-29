"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  CircleDollarSign,
  Coins,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FileText,
  Globe2,
  RefreshCw,
  Settings,
  Share2,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import { jsPDF } from "jspdf";
import Link from "next/link";
import { inr } from "@/components/shared";
import { useApp } from "@/components/app-provider";
import { useRecordsPagination } from "@/components/records-pagination";
import { RecordsFilterBar } from "@/components/records-filter-bar";

type Redemption = {
  redemption_id: string;
  invoice_no: string;
  store_name: string;
  amount: number;
  reversed_amount: number;
  created_at: string;
};

type Adjustment = {
  adjustment_type: "void_credit" | "reverse_redemption";
  amount: number;
  reason: string;
  created_at: string;
};

type StoreCreditClaim = {
  credit_id: string;
  store_name: string;
  credit_note_no: string;
  customer_name: string | null;
  customer_phone: string;
  issued_amount: number;
  redeemed_amount: number;
  remaining_amount: number;
  voided_amount: number;
  issued_at: string;
  expires_at: string | null;
  branch_policy: "same_store" | "all_branches";
  redemptions: Redemption[];
  adjustments: Adjustment[];
};

type Reconciliation = {
  issued_total: number;
  redeemed_total: number;
  reversed_total: number;
  expired_total: number;
  voided_total: number;
  outstanding_total: number;
};

function dateLabel(value: string) {
  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function StoreCreditsPage() {
  const { client, profile, allBranches } = useApp();
  const [claims, setClaims] = useState<StoreCreditClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<
    "all" | "available" | "partial" | "redeemed" | "expired" | "voided"
  >("all");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [revealedPhones, setRevealedPhones] = useState<Set<string>>(new Set());
  const [selectedCustomerPhone, setSelectedCustomerPhone] = useState<
    string | null
  >(null);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [reportFromDate, setReportFromDate] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 29);
    return date.toISOString().slice(0, 10);
  });
  const [reportToDate, setReportToDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [reconciliation, setReconciliation] = useState<Reconciliation | null>(
    null,
  );
  const [showReconciliation, setShowReconciliation] = useState(false);
  const [notice, setNotice] = useState("");
  const canManage = profile?.role === "owner" || profile?.role === "admin";

  const loadClaims = useCallback(async () => {
    if (!client) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    const { data, error: rpcError } = await client.rpc(
      "get_store_credit_claims",
      {
        all_branches_input: allBranches && profile?.role === "owner",
      },
    );
    if (rpcError) {
      setError(rpcError.message);
      setClaims([]);
    } else {
      setClaims((data || []) as StoreCreditClaim[]);
    }
    setLoading(false);
  }, [allBranches, client, profile?.role]);

  const loadReconciliation = useCallback(async () => {
    if (!client) return;
    if (reportFromDate > reportToDate) {
      setReconciliation(null);
      return;
    }
    const { data, error: reportError } = await client.rpc(
      "get_store_credit_reconciliation",
      {
        from_date: reportFromDate,
        to_date: reportToDate,
        all_branches_input: allBranches && profile?.role === "owner",
      },
    );
    if (reportError) {
      setError(reportError.message);
      return;
    }
    setReconciliation((data?.[0] as Reconciliation) || null);
  }, [allBranches, client, profile?.role, reportFromDate, reportToDate]);

  useEffect(() => {
    void loadClaims();
  }, [loadClaims]);

  useEffect(() => {
    void loadReconciliation();
  }, [loadReconciliation]);

  const dateFilteredClaims = useMemo(
    () =>
      claims.filter((claim) => {
        const issuedOn = claim.issued_at.slice(0, 10);
        return (
          (!fromDate || issuedOn >= fromDate) && (!toDate || issuedOn <= toDate)
        );
      }),
    [claims, fromDate, toDate],
  );

  const filteredClaims = useMemo(() => {
    const search = query.trim().toLowerCase();
    return dateFilteredClaims.filter((claim) => {
      const matchesSearch =
        !search ||
        `${claim.customer_name || ""} ${claim.customer_phone} ${claim.credit_note_no} ${claim.store_name}`
          .toLowerCase()
          .includes(search);
      const remaining = Number(claim.remaining_amount);
      const isExpired = Boolean(
        claim.expires_at && new Date(claim.expires_at) <= new Date(),
      );
      const redeemed = Number(claim.redeemed_amount) > 0;
      const matchesStatus =
        status === "all" ||
        (status === "available" && remaining > 0 && !isExpired && !redeemed) ||
        (status === "partial" && remaining > 0 && !isExpired && redeemed) ||
        (status === "redeemed" &&
          remaining <= 0 &&
          Number(claim.voided_amount) === 0) ||
        (status === "expired" && remaining > 0 && isExpired) ||
        (status === "voided" &&
          remaining <= 0 &&
          Number(claim.voided_amount) > 0);
      return matchesSearch && matchesStatus;
    });
  }, [dateFilteredClaims, query, status]);
  const { pageItems: pagedClaims, pagination } =
    useRecordsPagination(filteredClaims);

  const summary = useMemo(
    () =>
      dateFilteredClaims.reduce(
        (totals, claim) => ({
          issued: totals.issued + Number(claim.issued_amount || 0),
          redeemed: totals.redeemed + Number(claim.redeemed_amount || 0),
          remaining:
            totals.remaining +
            (claim.expires_at && new Date(claim.expires_at) <= new Date()
              ? 0
              : Number(claim.remaining_amount || 0)),
        }),
        { issued: 0, redeemed: 0, remaining: 0 },
      ),
    [dateFilteredClaims],
  );

  const noClient = !client;
  const viewingAllBranches =
    profile?.role === "admin" || (profile?.role === "owner" && allBranches);
  const summaryCards = [
    {
      label: "Credit issued",
      amount: summary.issued,
      Icon: Coins,
      tone: "bg-teal-50 text-teal-800 dark:bg-teal-950/50 dark:text-teal-200",
    },
    {
      label: "Credit redeemed",
      amount: summary.redeemed,
      Icon: CircleDollarSign,
      tone: "bg-violet-50 text-violet-800 dark:bg-violet-950/50 dark:text-violet-200",
    },
    {
      label: "Balance available",
      amount: summary.remaining,
      Icon: Wallet,
      tone: "bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
    },
  ];

  const customerClaims = selectedCustomerPhone
    ? claims.filter((claim) => claim.customer_phone === selectedCustomerPhone)
    : [];
  const {
    pageItems: pagedCustomerClaims,
    pagination: customerClaimsPagination,
  } = useRecordsPagination(customerClaims);

  function claimStatus(claim: StoreCreditClaim) {
    const remaining = Number(claim.remaining_amount);
    if (
      remaining > 0 &&
      claim.expires_at &&
      new Date(claim.expires_at) <= new Date()
    ) {
      return {
        label: "Expired",
        tone: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200",
      };
    }
    if (remaining > 0 && Number(claim.redeemed_amount) > 0) {
      return {
        label: "Partially used",
        tone: "bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200",
      };
    }
    if (remaining > 0) {
      return {
        label: "Available",
        tone: "bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-200",
      };
    }
    if (Number(claim.voided_amount) > 0) {
      return {
        label: "Voided",
        tone: "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200",
      };
    }
    return {
      label: "Redeemed",
      tone: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
    };
  }

  function togglePhone(creditId: string) {
    setRevealedPhones((previous) => {
      const next = new Set(previous);
      if (next.has(creditId)) next.delete(creditId);
      else next.add(creditId);
      return next;
    });
  }

  function exportCsv() {
    const quote = (value: string | number) =>
      `"${String(value).replaceAll('"', '""')}"`;
    const rows = [
      [
        "Customer",
        "Phone",
        "Branch",
        "Credit Note",
        "Issued",
        "Redeemed",
        "Voided",
        "Remaining",
        "Status",
        "Issued At",
        "Expires At",
      ],
      ...filteredClaims.map((claim) => [
        claim.customer_name || "Customer",
        claim.customer_phone,
        claim.store_name,
        claim.credit_note_no,
        Number(claim.issued_amount).toFixed(2),
        Number(claim.redeemed_amount).toFixed(2),
        Number(claim.voided_amount).toFixed(2),
        Number(claim.remaining_amount).toFixed(2),
        claimStatus(claim).label,
        claim.issued_at,
        claim.expires_at || "Never",
      ]),
    ];
    const csv = rows.map((row) => row.map(quote).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `store-credit-claims-${fromDate || "all"}-${toDate || "all"}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function downloadReceipt(claim: StoreCreditClaim) {
    if (!client) return;
    const { data: receiptRows, error: receiptError } = await client.rpc(
      "get_store_credit_receipt_details",
      { credit_id_input: claim.credit_id },
    );
    if (receiptError || !receiptRows?.[0]) {
      setNotice(receiptError?.message || "Could not load the receipt details.");
      return;
    }
    const receiptDetails = receiptRows[0] as {
      store_name: string;
      store_address: string;
      original_invoice_no: string;
      sales_return_no: string;
    };
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 12;
    const right = pageWidth - margin;
    const width = pageWidth - margin * 2;
    const expired = Boolean(
      claim.expires_at && new Date(claim.expires_at) <= new Date(),
    );
    const available = expired ? 0 : Number(claim.remaining_amount);
    const status =
      expired && Number(claim.remaining_amount) > 0
        ? "Expired"
        : claimStatus(claim).label;
    const money = (amount: number) =>
      `Rs. ${Number(amount || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;

    // Keep the receipt in the same formal letter layout as Purchase Orders.
    let y = 12;
    pdf.setFillColor(15, 23, 42);
    pdf.rect(margin, y, width, 34, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(12);
    pdf.text(
      receiptDetails.store_name ||
        claim.store_name ||
        "SREE RAMA MEDICAL & FANCY STORES",
      margin + 5,
      y + 7,
      { maxWidth: 100 },
    );
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.setTextColor(203, 213, 225);
    const addressLines = pdf
      .splitTextToSize(receiptDetails.store_address || "", 100)
      .slice(0, 2);
    if (addressLines.length) pdf.text(addressLines, margin + 5, y + 13);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.5);
    pdf.setTextColor(226, 232, 240);
    pdf.text(`Issued: ${dateLabel(claim.issued_at)}`, margin + 5, y + 27);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.setTextColor(245, 158, 11);
    pdf.text("STORE CREDIT", right - 5, y + 7, { align: "right" });
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(226, 232, 240);
    pdf.text(`Credit Note: ${claim.credit_note_no}`, right - 5, y + 13, {
      align: "right",
    });
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7);
    pdf.setTextColor(226, 232, 240);
    pdf.text(`Status: ${status}`, right - 5, y + 19, { align: "right" });
    y += 37;

    // Receipt details follow the same compact metadata panel as a Purchase Order.
    pdf.setFillColor(248, 250, 252);
    pdf.rect(margin, y, width, 34, "F");
    pdf.setDrawColor(226, 232, 240);
    pdf.rect(margin, y, width, 34, "S");
    const labelColor: [number, number, number] = [51, 65, 85];
    const valueColor: [number, number, number] = [30, 41, 59];
    const detail = (
      label: string,
      value: string,
      x: number,
      baseline: number,
      valueX: number,
      maxWidth: number,
    ) => {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(...labelColor);
      pdf.text(label, x, baseline);
      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(...valueColor);
      pdf.text(value, valueX, baseline, { maxWidth });
    };
    detail(
      "Customer:",
      claim.customer_name || "Customer",
      margin + 5,
      y + 6.5,
      margin + 28,
      55,
    );
    detail(
      "Phone:",
      claim.customer_phone,
      margin + 5,
      y + 13.5,
      margin + 28,
      55,
    );
    detail(
      "Original Invoice:",
      receiptDetails.original_invoice_no,
      margin + 5,
      y + 20.5,
      margin + 28,
      65,
    );
    detail(
      "Issued Amount:",
      money(Number(claim.issued_amount)),
      margin + 5,
      y + 27.5,
      margin + 28,
      65,
    );
    detail(
      "Sales Return No:",
      receiptDetails.sales_return_no,
      margin + 95,
      y + 6.5,
      margin + 124,
      50,
    );
    detail(
      "Redeemed:",
      money(Number(claim.redeemed_amount)),
      margin + 95,
      y + 13.5,
      margin + 124,
      50,
    );
    detail(
      "Expires:",
      claim.expires_at ? dateLabel(claim.expires_at) : "Never",
      margin + 95,
      y + 20.5,
      margin + 124,
      50,
    );
    detail(
      "Valid At:",
      claim.branch_policy === "all_branches"
        ? "All branches"
        : claim.store_name,
      margin + 95,
      y + 27.5,
      margin + 124,
      50,
    );
    y += 39;

    const rows = [
      {
        description: "Store credit issued",
        reference: claim.credit_note_no,
        date: dateLabel(claim.issued_at),
        timestamp: claim.issued_at,
        amount: Number(claim.issued_amount),
      },
      ...claim.redemptions.map((redemption) => ({
        description: `Credit redeemed - ${redemption.store_name}`,
        reference: `Invoice ${redemption.invoice_no}`,
        date: dateLabel(redemption.created_at),
        timestamp: redemption.created_at,
        amount: -Number(redemption.amount),
      })),
      ...claim.adjustments.map((adjustment) => ({
        description:
          adjustment.adjustment_type === "void_credit"
            ? `Credit voided - ${adjustment.reason}`
            : `Redemption reversed - ${adjustment.reason}`,
        reference: "Adjustment",
        date: dateLabel(adjustment.created_at),
        timestamp: adjustment.created_at,
        amount:
          adjustment.adjustment_type === "void_credit"
            ? -Number(adjustment.amount)
            : Number(adjustment.amount),
      })),
    ].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    const colNo = margin + 4;
    const colDescription = margin + 14;
    const colReference = margin + 105;
    const colAmount = right - 4;
    const drawLedgerHeader = () => {
      pdf.setFillColor(241, 245, 249);
      pdf.rect(margin, y, width, 10, "F");
      pdf.setDrawColor(203, 213, 225);
      pdf.rect(margin, y, width, 10, "S");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.setTextColor(30, 41, 59);
      pdf.text("#", colNo, y + 6.3);
      pdf.text("DESCRIPTION", colDescription, y + 6.3);
      pdf.text("REFERENCE / DATE", colReference, y + 6.3);
      pdf.text("AMOUNT (Rs.)", colAmount, y + 6.3, { align: "right" });
      y += 10;
    };
    drawLedgerHeader();
    if (!rows.length) {
      rows.push({
        description: "No activity recorded",
        reference: "—",
        date: "",
        timestamp: "",
        amount: 0,
      });
    }
    rows.forEach((row, index) => {
      const descriptionLines = pdf.splitTextToSize(row.description, 87);
      const rowHeight = Math.max(9, descriptionLines.length * 3.5 + 4);
      if (y + rowHeight > pageHeight - 35) {
        pdf.addPage("a4", "portrait");
        y = 15;
        drawLedgerHeader();
      }
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.2);
      pdf.setTextColor(51, 65, 85);
      pdf.text(String(index + 1), colNo, y + 5.5);
      pdf.text(descriptionLines, colDescription, y + 5.5);
      pdf.text(`${row.reference}\n${row.date}`, colReference, y + 4.3, {
        maxWidth: 70,
      });
      pdf.setFont("helvetica", "bold");
      pdf.text(money(Math.abs(row.amount)), colAmount, y + 5.5, {
        align: "right",
      });
      pdf.setDrawColor(226, 232, 240);
      pdf.line(margin, y + rowHeight, right, y + rowHeight);
      y += rowHeight;
    });

    y += 4;
    if (y > pageHeight - 28) {
      pdf.addPage("a4", "portrait");
      y = 18;
    }
    pdf.setFillColor(254, 243, 199);
    pdf.rect(margin, y, width, 11, "F");
    pdf.setDrawColor(252, 211, 77);
    pdf.rect(margin, y, width, 11, "S");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(146, 64, 14);
    pdf.text("AVAILABLE STORE CREDIT", margin + 5, y + 7);
    pdf.setFontSize(10);
    pdf.text(money(available), right - 5, y + 7, { align: "right" });
    y += 18;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.setTextColor(100, 116, 139);
    pdf.text(
      "This receipt records the store credit balance and its activity.",
      margin,
      y,
    );
    pdf.save(`${claim.credit_note_no}_Store_Credit.pdf`);
  }

  async function shareReceipt(claim: StoreCreditClaim) {
    const expired = Boolean(
      claim.expires_at && new Date(claim.expires_at) <= new Date(),
    );
    const text = `${claim.store_name}\nStore credit ${claim.credit_note_no}\nIssued: ${inr(Number(claim.issued_amount))}\nAvailable balance: ${inr(expired ? 0 : Number(claim.remaining_amount))}${expired ? "\nThis credit has expired." : claim.expires_at ? `\nExpires: ${new Date(claim.expires_at).toLocaleDateString("en-IN")}` : ""}`;
    try {
      if (navigator.share)
        await navigator.share({ title: "Store credit receipt", text });
      else {
        await navigator.clipboard.writeText(text);
        setNotice(
          "Receipt details copied. Paste them into a message to the customer.",
        );
      }
    } catch (shareError) {
      if (shareError instanceof Error && shareError.name !== "AbortError") {
        setNotice("Unable to share receipt from this browser.");
      }
    }
  }

  async function voidCredit(claim: StoreCreditClaim) {
    if (!client) return;
    const reason = window.prompt(
      `Void the remaining ${inr(Number(claim.remaining_amount))} for ${claim.credit_note_no}. Enter a reason:`,
    );
    if (!reason?.trim()) return;
    const { error: actionError } = await client.rpc("void_store_credit", {
      credit_id_input: claim.credit_id,
      reason_input: reason,
    });
    if (actionError) setError(actionError.message);
    else {
      setNotice(`Remaining balance for ${claim.credit_note_no} was voided.`);
      await loadClaims();
      await loadReconciliation();
    }
  }

  async function reverseRedemption(redemption: Redemption) {
    if (!client) return;
    const reason = window.prompt(
      `Reverse the ${inr(Number(redemption.amount))} redemption on ${redemption.invoice_no}? Enter a reason:`,
    );
    if (!reason?.trim()) return;
    const { error: actionError } = await client.rpc(
      "reverse_store_credit_redemption",
      {
        redemption_id_input: redemption.redemption_id,
        reason_input: reason,
      },
    );
    if (actionError) setError(actionError.message);
    else {
      setNotice(
        `Redemption on ${redemption.invoice_no} was reversed. The invoice now shows the adjusted store-credit tender.`,
      );
      await loadClaims();
      await loadReconciliation();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-4">
          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-700 text-white shadow-lg shadow-emerald-900/15">
            <Wallet size={25} />
          </div>
          <div>
            <p className="text-sm font-medium text-teal-700 dark:text-teal-300">
              {viewingAllBranches ? "All branches" : "Active branch"}
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Store credit claims
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Track credit issued from returns, redemptions, and balances still
              available.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              void Promise.all([loadClaims(), loadReconciliation()])
            }
            disabled={loading || noClient}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-700 dark:hover:bg-teal-600"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
          <Link
            href="/settings/store-credits"
            aria-label="Store credit settings"
            title="Store credit settings"
            className="grid h-11 w-11 place-items-center rounded-xl bg-slate-100 text-slate-700 shadow-sm transition hover:bg-teal-100 hover:text-teal-800 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-teal-950/50"
          >
            <Settings size={18} />
          </Link>

          <button
            type="button"
            onClick={() => setShowReconciliation((visible) => !visible)}
            aria-label={
              showReconciliation
                ? "Hide reconciliation sidebar"
                : "Show reconciliation sidebar"
            }
            title="Toggle reconciliation sidebar"
            aria-pressed={showReconciliation}
            className={`grid h-11 w-11 place-items-center rounded-xl shadow-sm transition ${showReconciliation ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200" : "bg-slate-100 text-slate-600 hover:bg-indigo-100 dark:bg-slate-800 dark:text-slate-300"}`}
          >
            <Globe2 size={18} />
          </button>
        </div>
      </div>

      {noClient ? (
        <div className="rounded-2xl bg-amber-100 p-5 text-sm text-amber-900 shadow-sm dark:bg-amber-950/50 dark:text-amber-200">
          Connect Supabase to view store credit claims.
        </div>
      ) : (
        <>
          {notice && (
            <div className="rounded-xl bg-teal-100 px-4 py-3 text-sm text-teal-900 dark:bg-teal-950/50 dark:text-teal-200">
              {notice}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-3">
            {summaryCards.map(({ label, amount, Icon, tone }) => (
              <div key={label} className={`rounded-2xl p-5 shadow-sm ${tone}`}>
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider opacity-70">
                    {label}
                  </p>
                  <Icon size={19} />
                </div>
                <p className="mt-4 text-3xl font-bold tabular-nums tracking-tight">
                  {inr(amount)}
                </p>
              </div>
            ))}
          </div>

          <RecordsFilterBar
            fields={[
              {
                key: "query",
                type: "search",
                placeholder: "Search customer, phone, credit note, or branch",
              },
              {
                key: "status",
                type: "select",
                label: "Claim status",
                options: [
                  { value: "available", label: "Balance available" },
                  { value: "partial", label: "Partially used" },
                  { value: "redeemed", label: "Fully redeemed" },
                  { value: "expired", label: "Expired" },
                  { value: "voided", label: "Voided" },
                ],
                emptyOption: "All claims",
              },
              {
                key: "fromDate",
                type: "date",
                label: "Issued from",
                maxKey: "toDate",
              },
              {
                key: "toDate",
                type: "date",
                label: "Issued to",
                minKey: "fromDate",
              },
            ]}
            values={{
              query,
              status: status === "all" ? "" : status,
              fromDate,
              toDate,
            }}
            onChange={(key, value) => {
              if (key === "query") setQuery(value);
              if (key === "status")
                setStatus((value || "all") as typeof status);
              if (key === "fromDate") setFromDate(value);
              if (key === "toDate") setToDate(value);
            }}
            onClear={() => {
              setQuery("");
              setStatus("all");
              setFromDate("");
              setToDate("");
            }}
          >
            <button
              type="button"
              onClick={exportCsv}
              disabled={!filteredClaims.length}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
            >
              <Download size={15} /> Export CSV
            </button>
          </RecordsFilterBar>

          {fromDate && toDate && fromDate > toDate && (
            <p className="rounded-xl bg-rose-100 p-3 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
              Choose a start date on or before the end date.
            </p>
          )}

          {error && (
            <div className="rounded-xl bg-rose-100 p-4 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
              {error}
            </div>
          )}

          <div
            className={`grid items-start gap-5 ${showReconciliation ? "xl:grid-cols-[minmax(0,1fr)_360px]" : "grid-cols-1"}`}
          >
            <div className="min-w-0 overflow-hidden rounded-2xl bg-white p-2 shadow-sm dark:bg-slate-900">
              {loading ? (
                <p className="p-10 text-center text-sm text-slate-500">
                  Loading store credit claims…
                </p>
              ) : filteredClaims.length === 0 ? (
                <div className="p-10 text-center">
                  <CreditCard
                    className="mx-auto mb-3 text-slate-300"
                    size={28}
                  />
                  <p className="font-semibold">No store credit claims found</p>
                  <p className="mt-1 text-sm text-slate-500">
                    Claims issued from returns will appear here.
                  </p>
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto px-2">
                    <table className="w-full min-w-[900px] border-separate border-spacing-y-2 text-left text-sm">
                      <thead className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        <tr>
                          <th className="px-4 py-3">Customer</th>
                          {viewingAllBranches && (
                            <th className="px-4 py-3">Branch</th>
                          )}
                          <th className="px-4 py-3">Credit note</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Issued</th>
                          <th className="px-4 py-3 text-right">Redeemed</th>
                          <th className="px-4 py-3 text-right">Remaining</th>
                          <th className="px-4 py-3 text-right">Uses</th>
                          <th className="px-4 py-3">Issued at</th>
                          <th className="px-4 py-3">Expires</th>
                          <th className="px-4 py-3" />
                        </tr>
                      </thead>
                      <tbody>
                        {pagedClaims.map((claim) => {
                          const isOpen = expanded === claim.credit_id;
                          const balance = Number(claim.remaining_amount);
                          const redemptions = claim.redemptions || [];
                          const badge = claimStatus(claim);
                          const phoneIsRevealed = revealedPhones.has(
                            claim.credit_id,
                          );
                          return (
                            <Fragment key={claim.credit_id}>
                              <tr className="group">
                                <td className="rounded-l-xl bg-slate-50 px-4 py-4 dark:bg-slate-800/70">
                                  <p className="font-semibold text-slate-900 dark:text-white">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedCustomerPhone(
                                          claim.customer_phone,
                                        )
                                      }
                                      className="text-left font-semibold text-slate-900 hover:text-teal-700 dark:text-white dark:hover:text-teal-300"
                                    >
                                      {claim.customer_name || "Customer"}
                                    </button>
                                  </p>
                                  <div className="flex items-center gap-1 text-xs text-slate-500">
                                    <span>
                                      {phoneIsRevealed
                                        ? claim.customer_phone
                                        : `••••••${claim.customer_phone.slice(-4)}`}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        togglePhone(claim.credit_id)
                                      }
                                      aria-label={
                                        phoneIsRevealed
                                          ? "Hide phone number"
                                          : "Reveal phone number"
                                      }
                                      className="rounded p-1 hover:bg-slate-200 dark:hover:bg-slate-700"
                                    >
                                      {phoneIsRevealed ? (
                                        <EyeOff size={13} />
                                      ) : (
                                        <Eye size={13} />
                                      )}
                                    </button>
                                  </div>
                                </td>
                                {viewingAllBranches && (
                                  <td className="bg-slate-50 px-4 py-4 dark:bg-slate-800/70">
                                    {claim.store_name}
                                  </td>
                                )}
                                <td className="bg-slate-50 px-4 py-4 font-medium text-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
                                  {claim.credit_note_no}
                                </td>
                                <td className="bg-slate-50 px-4 py-4 dark:bg-slate-800/70">
                                  <span
                                    className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${badge.tone}`}
                                  >
                                    {badge.label}
                                  </span>
                                </td>
                                <td className="bg-slate-50 px-4 py-4 text-right tabular-nums dark:bg-slate-800/70">
                                  {inr(Number(claim.issued_amount))}
                                </td>
                                <td className="bg-slate-50 px-4 py-4 text-right tabular-nums text-violet-700 dark:bg-slate-800/70 dark:text-violet-300">
                                  {inr(Number(claim.redeemed_amount))}
                                </td>
                                <td className="bg-slate-50 px-4 py-4 text-right font-bold tabular-nums text-teal-800 dark:bg-slate-800/70 dark:text-teal-300">
                                  {inr(balance)}
                                </td>
                                <td className="bg-slate-50 px-4 py-4 text-right tabular-nums dark:bg-slate-800/70">
                                  {redemptions.length}
                                </td>
                                <td className="bg-slate-50 px-4 py-4 text-xs text-slate-500 dark:bg-slate-800/70">
                                  {dateLabel(claim.issued_at)}
                                </td>
                                <td className="bg-slate-50 px-4 py-4 text-xs text-slate-500 dark:bg-slate-800/70">
                                  {claim.expires_at
                                    ? new Date(
                                        claim.expires_at,
                                      ).toLocaleDateString("en-IN")
                                    : "Never"}
                                </td>
                                <td className="rounded-r-xl bg-slate-50 px-4 py-4 text-right dark:bg-slate-800/70">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpanded(
                                        isOpen ? null : claim.credit_id,
                                      )
                                    }
                                    aria-label={
                                      isOpen
                                        ? "Hide redemption history"
                                        : "Show redemption history"
                                    }
                                    className="rounded-lg p-2 text-teal-700 hover:bg-teal-100 dark:text-teal-300 dark:hover:bg-teal-900/50"
                                  >
                                    {isOpen ? (
                                      <ChevronUp size={16} />
                                    ) : (
                                      <ChevronDown size={16} />
                                    )}
                                  </button>
                                </td>
                              </tr>
                              {isOpen && (
                                <tr>
                                  <td
                                    colSpan={viewingAllBranches ? 11 : 10}
                                    className="rounded-xl bg-teal-50 px-6 py-4 dark:bg-teal-950/30"
                                  >
                                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                      Redemption history
                                    </p>
                                    {redemptions.length ? (
                                      <div className="space-y-2">
                                        {redemptions.map(
                                          (redemption, index) => (
                                            <div
                                              key={`${redemption.invoice_no}-${index}`}
                                              className="flex flex-wrap justify-between gap-2 text-sm"
                                            >
                                              <span>
                                                Invoice {redemption.invoice_no}{" "}
                                                · {redemption.store_name} ·{" "}
                                                {dateLabel(
                                                  redemption.created_at,
                                                )}
                                              </span>
                                              <span className="flex items-center gap-3 font-semibold">
                                                {inr(
                                                  Number(redemption.amount) -
                                                    Number(
                                                      redemption.reversed_amount,
                                                    ),
                                                )}
                                                {Number(
                                                  redemption.reversed_amount,
                                                ) > 0 && (
                                                  <span className="text-xs font-medium text-blue-700">
                                                    {inr(
                                                      Number(
                                                        redemption.reversed_amount,
                                                      ),
                                                    )}{" "}
                                                    reversed
                                                  </span>
                                                )}
                                                {canManage &&
                                                  Number(
                                                    redemption.reversed_amount,
                                                  ) === 0 && (
                                                    <button
                                                      type="button"
                                                      onClick={() =>
                                                        void reverseRedemption(
                                                          redemption,
                                                        )
                                                      }
                                                      className="rounded-lg bg-blue-100 px-2.5 py-1 text-xs font-bold text-blue-800 hover:bg-blue-200 dark:bg-blue-950/60 dark:text-blue-200"
                                                    >
                                                      Reverse
                                                    </button>
                                                  )}
                                              </span>
                                            </div>
                                          ),
                                        )}
                                      </div>
                                    ) : (
                                      <p className="text-sm text-slate-500">
                                        No redemptions yet.
                                      </p>
                                    )}
                                    {claim.adjustments?.length > 0 && (
                                      <div className="mt-4 rounded-xl bg-amber-100/70 p-3 dark:bg-amber-950/30">
                                        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-amber-900 dark:text-amber-200">
                                          Adjustments
                                        </p>
                                        {claim.adjustments.map(
                                          (adjustment, index) => (
                                            <p
                                              key={`${adjustment.adjustment_type}-${index}`}
                                              className="text-xs text-slate-700 dark:text-slate-300"
                                            >
                                              {adjustment.adjustment_type ===
                                              "void_credit"
                                                ? "Voided"
                                                : "Redemption reversed"}{" "}
                                              {inr(Number(adjustment.amount))} ·{" "}
                                              {adjustment.reason} ·{" "}
                                              {dateLabel(adjustment.created_at)}
                                            </p>
                                          ),
                                        )}
                                      </div>
                                    )}
                                    <div className="mt-4 flex flex-wrap gap-2">
                                      <button
                                        type="button"
                                        onClick={() => downloadReceipt(claim)}
                                        className="inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-xs font-bold text-teal-800 shadow-sm hover:bg-teal-100 dark:bg-slate-800 dark:text-teal-200"
                                      >
                                        <Download size={14} /> Download PDF
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void shareReceipt(claim)}
                                        className="inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-xs font-bold text-indigo-800 shadow-sm hover:bg-indigo-100 dark:bg-slate-800 dark:text-indigo-200"
                                      >
                                        <Share2 size={14} /> Share receipt
                                      </button>
                                      {canManage && balance > 0 && (
                                        <button
                                          type="button"
                                          onClick={() => void voidCredit(claim)}
                                          className="inline-flex items-center gap-2 rounded-lg bg-rose-100 px-3 py-2 text-xs font-bold text-rose-800 hover:bg-rose-200 dark:bg-rose-950/60 dark:text-rose-200"
                                        >
                                          <ShieldAlert size={14} /> Void
                                          remaining credit
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {pagination}
                </>
              )}
            </div>
            {showReconciliation && (
              <aside className="space-y-4 rounded-3xl bg-gradient-to-br from-indigo-50 to-violet-50 p-5 shadow-sm dark:from-indigo-950/40 dark:to-violet-950/40 xl:sticky xl:top-20">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                      <FileText
                        size={17}
                        className="text-indigo-600 dark:text-indigo-300"
                      />{" "}
                      Reconciliation
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Outstanding balance as of the end date.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadReconciliation()}
                    title="Refresh reconciliation"
                    className="rounded-lg bg-white/80 p-2 text-indigo-700 hover:bg-white dark:bg-slate-900/70 dark:text-indigo-200"
                  >
                    <RefreshCw size={15} />
                  </button>
                </div>
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    From
                    <input
                      type="date"
                      value={reportFromDate}
                      onChange={(event) =>
                        setReportFromDate(event.target.value)
                      }
                      className="mt-1 w-full rounded-xl bg-white/80 px-3 py-2 text-sm font-normal outline-none focus:ring-2 focus:ring-indigo-500/30 dark:bg-slate-900/70 dark:text-white"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    To
                    <input
                      type="date"
                      value={reportToDate}
                      onChange={(event) => setReportToDate(event.target.value)}
                      className="mt-1 w-full rounded-xl bg-white/80 px-3 py-2 text-sm font-normal outline-none focus:ring-2 focus:ring-indigo-500/30 dark:bg-slate-900/70 dark:text-white"
                    />
                  </label>
                </div>
                {reportFromDate > reportToDate ? (
                  <p className="rounded-xl bg-rose-100 p-3 text-xs text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
                    Start date must be on or before end date.
                  </p>
                ) : reconciliation ? (
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      [
                        "Issued",
                        reconciliation.issued_total,
                        "text-teal-700 dark:text-teal-300",
                      ],
                      [
                        "Redeemed",
                        reconciliation.redeemed_total,
                        "text-violet-700 dark:text-violet-300",
                      ],
                      [
                        "Reversed",
                        reconciliation.reversed_total,
                        "text-blue-700 dark:text-blue-300",
                      ],
                      [
                        "Expired",
                        reconciliation.expired_total,
                        "text-rose-700 dark:text-rose-300",
                      ],
                      [
                        "Voided",
                        reconciliation.voided_total,
                        "text-amber-800 dark:text-amber-300",
                      ],
                      [
                        "Outstanding",
                        reconciliation.outstanding_total,
                        "text-indigo-800 dark:text-indigo-200",
                      ],
                    ].map(([label, amount, tone]) => (
                      <div
                        key={String(label)}
                        className="rounded-xl bg-white/80 p-3 dark:bg-slate-900/70"
                      >
                        <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                          {label}
                        </p>
                        <p
                          className={`mt-1 text-base font-bold tabular-nums ${tone}`}
                        >
                          {inr(Number(amount))}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-xl bg-white/70 p-4 text-center text-xs text-slate-500 dark:bg-slate-900/60">
                    Loading report…
                  </p>
                )}
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {reportFromDate} through {reportToDate}
                </p>
              </aside>
            )}
          </div>
        </>
      )}
      {selectedCustomerPhone && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <section className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                  Customer account
                </p>
                <h2 className="mt-1 text-xl font-bold">
                  {customerClaims[0]?.customer_name || "Customer"}
                </h2>
                <p className="text-sm text-slate-500">
                  {selectedCustomerPhone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomerPhone(null)}
                className="rounded-xl bg-slate-100 px-3 py-2 text-sm font-semibold hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700"
              >
                Close
              </button>
            </div>
            <div className="mt-5 grid grid-cols-3 gap-3">
              {[
                [
                  "Issued",
                  customerClaims.reduce(
                    (sum, claim) => sum + Number(claim.issued_amount),
                    0,
                  ),
                ],
                [
                  "Used",
                  customerClaims.reduce(
                    (sum, claim) => sum + Number(claim.redeemed_amount),
                    0,
                  ),
                ],
                [
                  "Available",
                  customerClaims.reduce(
                    (sum, claim) =>
                      sum +
                      (claim.expires_at &&
                      new Date(claim.expires_at) <= new Date()
                        ? 0
                        : Number(claim.remaining_amount)),
                    0,
                  ),
                ],
              ].map(([label, amount]) => (
                <div
                  key={String(label)}
                  className="rounded-2xl bg-slate-100 p-3 dark:bg-slate-800"
                >
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    {label}
                  </p>
                  <p className="mt-1 font-bold tabular-nums">
                    {inr(Number(amount))}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-5 space-y-3">
              {pagedCustomerClaims.map((claim) => (
                <article
                  key={claim.credit_id}
                  className="rounded-2xl p-4 dark:bg-teal-950/30"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-bold">{claim.credit_note_no}</p>
                      <p className="text-xs text-slate-500">
                        {claim.store_name} · {dateLabel(claim.issued_at)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">
                        {inr(Number(claim.remaining_amount))} remaining
                      </p>
                      <p className="text-xs text-slate-500">
                        {claim.expires_at
                          ? `Expires ${new Date(claim.expires_at).toLocaleDateString("en-IN")}`
                          : "No expiry"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadReceipt(claim)}
                      className="rounded-lg bg-white px-3 py-2 text-xs font-bold text-teal-800 shadow-sm dark:bg-slate-800 dark:text-teal-200"
                    >
                      <Download size={13} />
                    </button>
                  </div>
                  <div className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {claim.redemptions.map((redemption) => (
                      <p key={redemption.redemption_id}>
                        {redemption.invoice_no} ·{" "}
                        {inr(
                          Number(redemption.amount) -
                            Number(redemption.reversed_amount),
                        )}
                        {Number(redemption.reversed_amount) > 0
                          ? ` (${inr(Number(redemption.reversed_amount))} reversed)`
                          : ""}
                      </p>
                    ))}
                  </div>
                </article>
              ))}
              {!customerClaims.length && (
                <p className="py-8 text-center text-sm text-slate-500">
                  No claims for this phone number.
                </p>
              )}
              {customerClaims.length > 0 && customerClaimsPagination}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
