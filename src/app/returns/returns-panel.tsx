"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  RotateCcw,
  Download,
  Calendar,
  Building2,
  RefreshCw,
  Search,
  IndianRupee,
  Receipt,
  Pill,
  Plus,
  Eye,
  X,
  CreditCard,
} from "lucide-react";
import { Branch, inr, Profile } from "@/components/shared";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { downloadCreditNotePDF } from "@/lib/credit-note-pdf";
import { SalesReturnModal } from "@/components/sales-return-modal";
import { useRecordsPagination } from "@/components/records-pagination";

type ReturnRecord = {
  id: string;
  credit_note_no: string;
  invoice_id: string;
  invoice_no: string;
  created_at: string;
  customer_name: string | null;
  customer_phone: string | null;
  refund_mode: string;
  return_reason: string;
  subtotal: number;
  total_refund: number;
  store_id: string;
  store_name: string;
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

type StoreDetails = {
  store_name: string;
  address: string;
  phone_number?: string | null;
  gstin?: string | null;
  drug_licence_no?: string | null;
};

export function ReturnsPanel({
  profile,
  branches,
  allBranches,
}: {
  profile: Profile | null;
  branches: Branch[];
  allBranches: boolean;
}) {
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const isAdmin = profile?.role === "admin";

  const [loading, setLoading] = useState(true);
  const [returns, setReturns] = useState<ReturnRecord[]>([]);
  const [storeSettingsMap, setStoreSettingsMap] = useState<
    Record<string, StoreDetails>
  >({});
  const [refundModeFilter, setRefundModeFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );

  // Modal states
  const [selectedForView, setSelectedForView] = useState<ReturnRecord | null>(
    null,
  );
  const [returnTargetInvoice, setReturnTargetInvoice] = useState<{
    id: string;
    invoice_no: string;
    customer_name?: string | null;
    customer_phone?: string | null;
    total: number;
    store_id?: string;
    store_name?: string;
    created_at: string;
  } | null>(null);
  const [showInvoiceSearchModal, setShowInvoiceSearchModal] = useState(false);
  const [invoiceSearchQuery, setInvoiceSearchQuery] = useState("");
  const [invoiceSearchResults, setInvoiceSearchResults] = useState<
    Array<{
      id: string;
      invoice_no: string;
      customer_name?: string | null;
      customer_phone?: string | null;
      total: number;
      store_id?: string;
      store_name?: string;
      created_at: string;
    }>
  >([]);
  const [searchingInvoices, setSearchingInvoices] = useState(false);

  const fetchData = useCallback(() => {
    if (!client || !profile) return;
    setLoading(true);

    async function run() {
      // 1. Fetch store settings for addresses/DL numbers
      const { data: settingsList } = await client!
        .from("store_settings")
        .select(
          "store_id, store_name, address, phone_number, drug_licence_no, gstin",
        );

      const sMap: Record<string, StoreDetails> = {};
      for (const s of (settingsList ?? []) as Array<{
        store_id: string;
        store_name: string;
        address: string;
        phone_number?: string | null;
        drug_licence_no?: string | null;
        gstin?: string | null;
      }>) {
        sMap[s.store_id] = {
          store_name: s.store_name,
          address: s.address,
          phone_number: s.phone_number,
          drug_licence_no: s.drug_licence_no,
          gstin: s.gstin,
        };
      }
      setStoreSettingsMap(sMap);

      // 2. Query sales_returns joined with invoice and return_items
      let query = client!
        .from("sales_returns")
        .select(
          `
          id,
          credit_note_no,
          invoice_id,
          created_at,
          customer_name,
          customer_phone,
          refund_mode,
          return_reason,
          subtotal,
          total_refund,
          store_id,
          stores(name),
          invoices(invoice_no),
          sales_return_items(
            product_name,
            hsn_code,
            unit_price,
            quantity_returned,
            refund_amount,
            restock_item
          )
        `,
        )
        .order("created_at", { ascending: false });

      if (!isAdmin) {
        const storeIds = branches.map((b) => b.id);
        if (!allBranches && profile!.active_store_id) {
          query = query.eq("store_id", profile!.active_store_id);
        } else if (storeIds.length > 0) {
          query = query.in("store_id", storeIds);
        }
      }

      if (fromDate) {
        query = query.gte("created_at", `${fromDate}T00:00:00.000Z`);
      }
      if (toDate) {
        query = query.lte("created_at", `${toDate}T23:59:59.999Z`);
      }

      const { data, error } = await query;
      if (error) {
        console.error("Failed to fetch sales returns:", error.message);
        setReturns([]);
        setLoading(false);
        return;
      }

      type RawReturn = {
        id: string;
        credit_note_no: string;
        invoice_id: string;
        created_at: string;
        customer_name: string | null;
        customer_phone: string | null;
        refund_mode: string;
        return_reason: string;
        subtotal: number;
        total_refund: number;
        store_id: string;
        stores: { name: string } | { name: string }[] | null;
        invoices: { invoice_no: string } | { invoice_no: string }[] | null;
        sales_return_items?: Array<{
          product_name: string;
          hsn_code: string;
          unit_price: number;
          quantity_returned: number;
          refund_amount: number;
          restock_item?: boolean;
        }>;
      };

      const mapped: ReturnRecord[] = (
        (data ?? []) as unknown as RawReturn[]
      ).map((r) => {
        const storeObj = Array.isArray(r.stores) ? r.stores[0] : r.stores;
        const invObj = Array.isArray(r.invoices) ? r.invoices[0] : r.invoices;
        const branchName =
          storeObj?.name ||
          branches.find((b) => b.id === r.store_id)?.name ||
          "Store";

        return {
          id: r.id,
          credit_note_no: r.credit_note_no,
          invoice_id: r.invoice_id,
          invoice_no: invObj?.invoice_no || "Invoice",
          created_at: r.created_at,
          customer_name: r.customer_name,
          customer_phone: r.customer_phone,
          refund_mode: r.refund_mode,
          return_reason: r.return_reason,
          subtotal: Number(r.subtotal) || 0,
          total_refund: Number(r.total_refund) || 0,
          store_id: r.store_id,
          store_name: branchName,
          items: (r.sales_return_items || []).map((i) => ({
            product_name: i.product_name,
            hsn_code: i.hsn_code,
            unit_price: Number(i.unit_price) || 0,
            quantity_returned: Number(i.quantity_returned) || 0,
            refund_amount: Number(i.refund_amount) || 0,
            restock_item: i.restock_item ?? true,
          })),
        };
      });

      setReturns(mapped);
      setLoading(false);
    }

    void run();
  }, [client, profile, isAdmin, branches, allBranches, fromDate, toDate]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        fetchData();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fetchData]);

  // Invoice Search helper for manual return trigger
  async function searchInvoicesForReturn(q: string) {
    if (!client || !q.trim()) return;
    setSearchingInvoices(true);

    let qBuilder = client
      .from("invoices")
      .select(
        "id, invoice_no, customer_name, customer_phone, total, store_id, stores(name), created_at, status",
      )
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(10);

    if (!isAdmin) {
      const storeIds = branches.map((b) => b.id);
      if (!allBranches && profile!.active_store_id) {
        qBuilder = qBuilder.eq("store_id", profile!.active_store_id);
      } else if (storeIds.length > 0) {
        qBuilder = qBuilder.in("store_id", storeIds);
      }
    }

    if (/^\d+$/.test(q.trim())) {
      qBuilder = qBuilder.or(
        `invoice_no.ilike.%${q.trim()}%,customer_phone.ilike.%${q.trim()}%`,
      );
    } else {
      qBuilder = qBuilder.or(
        `invoice_no.ilike.%${q.trim()}%,customer_name.ilike.%${q.trim()}%`,
      );
    }

    const { data } = await qBuilder;
    type RawInv = {
      id: string;
      invoice_no: string;
      customer_name: string | null;
      customer_phone: string | null;
      total: number;
      store_id: string;
      stores: { name: string } | { name: string }[] | null;
      created_at: string;
    };
    setInvoiceSearchResults(
      ((data || []) as unknown as RawInv[]).map((inv) => {
        const storeObj = Array.isArray(inv.stores) ? inv.stores[0] : inv.stores;
        return {
          id: inv.id,
          invoice_no: inv.invoice_no,
          customer_name: inv.customer_name,
          customer_phone: inv.customer_phone,
          total: Number(inv.total),
          store_id: inv.store_id,
          store_name:
            storeObj?.name ||
            branches.find((b) => b.id === inv.store_id)?.name ||
            "Store",
          created_at: inv.created_at,
        };
      }),
    );
    setSearchingInvoices(false);
  }

  // Filter returns
  const filtered = returns.filter((r) => {
    if (branchFilter && r.store_id !== branchFilter) return false;
    if (refundModeFilter !== "ALL" && r.refund_mode !== refundModeFilter)
      return false;
    if (search) {
      const q = search.trim().toLowerCase();
      const match =
        r.credit_note_no.toLowerCase().includes(q) ||
        r.invoice_no.toLowerCase().includes(q) ||
        (r.customer_name || "").toLowerCase().includes(q) ||
        (r.customer_phone || "").toLowerCase().includes(q) ||
        r.return_reason.toLowerCase().includes(q) ||
        r.items.some((i) => i.product_name.toLowerCase().includes(q));
      if (!match) return false;
    }
    return true;
  });
  const { pageItems: pagedReturns, pagination } = useRecordsPagination(filtered);

  // KPI aggregates
  const totalReturnsCount = filtered.length;
  const totalRefundAmount = filtered.reduce(
    (sum, r) => sum + r.total_refund,
    0,
  );
  const totalUnitsReturned = filtered.reduce(
    (sum, r) => sum + r.items.reduce((s, i) => s + i.quantity_returned, 0),
    0,
  );
  const distinctCustomers = new Set(
    filtered.map((r) => r.customer_name || r.customer_phone || "Walk-in"),
  ).size;

  function printCreditNote(r: ReturnRecord) {
    const s = storeSettingsMap[r.store_id];
    downloadCreditNotePDF({
      credit_note_no: r.credit_note_no,
      created_at: r.created_at,
      invoice_no: r.invoice_no,
      customer_name: r.customer_name,
      customer_phone: r.customer_phone,
      refund_mode: r.refund_mode,
      return_reason: r.return_reason,
      total_refund: r.total_refund,
      store_name:
        s?.store_name || r.store_name || "Sree Rama Medical & Fancy Stores",
      branch_name: r.store_name,
      store_address: s?.address || "",
      store_phone: s?.phone_number || "",
      gstin: s?.gstin || "",
      drug_licence_no: s?.drug_licence_no || "",
      items: r.items,
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-400">
              <RotateCcw size={22} />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                Sales Returns & Credit Notes
              </h1>
              <p className="text-xs text-slate-500">
                Process item-level patient medicine returns, restock inventory,
                and issue formal credit notes.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={fetchData}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 shadow-xs hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
          <button
            onClick={() => {
              setInvoiceSearchQuery("");
              setInvoiceSearchResults([]);
              setShowInvoiceSearchModal(true);
            }}
            className="flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-rose-700"
          >
            <Plus size={15} />
            New Sales Return
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-rose-100 bg-rose-50/70 p-5 dark:border-rose-900/40 dark:bg-rose-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-rose-100 dark:bg-rose-900/40">
              <IndianRupee
                size={18}
                className="text-rose-600 dark:text-rose-400"
              />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-rose-600 dark:text-rose-400">
                Total Refunded Value
              </p>
              <p className="text-2xl font-bold text-rose-950 dark:text-rose-100">
                {loading ? "—" : inr(totalRefundAmount)}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 dark:bg-slate-800">
              <Receipt
                size={18}
                className="text-slate-600 dark:text-slate-400"
              />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Credit Notes Issued
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                {loading ? "—" : totalReturnsCount}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-5 dark:border-amber-900/40 dark:bg-amber-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-amber-100 dark:bg-amber-900/40">
              <Pill size={18} className="text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-amber-600 dark:text-amber-400">
                Units Returned & Restocked
              </p>
              <p className="text-2xl font-bold text-amber-950 dark:text-amber-100">
                {loading ? "—" : totalUnitsReturned}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-5 dark:border-blue-900/40 dark:bg-blue-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-blue-100 dark:bg-blue-900/40">
              <CreditCard
                size={18}
                className="text-blue-600 dark:text-blue-400"
              />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-blue-600 dark:text-blue-400">
                Patients Served
              </p>
              <p className="text-2xl font-bold text-blue-950 dark:text-blue-100">
                {loading ? "—" : distinctCustomers}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        {/* Refund Mode Buttons */}
        <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
          <button
            onClick={() => setRefundModeFilter("ALL")}
            className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
              refundModeFilter === "ALL"
                ? "bg-white text-slate-800 shadow-xs dark:bg-slate-900 dark:text-slate-100"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            All Modes
          </button>
          <button
            onClick={() => setRefundModeFilter("Cash")}
            className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
              refundModeFilter === "Cash"
                ? "bg-emerald-600 text-white shadow-xs"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            Cash
          </button>
          <button
            onClick={() => setRefundModeFilter("UPI")}
            className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
              refundModeFilter === "UPI"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            UPI
          </button>
          <button
            onClick={() => setRefundModeFilter("Store Credit")}
            className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
              refundModeFilter === "Store Credit"
                ? "bg-purple-600 text-white shadow-xs"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            Store Credit
          </button>
        </div>

        {/* Search */}
        <div className="relative min-w-[200px] flex-1 sm:flex-initial">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            placeholder="Search CN #, invoice, customer, medicine…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1 pl-8 pr-3 text-xs focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        {/* Date Filter */}
        <div className="flex items-center gap-2">
          <Calendar size={13} className="text-slate-400" />
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          />
        </div>

        {/* Branch Filter */}
        {(isAdmin || (branches.length > 1 && allBranches)) && (
          <div className="flex items-center gap-2">
            <Building2 size={13} className="text-slate-400" />
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="">All branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Main Returns Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Credit Notes Log ({filtered.length})
            </p>
            <p className="text-xs text-slate-400">
              Chronological log of returned products and issued refunds.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex h-44 items-center justify-center text-sm text-slate-400">
            Loading sales returns and credit notes…
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center gap-2 text-sm text-slate-400">
            <RotateCcw size={36} className="opacity-30 text-rose-500" />
            <p>No sales returns recorded for this period.</p>
            <p className="text-xs text-slate-400">
              Click &quot;New Sales Return&quot; or click &quot;Return
              Items&quot; on any invoice in Invoice History.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-left font-medium uppercase tracking-wider text-slate-400 dark:border-slate-800">
                  <th className="px-4 py-3">Credit Note #</th>
                  <th className="px-4 py-3">Original Invoice</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-5 py-3">Returned Medicines</th>
                  <th className="px-4 py-3 text-right">Refund Amount</th>
                  <th className="px-3 py-3 text-center">Mode</th>
                  <th className="px-4 py-3">Return Reason</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {pagedReturns.map((r) => (
                  <tr
                    key={r.id}
                    className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3 font-mono font-bold text-rose-600 dark:text-rose-400">
                      {r.credit_note_no}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-400">
                      {r.invoice_no}
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {new Date(r.created_at).toLocaleString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-800 dark:text-slate-200">
                        {r.customer_name || "Walk-in"}
                      </p>
                      {r.customer_phone && (
                        <p className="text-[10px] text-slate-400">
                          {r.customer_phone}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap gap-1">
                        {r.items.map((i, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          >
                            <Pill size={10} className="text-rose-500" />
                            {i.product_name}
                            <span className="font-bold text-rose-600 dark:text-rose-400">
                              ×{i.quantity_returned}
                            </span>
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {inr(r.total_refund)}
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          r.refund_mode === "Cash"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                            : r.refund_mode === "UPI"
                              ? "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                              : "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300"
                        }`}
                      >
                        {r.refund_mode}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      <span
                        className="max-w-[140px] truncate block"
                        title={r.return_reason}
                      >
                        {r.return_reason}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => setSelectedForView(r)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800"
                          title="View Details"
                        >
                          <Eye size={14} />
                        </button>
                        <button
                          onClick={() => printCreditNote(r)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:text-rose-400 dark:hover:bg-slate-800"
                          title="Download Credit Note PDF"
                        >
                          <Download size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {filtered.length > 0 && pagination}
      </div>

      {/* View Credit Note Details Modal */}
      {selectedForView && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
              <div>
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  Credit Note Details
                </p>
                <h3 className="text-xl font-bold">
                  {selectedForView.credit_note_no}
                </h3>
              </div>
              <button
                onClick={() => setSelectedForView(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              <div className="flex justify-between border-b border-slate-50 pb-2 dark:border-slate-800">
                <span className="text-slate-400">Original Invoice</span>
                <span className="font-mono font-semibold">
                  {selectedForView.invoice_no}
                </span>
              </div>
              <div className="flex justify-between border-b border-slate-50 pb-2 dark:border-slate-800">
                <span className="text-slate-400">Customer</span>
                <span className="font-semibold">
                  {selectedForView.customer_name || "Walk-in"}
                </span>
              </div>
              <div className="flex justify-between border-b border-slate-50 pb-2 dark:border-slate-800">
                <span className="text-slate-400">Refund Method</span>
                <span className="font-bold text-rose-600">
                  {selectedForView.refund_mode}
                </span>
              </div>
              <div className="flex justify-between border-b border-slate-50 pb-2 dark:border-slate-800">
                <span className="text-slate-400">Return Reason</span>
                <span>{selectedForView.return_reason}</span>
              </div>
              <div className="flex justify-between border-b border-slate-50 pb-2 dark:border-slate-800">
                <span className="text-slate-400">Branch</span>
                <span>{selectedForView.store_name}</span>
              </div>

              <div className="pt-2">
                <p className="font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Returned Items ({selectedForView.items.length})
                </p>
                <div className="rounded-xl border border-slate-100 divide-y divide-slate-100 dark:border-slate-800 dark:divide-slate-800">
                  {selectedForView.items.map((i, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-2.5"
                    >
                      <div>
                        <p className="font-medium text-slate-800 dark:text-slate-200">
                          {i.product_name}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {inr(i.unit_price)} × {i.quantity_returned} units
                        </p>
                      </div>
                      <p className="font-bold text-slate-900 dark:text-slate-100">
                        {inr(i.refund_amount)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-rose-50 p-3 text-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                <span className="font-semibold">Total Refund Issued</span>
                <span className="text-lg font-bold">
                  {inr(selectedForView.total_refund)}
                </span>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => printCreditNote(selectedForView)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
              >
                <Download size={14} /> Download PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Search Modal to Initiate Return */}
      {showInvoiceSearchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
              <div>
                <h3 className="text-lg font-bold">Select Invoice for Return</h3>
                <p className="text-xs text-slate-500">
                  Search by Invoice Number, Customer Name, or Phone
                </p>
              </div>
              <button
                onClick={() => setShowInvoiceSearchModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-4">
              <div className="relative">
                <Search
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="search"
                  autoFocus
                  placeholder="Type invoice no (e.g. 1001) or customer…"
                  value={invoiceSearchQuery}
                  onChange={(e) => {
                    setInvoiceSearchQuery(e.target.value);
                    void searchInvoicesForReturn(e.target.value);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="mt-4 max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {searchingInvoices ? (
                  <p className="p-4 text-center text-xs text-slate-400">
                    Searching invoices…
                  </p>
                ) : invoiceSearchResults.length === 0 ? (
                  <p className="p-4 text-center text-xs text-slate-400">
                    {invoiceSearchQuery
                      ? "No active invoices found."
                      : "Enter invoice number or customer name to search."}
                  </p>
                ) : (
                  invoiceSearchResults.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between p-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer rounded-xl"
                      onClick={() => {
                        setShowInvoiceSearchModal(false);
                        setReturnTargetInvoice(inv);
                      }}
                    >
                      <div>
                        <p className="font-mono font-bold text-blue-600 dark:text-blue-400">
                          {inv.invoice_no}
                        </p>
                        <p className="text-xs text-slate-700 dark:text-slate-300">
                          {inv.customer_name || "Walk-in"} ·{" "}
                          {new Date(inv.created_at).toLocaleDateString("en-IN")}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-slate-900 dark:text-slate-100">
                          {inr(inv.total)}
                        </p>
                        <span className="text-[10px] text-rose-600 font-semibold hover:underline">
                          Select for Return →
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Active Return Modal */}
      {returnTargetInvoice && (
        <SalesReturnModal
          invoice={returnTargetInvoice}
          onClose={() => setReturnTargetInvoice(null)}
          onSuccess={() => {
            void fetchData();
          }}
        />
      )}
    </div>
  );
}
