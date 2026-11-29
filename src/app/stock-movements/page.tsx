"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/app-provider";
import { AdminOnly } from "@/app/admin/admin-access";
import { SearchableSelect } from "@/components/searchable-select";
import { useRecordsPagination } from "@/components/records-pagination";
import { RecordsFilterBar } from "@/components/records-filter-bar";
import { X } from "lucide-react";

type Product = {
  id: string;
  name: string;
  stock: number;
  store_id?: string;
  store_name?: string;
};
type Movement = {
  id: string;
  product_name: string;
  quantity_change: number;
  stock_before: number;
  stock_after: number;
  reason: string;
  created_at: string;
  actor_user_id: string | null;
  store_name: string;
};

export default function StockMovementsPage() {
  const { client, profile, branches, allBranches, notify, updateNotification } = useApp();
  const [products, setProducts] = useState<Product[]>([]);
  const [rows, setRows] = useState<Movement[]>([]);
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [adjustmentOpen, setAdjustmentOpen] = useState(false);

  const load = useCallback(async () => {
    if (!client || !profile) return;
    const allOwnerBranches = profile.role === "owner" && allBranches;
    const storeIds = allOwnerBranches
      ? branches.map((branch) => branch.id)
      : [profile.active_store_id || profile.store_id];
    const productQuery = client
      .from("products")
      .select("id,name,stock,store_id")
      .eq("active", true)
      .order("name");
    const movementQuery = client
      .from("stock_movements")
      .select(
        "id,product_name,quantity_change,stock_before,stock_after,reason,created_at,actor_user_id,store_id",
      )
      .order("created_at", { ascending: false })
      .limit(150);
    if (profile.role === "admin") {
      // Admin movement history is already cross-branch.
    } else if (allOwnerBranches) {
      productQuery.in("store_id", storeIds);
      movementQuery.in("store_id", storeIds);
    } else {
      productQuery.eq("store_id", storeIds[0]);
      movementQuery.eq("store_id", storeIds[0]);
    }
    const [
      { data: productData, error: productError },
      { data: movementData, error: movementError },
    ] = await Promise.all([productQuery, movementQuery]);
    if (productError || movementError) {
      setError(
        (productError || movementError)?.message ||
          "Unable to load stock history.",
      );
      return;
    }
    const branchNames = new Map(
      branches.map((branch) => [branch.id, branch.name]),
    );
    setProducts(
      (productData || []).map((product) => ({
        ...product,
        store_name: branchNames.get(product.store_id) || "Unknown branch",
      })) as Product[],
    );
    setRows(
      (movementData || []).map((movement) => ({
        ...movement,
        store_name: branchNames.get(movement.store_id) || "Unknown branch",
      })) as Movement[],
    );
  }, [client, profile, branches, allBranches]);

  useEffect(() => {
    void Promise.resolve().then(() => void load());
  }, [load]);

  async function adjust(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    const delta = Number(quantity);
    if (!client || !productId) {
      setError("Select a product.");
      return;
    }
    if (!Number.isInteger(delta) || delta === 0) {
      setError("Enter a non-zero whole number quantity change.");
      return;
    }
    const notificationId = notify({ type: "loading", title: "Saving stock adjustment", message: "Recording the quantity change…" });
    try {
      const { error: rpcError } = await client.rpc("admin_adjust_stock", {
        target_product_id: productId,
        quantity_change_input: delta,
        reason_input: reason,
      });
      if (rpcError) throw rpcError;
      updateNotification(notificationId, { type: "success", title: "Stock adjusted", message: "The stock movement was recorded." });
      setQuantity("");
      setReason("");
      setAdjustmentOpen(false);
      await load();
    } catch (err) {
      const detail = err instanceof Error ? err.message : "Could not save the stock adjustment.";
      setError(detail);
      updateNotification(notificationId, { type: "error", title: "Stock adjustment failed", message: detail });
    }
  }

  const filteredRows = rows.filter((row) => {
    const date = row.created_at.slice(0, 10);
    return (
      `${row.product_name} ${row.reason} ${row.store_name}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (!typeFilter ||
        (typeFilter === "in"
          ? row.quantity_change > 0
          : row.quantity_change < 0)) &&
      (!fromDate || date >= fromDate) &&
      (!toDate || date <= toDate)
    );
  });
  const { pageItems: pagedRows, pagination } =
    useRecordsPagination(filteredRows);
  if (!profile || (profile.role !== "owner" && profile.role !== "admin"))
    return (
      <p className="rounded-2xl border bg-white p-6 text-sm text-slate-500">
        Owner or admin access required to view stock movements.
      </p>
    );
  const content = (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">
            {profile.role === "admin" || allBranches
              ? "All branches"
              : "Store inventory"}
          </p>
          <h1 className="mt-1 text-2xl font-bold">Stock movements</h1>
          <p className="mt-1 text-sm text-slate-500">
            Sales, invoice cancellations, and manual adjustments are recorded
            here.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAdjustmentOpen((open) => !open)}
          className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
        >
          {adjustmentOpen ? "Close adjustment" : "Adjust stocks"}
        </button>
      </div>
      {adjustmentOpen && (
        <form
          onSubmit={adjust}
          className="grid gap-3 rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end"
        >
          <div className="md:col-span-4 flex items-center justify-between">
            <h2 className="font-semibold">Adjust stock</h2>
            <button
              type="button"
              aria-label="Close stock adjustment"
              onClick={() => setAdjustmentOpen(false)}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X size={17} />
            </button>
          </div>
          <label className="text-sm text-slate-500">
            Product
            <div className="mt-1">
              <SearchableSelect
                items={products}
                value={productId}
                onChange={setProductId}
                getValue={(product) => product.id}
                getLabel={(product) =>
                  allBranches
                    ? `${product.name} · ${product.store_name}`
                    : product.name
                }
                getDescription={(product) =>
                  `${product.stock} in stock${allBranches ? ` · ${product.store_name}` : ""}`
                }
                placeholder="Search product..."
                required
                aria-label="Select product"
              />
            </div>
          </label>
          <label className="text-sm text-slate-500">
            Change (+/-)
            <input
              required
              type="number"
              step="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="e.g. 12 or -2"
              className="mt-1 w-full rounded-lg border p-2.5 dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <label className="text-sm text-slate-500">
            Reason
            <input
              required
              minLength={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Delivery received, damaged stock…"
              className="mt-1 w-full rounded-lg border p-2.5 dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <button
            disabled={!products.length}
            className="rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white disabled:opacity-50"
          >
            Adjust
          </button>
          {(message || error) && (
            <p
              className={`md:col-span-4 rounded-lg p-3 text-sm ${error ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}
            >
              {error || message}
            </p>
          )}
        </form>
      )}
      <RecordsFilterBar
        fields={[
          {
            key: "search",
            type: "search",
            placeholder: "Search product, reason, or branch...",
          },
          {
            key: "typeFilter",
            type: "select",
            label: "Movement direction",
            emptyOption: "All changes",
            options: [
              { value: "in", label: "Stock added" },
              { value: "out", label: "Stock reduced" },
            ],
          },
          {
            key: "fromDate",
            type: "date",
            label: "Movements from date",
            maxKey: "toDate",
          },
          {
            key: "toDate",
            type: "date",
            label: "Movements to date",
            minKey: "fromDate",
          },
        ]}
        values={{ search, typeFilter, fromDate, toDate }}
        onChange={(key, value) => {
          if (key === "search") setSearch(value);
          if (key === "typeFilter") setTypeFilter(value);
          if (key === "fromDate") setFromDate(value);
          if (key === "toDate") setToDate(value);
        }}
      />
      <div className="overflow-auto rounded-2xl border bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-950">
            <tr>
              <th className="p-4">When</th>
              {(profile.role === "admin" || allBranches) && (
                <th className="p-4">Branch</th>
              )}
              <th className="p-4">Product</th>
              <th className="p-4">Change</th>
              <th className="p-4">Balance</th>
              <th className="p-4">Reason</th>
            </tr>
          </thead>
          <tbody>
            {pagedRows.map((row) => (
              <tr key={row.id} className="border-t dark:border-slate-800">
                <td className="whitespace-nowrap p-4">
                  {new Date(row.created_at).toLocaleString("en-IN")}
                </td>
                {(profile.role === "admin" || allBranches) && (
                  <td className="p-4">{row.store_name}</td>
                )}
                <td className="p-4 font-medium">{row.product_name}</td>
                <td
                  className={`p-4 font-semibold ${row.quantity_change > 0 ? "text-emerald-600" : "text-red-600"}`}
                >
                  {row.quantity_change > 0 ? "+" : ""}
                  {row.quantity_change}
                </td>
                <td className="p-4">
                  {row.stock_before} → {row.stock_after}
                </td>
                <td className="p-4">{row.reason}</td>
              </tr>
            ))}
            {!filteredRows.length && (
              <tr>
                <td
                  className="p-6 text-slate-500"
                  colSpan={profile.role === "admin" || allBranches ? 6 : 5}
                >
                  No stock movements match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {filteredRows.length > 0 && pagination}
    </div>
  );
  return profile.role === "admin" ? <AdminOnly>{content}</AdminOnly> : content;
}
