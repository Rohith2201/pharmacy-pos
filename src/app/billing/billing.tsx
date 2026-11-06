"use client";

import { useEffect, useMemo, useState } from "react";
import { FileText, PackageCheck, Search, ShoppingCart, X } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { CartLine, Product, inr } from "@/components/shared";

export function Billing({
  products,
  onSaved,
}: {
  products: Product[];
  onSaved: () => void;
}) {
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discount, setDiscount] = useState("0");
  const [mode, setMode] = useState<"Cash" | "UPI" | "Card">("UPI");
  const [customer, setCustomer] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const matches = products
    .filter(
      (p) =>
        p.active &&
        (p.name.toLowerCase().includes(query.toLowerCase()) ||
          p.barcode.includes(query)),
    )
    .slice(0, 8);
  const add = (p: Product) => {
    if (p.stock < 1) return setMessage(`${p.name} is out of stock.`);
    setCart((c) =>
      c.some((x) => x.id === p.id)
        ? c.map((x) =>
            x.id === p.id
              ? { ...x, quantity: Math.min(x.stock, x.quantity + 1) }
              : x,
          )
        : [...c, { ...p, quantity: 1 }],
    );
    setQuery("");
  };
  const subtotal = cart.reduce((s, p) => s + p.price * p.quantity, 0);
  const discountValue = Math.min(100, Math.max(0, Number(discount) || 0));
  const total = Math.round(subtotal * (1 - discountValue / 100));
  async function save() {
    if (!cart.length) return setMessage("Add at least one product.");
    if (!client) return setMessage("Connect Supabase to save invoices.");
    setSaving(true);
    setMessage("");
    try {
      const { error } = await client.rpc("create_invoice", {
        line_items: cart.map((p) => ({ product_id: p.id, quantity: p.quantity })),
        customer_name_input: customer,
        customer_phone_input: phone,
        payment_mode_input: mode,
        discount_percent_input: discountValue,
      });
      if (error) setMessage(error.message);
      else {
        setMessage("Invoice saved successfully.");
        setCart([]);
        setCustomer("");
        setPhone("");
        setDiscount("0");
        onSaved();
      }
    } finally {
      setSaving(false);
    }
  }
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === "Enter") void save();
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [cart, client, discountValue, mode, customer, onSaved, phone]);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">Fast checkout</p>
          <h1 className="text-2xl font-bold">Billing counter</h1>
        </div>
        <div className="flex gap-2 text-xs">
          <span className="rounded-full bg-blue-50 px-3 py-1.5 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
            {products.length} products
          </span>
          <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
            {cart.length} in cart
          </span>
        </div>
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <div className="space-y-4">
          <div className="relative">
            <Search
              className="absolute left-4 top-3.5 text-slate-400"
              size={20}
            />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) =>
                e.key === "Enter" && matches[0] && add(matches[0])
              }
              placeholder="Scan barcode or search products..."
              className="h-12 w-full rounded-xl border border-blue-300 bg-white pl-12 pr-4 outline-none ring-4 ring-blue-50 dark:border-blue-700 dark:bg-slate-900 dark:ring-blue-950/30"
            />
            {query && (
              <div className="absolute top-14 z-10 w-full rounded-xl border bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
                {matches.length ? matches.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => add(p)}
                    className="flex w-full justify-between border-b p-3 text-left text-sm last:border-0 hover:bg-slate-50 dark:border-slate-800"
                  >
                    <span>
                      <b>{p.name}</b>
                      <small className="ml-2 text-slate-500">
                        {p.company || p.barcode}
                      </small>
                    </span>
                    <b>{inr(p.price)}</b>
                  </button>
                )) : <p className="p-4 text-sm text-slate-500">No matching products found.</p>}
              </div>
            )}
          </div>
          <div className="overflow-hidden rounded-2xl border bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b px-4 py-3 dark:border-slate-800">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <ShoppingCart size={17} /> Current cart
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs text-red-600"
                >
                  Clear all
                </button>
              )}
            </div>
            {cart.length ? (
              cart.map((p) => (
                <div
                  key={p.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-2 border-b p-4 last:border-0 dark:border-slate-800"
                >
                  <div className="min-w-0 flex-1">
                    <b className="block truncate text-sm">{p.name}</b>
                    <span className="text-xs text-slate-500">
                      {inr(p.price)} · {p.stock} in stock · {p.gst_rate}% GST
                    </span>
                  </div>
                  <div className="flex items-center rounded-lg border dark:border-slate-700">
                    <button
                      type="button"
                      aria-label={`Decrease ${p.name} quantity`}
                      onClick={() =>
                        setCart((c) =>
                          c.map((x) =>
                            x.id === p.id
                              ? { ...x, quantity: Math.max(1, x.quantity - 1) }
                              : x,
                          ),
                        )
                      }
                      className="px-2 py-1 text-lg leading-none text-slate-500 hover:text-blue-600"
                    >
                      -
                    </button>
                    <span className="min-w-8 text-center text-sm font-semibold">
                      {p.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase ${p.name} quantity`}
                      disabled={p.quantity >= p.stock}
                      onClick={() =>
                        setCart((c) =>
                          c.map((x) =>
                            x.id === p.id
                              ? {
                                  ...x,
                                  quantity: Math.min(x.stock, x.quantity + 1),
                                }
                              : x,
                          ),
                        )
                      }
                      className="px-2 py-1 text-lg leading-none text-slate-500 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                  <b className="w-20 text-right text-sm tabular-nums">
                    {inr(p.price * p.quantity)}
                  </b>
                  <button
                    type="button"
                    aria-label={`Remove ${p.name}`}
                    onClick={() =>
                      setCart((c) => c.filter((x) => x.id !== p.id))
                    }
                  >
                    <X size={16} className="text-slate-400" />
                  </button>
                </div>
              ))
            ) : (
              <p className="p-12 text-center text-sm text-slate-500">
                <PackageCheck
                  className="mx-auto mb-2 text-slate-300"
                  size={28}
                />
                Scan a barcode or search for a product.
              </p>
            )}
          </div>
        </div>
        <div className="h-fit rounded-2xl border bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-semibold">Invoice summary</h2>
          <div className="mt-5 space-y-3">
            <input
              value={customer}
              onChange={(e) => setCustomer(e.target.value)}
              placeholder="Customer name (optional)"
              className="w-full rounded-lg border px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Customer phone (optional)"
              className="w-full rounded-lg border px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <div className="flex items-center justify-between text-sm">
              <span>Discount %</span>
              <input
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                type="number"
                min="0"
                max="100"
                className="w-20 rounded-lg border px-2 py-2 text-right dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-between text-sm text-slate-500">
              <span>Subtotal (GST included)</span>
              <span>{inr(subtotal)}</span>
            </div>
            <div className="flex justify-between border-t pt-4 text-lg font-bold dark:border-slate-700">
              <span>Total</span>
              <span>{inr(total)}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(["Cash", "UPI", "Card"] as const).map((item) => (
                <button
                  type="button"
                  key={item}
                  onClick={() => setMode(item)}
                  className={`rounded-lg border p-2 text-xs ${mode === item ? "border-blue-500 bg-blue-50 text-blue-700" : "dark:border-slate-700"}`}
                >
                  {item}
                </button>
              ))}
            </div>
            {message && (
              <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800">
                {message}
              </p>
            )}
            <button
              disabled={saving || !cart.length}
              onClick={() => void save()}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileText size={18} /> {saving ? "Saving invoice..." : "Generate invoice"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
