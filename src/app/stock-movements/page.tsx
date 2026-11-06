"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import { useApp } from "@/components/app-provider";
import { AdminOnly } from "@/app/admin/admin-access";

type Product = { id: string; name: string; stock: number };
type Movement = { id: string; product_name: string; quantity_change: number; stock_before: number; stock_after: number; reason: string; created_at: string; actor_user_id: string | null };

export default function StockMovementsPage() {
  const { client, profile } = useApp();
  const [products, setProducts] = useState<Product[]>([]);
  const [rows, setRows] = useState<Movement[]>([]);
  const [productId, setProductId] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!client || !profile) return;
    const [{ data: productData, error: productError }, { data: movementData, error: movementError }] = await Promise.all([
      client.from("products").select("id,name,stock").eq("store_id", profile.active_store_id || profile.store_id).eq("active", true).order("name"),
      client.from("stock_movements").select("id,product_name,quantity_change,stock_before,stock_after,reason,created_at,actor_user_id").eq("store_id", profile.active_store_id || profile.store_id).order("created_at", { ascending: false }).limit(150),
    ]);
    if (productError || movementError) { setError((productError || movementError)?.message || "Unable to load stock history."); return; }
    setProducts((productData || []) as Product[]);
    setRows((movementData || []) as Movement[]);
  }, [client, profile]);

  useEffect(() => { void load(); }, [load]);

  async function adjust(event: FormEvent) {
    event.preventDefault(); setError(""); setMessage("");
    const delta = Number(quantity);
    if (!client || !productId) { setError("Select a product."); return; }
    if (!Number.isInteger(delta) || delta === 0) { setError("Enter a non-zero whole number quantity change."); return; }
    const { error: rpcError } = await client.rpc("admin_adjust_stock", { target_product_id: productId, quantity_change_input: delta, reason_input: reason });
    if (rpcError) { setError(rpcError.message); return; }
    setMessage("Stock adjusted and recorded."); setQuantity(""); setReason(""); await load();
  }

  if (!profile || (profile.role !== "owner" && profile.role !== "admin")) return <p className="rounded-2xl border bg-white p-6 text-sm text-slate-500">Owner or admin access required to view stock movements.</p>;
  const content = <div className="space-y-5">
    <div><p className="text-sm text-slate-500">{profile.role === "admin" ? "Active branch" : "Store inventory"}</p><h1 className="mt-1 text-2xl font-bold">Stock movements</h1><p className="mt-1 text-sm text-slate-500">Sales, invoice cancellations, and manual adjustments are recorded here.</p></div>
    <form onSubmit={adjust} className="grid gap-3 rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-[2fr_1fr_2fr_auto] md:items-end">
      <label className="relative text-sm text-slate-500">Product
        <span className="relative mt-1 block">
          <input
            value={productSearch}
            onChange={event => {
              setProductSearch(event.target.value);
              setProductId("");
            }}
            placeholder="Search product..."
            className="w-full rounded-lg border bg-white p-2.5 pr-9 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          {productSearch && (
            <button
              type="button"
              aria-label="Clear product search"
              onMouseDown={event => event.preventDefault()}
              onClick={() => {
                setProductSearch("");
                setProductId("");
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700"
            >
              <X size={15} />
            </button>
          )}
        </span>
        <select
          required
          value={productId}
          onChange={event => {
            const product = products.find(item => item.id === event.target.value);
            setProductId(event.target.value);
            setProductSearch(product?.name || "");
          }}
          className="mt-1 w-full rounded-lg border bg-white p-2.5 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          aria-label="Select product"
        >
          <option value="">Select a product</option>
          {products
            .filter(product => product.name.toLowerCase().includes(productSearch.trim().toLowerCase()))
            .map(product => <option key={product.id} value={product.id}>{product.name} · {product.stock} in stock</option>)}
        </select>
      </label>
      <label className="text-sm text-slate-500">Change (+/-)<input required type="number" step="1" value={quantity} onChange={e => setQuantity(e.target.value)} placeholder="e.g. 12 or -2" className="mt-1 w-full rounded-lg border p-2.5 dark:border-slate-700 dark:bg-slate-800" /></label>
      <label className="text-sm text-slate-500">Reason<input required minLength={3} value={reason} onChange={e => setReason(e.target.value)} placeholder="Delivery received, damaged stock…" className="mt-1 w-full rounded-lg border p-2.5 dark:border-slate-700 dark:bg-slate-800" /></label>
      <button disabled={!products.length} className="rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white disabled:opacity-50">Adjust</button>
      {(message || error) && <p className={`md:col-span-4 rounded-lg p-3 text-sm ${error ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>{error || message}</p>}
    </form>
    <div className="overflow-auto rounded-2xl border bg-white dark:border-slate-800 dark:bg-slate-900"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-950"><tr><th className="p-4">When</th><th className="p-4">Product</th><th className="p-4">Change</th><th className="p-4">Balance</th><th className="p-4">Reason</th></tr></thead><tbody>{rows.map(row => <tr key={row.id} className="border-t dark:border-slate-800"><td className="whitespace-nowrap p-4">{new Date(row.created_at).toLocaleString("en-IN")}</td><td className="p-4 font-medium">{row.product_name}</td><td className={`p-4 font-semibold ${row.quantity_change > 0 ? "text-emerald-600" : "text-red-600"}`}>{row.quantity_change > 0 ? "+" : ""}{row.quantity_change}</td><td className="p-4">{row.stock_before} → {row.stock_after}</td><td className="p-4">{row.reason}</td></tr>)}{!rows.length && <tr><td className="p-6 text-slate-500" colSpan={5}>No stock movements recorded yet.</td></tr>}</tbody></table></div>
  </div>;
  return profile.role === "admin" ? <AdminOnly>{content}</AdminOnly> : content;
}
