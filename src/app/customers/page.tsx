"use client";

import { FormEvent, useState } from "react";
import { Search } from "lucide-react";
import { useApp } from "@/components/app-provider";
import { inr } from "@/components/shared";
import { useRecordsPagination } from "@/components/records-pagination";

type Invoice = {
  id: string;
  invoice_no: string;
  customer_name: string | null;
  customer_phone: string | null;
  total: number;
  status: string;
  payment_mode: string;
  created_at: string;
  store_name: string;
};
type Item = {
  id: string;
  product_name: string;
  quantity: number;
  line_total: number;
};

export default function CustomerHistoryPage() {
  const { client, profile, branches, allBranches } = useApp();
  const [term, setTerm] = useState("");
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [items, setItems] = useState<Record<string, Item[]>>({});
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { pageItems: pagedInvoices, pagination } = useRecordsPagination(invoices);

  async function search(event: FormEvent) {
    event.preventDefault();
    const value = term.trim();
    if (!client || !value) return;
    setLoading(true);
    setError("");
    setSearched(true);
    setItems({});
    const query = client
      .from("invoices")
      .select(
        "id,invoice_no,customer_name,customer_phone,total,status,payment_mode,created_at,store_id,stores(name)",
      )
      .order("created_at", { ascending: false });
    const scopedQuery =
      profile?.role === "owner"
        ? allBranches
          ? query.in(
              "store_id",
              branches.map((branch) => branch.id),
            )
          : query.eq("store_id", profile.active_store_id || profile.store_id)
        : query;
    const result = /^\+?[\d\s()-]+$/.test(value)
      ? await scopedQuery.eq("customer_phone", value.replace(/[\s()-]/g, ""))
      : await scopedQuery.ilike(
          "customer_name",
          `%${value.replace(/[,%]/g, "").trim()}%`,
        );
    if (result.error) {
      setError(result.error.message);
      setInvoices([]);
      setLoading(false);
      return;
    }
    const found = (result.data || []).map((invoice) => ({
      ...invoice,
      store_name:
        (Array.isArray(invoice.stores) ? invoice.stores[0] : invoice.stores)
          ?.name || "Unknown branch",
    })) as Invoice[];
    setInvoices(found);
    if (found.length) {
      const { data, error: itemError } = await client
        .from("invoice_items")
        .select("id,invoice_id,product_name,quantity,line_total")
        .in(
          "invoice_id",
          found.map((invoice) => invoice.id),
        );
      if (itemError) setError(itemError.message);
      else {
        const grouped: Record<string, Item[]> = {};
        for (const item of (data || []) as (Item & { invoice_id: string })[])
          (grouped[item.invoice_id] ||= []).push(item);
        setItems(grouped);
      }
    }
    setLoading(false);
  }

  if (!profile || (profile.role !== "owner" && profile.role !== "admin"))
    return (
      <p className="rounded-2xl border bg-white p-6 text-sm text-slate-500">
        Owner or admin access required to search customer history.
      </p>
    );
  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-slate-500">Find previous purchases</p>
        <h1 className="mt-1 text-2xl font-bold">Customer history</h1>
        <p className="mt-1 text-sm text-slate-500">
          {allBranches
            ? "Search purchases across all your branches."
            : "Search by customer name or phone number in the active branch."}
        </p>
      </div>
      <form
        onSubmit={search}
        className="flex w-full max-w-xl flex-col gap-2 rounded-2xl p-4 sm:flex-row dark:border-slate-800 dark:bg-slate-900"
      >
        <input
          required
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="Customer name or phone number"
          className="min-w-0 flex-1 rounded-lg border p-2.5 dark:border-slate-700 dark:bg-slate-800"
        />
        <button
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white disabled:opacity-60"
        >
          <Search size={17} />
          {loading ? "Searching…" : "Search"}
        </button>
      </form>
      {error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
      )}
      {searched && !loading && !error && !invoices.length && (
        <p className="rounded-2xl border bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          {allBranches
            ? "No matching invoices found across your branches."
            : "No matching invoices found for this branch."}
        </p>
      )}
      <div className="space-y-3">
        {pagedInvoices.map((invoice) => (
          <article
            key={invoice.id}
            className="rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">
                  {invoice.customer_name || "Customer"}{" "}
                  <span className="font-normal text-slate-500">
                    {invoice.customer_phone || ""}
                  </span>
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {invoice.invoice_no} · {invoice.store_name} ·{" "}
                  {new Date(invoice.created_at).toLocaleString("en-IN")} ·{" "}
                  {invoice.payment_mode}
                </p>
              </div>
              <div className="text-right">
                <p className="text-lg font-bold">
                  {inr(Number(invoice.total))}
                </p>
                <span
                  className={`text-xs font-semibold uppercase ${invoice.status === "cancelled" ? "text-red-600" : "text-emerald-600"}`}
                >
                  {invoice.status}
                </span>
              </div>
            </div>
            <ul className="mt-4 grid gap-2 border-t pt-3 text-sm text-slate-600 sm:grid-cols-2 dark:border-slate-800 dark:text-slate-300">
              {(items[invoice.id] || []).map((item) => (
                <li key={item.id} className="flex justify-between gap-3">
                  <span>
                    {item.product_name} × {item.quantity}
                  </span>
                  <span>{inr(Number(item.line_total))}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}
        {searched && !loading && invoices.length > 0 && pagination}
      </div>
    </div>
  );
}
