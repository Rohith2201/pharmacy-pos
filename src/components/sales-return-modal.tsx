"use client";

import { useEffect, useMemo, useState } from "react";
import {
  RotateCcw,
  X,
  Pill,
  CheckSquare,
  Square,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { inr } from "@/components/shared";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { downloadCreditNotePDF } from "@/lib/credit-note-pdf";
import { useApp } from "@/components/app-provider";

type ReturnableItem = {
  invoice_item_id: string;
  product_id: string | null;
  product_name: string;
  hsn_code: string;
  gst_rate: number;
  price: number;
  batch?: string | null;
  original_quantity: number;
  already_returned_quantity: number;
  returnable_quantity: number;
  line_total: number;
  // user selection
  selected: boolean;
  qtyToReturn: number;
};

const REASON_PRESETS = [
  "Prescription changed by doctor",
  "Patient recovered / excess bought",
  "Patient allergic / adverse reaction",
  "Wrong medicine purchased",
  "Product defect / damaged packaging",
];

export function SalesReturnModal({
  invoice,
  onClose,
  onSuccess,
}: {
  invoice: {
    id: string;
    invoice_no: string;
    customer_name?: string | null;
    customer_phone?: string | null;
    total: number;
    store_id?: string;
    store_name?: string;
    created_at: string;
  };
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const { notify, updateNotification } = useApp();
  const client = useMemo(() => createSupabaseBrowserClient(), []);

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<ReturnableItem[]>([]);
  const [refundMode, setRefundMode] = useState<"Cash" | "UPI" | "Store Credit">("Cash");
  const [customerPhone, setCustomerPhone] = useState(invoice.customer_phone || "");
  const [returnReason, setReturnReason] = useState("Prescription changed by doctor");
  const [customReason, setCustomReason] = useState("");
  const [restock, setRestock] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Load returnable items
  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!client) return;
      setLoading(true);
      setError("");

      // Call helper RPC or query directly
      const { data, error: rpcErr } = await client.rpc(
        "get_invoice_returnable_items",
        { invoice_id_input: invoice.id },
      );

      if (cancelled) return;

      if (!rpcErr && Array.isArray(data) && data.length > 0) {
        setItems(
          (data as Array<Record<string, unknown>>).map((row) => ({
            invoice_item_id: String(row.invoice_item_id),
            product_id: (row.product_id as string) || null,
            product_name: String(row.product_name),
            hsn_code: String(row.hsn_code || ""),
            gst_rate: Number(row.gst_rate) || 0,
            price: Number(row.price) || 0,
            batch: (row.batch as string) || "—",
            original_quantity: Number(row.original_quantity),
            already_returned_quantity: Number(row.already_returned_quantity),
            returnable_quantity: Number(row.returnable_quantity),
            line_total: Number(row.line_total),
            selected: Number(row.returnable_quantity) > 0,
            qtyToReturn: Number(row.returnable_quantity),
          })),
        );
      } else {
        // Fallback: Query invoice_items directly
        const { data: invItems, error: itemsErr } = await client
          .from("invoice_items")
          .select("id, product_id, product_name, hsn_code, gst_rate, price, quantity, line_total, batch, expiry_date")
          .eq("invoice_id", invoice.id);

        if (itemsErr) {
          setError(itemsErr.message);
        } else {
          setItems(
            ((invItems || []) as Array<Record<string, unknown>>).map((row) => ({
              invoice_item_id: String(row.id),
              product_id: (row.product_id as string) || null,
              product_name: String(row.product_name),
              hsn_code: String(row.hsn_code || ""),
              gst_rate: Number(row.gst_rate) || 0,
              price: Number(row.price) || 0,
              batch: String(row.batch || "—"),
              original_quantity: Number(row.quantity),
              already_returned_quantity: 0,
              returnable_quantity: Number(row.quantity),
              line_total: Number(row.line_total),
              selected: true,
              qtyToReturn: Number(row.quantity),
            })),
          );
        }
      }
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [client, invoice.id]);

  function toggleItem(id: string) {
    setItems((prev) =>
      prev.map((i) =>
        i.invoice_item_id === id ? { ...i, selected: !i.selected } : i,
      ),
    );
  }

  function updateQty(id: string, qty: number) {
    setItems((prev) =>
      prev.map((i) => {
        if (i.invoice_item_id !== id) return i;
        const clamped = Math.max(1, Math.min(qty, i.returnable_quantity));
        return { ...i, qtyToReturn: clamped };
      }),
    );
  }

  const selectedItems = items.filter((i) => i.selected && i.returnable_quantity > 0);
  const totalRefund = selectedItems.reduce(
    (sum, i) => sum + i.qtyToReturn * i.price,
    0,
  );
  const totalUnits = selectedItems.reduce((sum, i) => sum + i.qtyToReturn, 0);

  const finalReason =
    returnReason === "Other" ? customReason.trim() : returnReason;

  async function handleSubmit() {
    if (!client) return;
    if (selectedItems.length === 0) {
      setError("Please select at least one item to return.");
      return;
    }
    if (!finalReason || finalReason.length < 3) {
      setError("Please enter a valid return reason.");
      return;
    }

    setSubmitting(true);
    setError("");
    const notificationId = notify({ type: "loading", title: "Processing return", message: "Saving the credit note and updating stock…" });

    const payload = selectedItems.map((item) => ({
      invoice_item_id: item.invoice_item_id,
      quantity: item.qtyToReturn,
      restock: restock,
    }));

    const { data: returnResult, error: submitErr } = await client.rpc(
      "process_sales_return_with_phone",
      {
        invoice_id_input: invoice.id,
        returned_items: payload,
        refund_mode_input: refundMode,
        return_reason_input: finalReason,
        customer_phone_input: customerPhone,
      },
    );

    if (submitErr) {
      setError(submitErr.message);
      updateNotification(notificationId, { type: "error", title: "Return not processed", message: submitErr.message });
      setSubmitting(false);
      return;
    }

    // Fetch store details for PDF
    let storeDetails: {
      store_name?: string | null;
      address?: string | null;
      phone_number?: string | null;
      drug_licence_no?: string | null;
      gstin?: string | null;
    } | null = null;
    if (invoice.store_id) {
      const { data: sData } = await client
        .from("store_settings")
        .select("store_name, address, phone_number, drug_licence_no, gstin")
        .eq("store_id", invoice.store_id)
        .maybeSingle();
      storeDetails = sData;
    }

    // Trigger PDF download
    downloadCreditNotePDF({
      credit_note_no: returnResult?.credit_note_no || "CN-RETURN",
      created_at: returnResult?.created_at || new Date().toISOString(),
      invoice_no: invoice.invoice_no,
      invoice_date: invoice.created_at,
      customer_name: invoice.customer_name || "Walk-in",
      customer_phone: customerPhone,
      refund_mode: refundMode,
      return_reason: finalReason,
      total_refund: totalRefund,
      store_name: storeDetails?.store_name || invoice.store_name || "SREE RAMA MEDICAL & FANCY STORES",
      branch_name: invoice.store_name,
      store_address: storeDetails?.address || "",
      store_phone: storeDetails?.phone_number || "",
      gstin: storeDetails?.gstin || "",
      drug_licence_no: storeDetails?.drug_licence_no || "",
      items: selectedItems.map((i) => ({
        product_name: i.product_name,
        hsn_code: i.hsn_code,
        batch: i.batch || "—",
        unit_price: i.price,
        quantity_returned: i.qtyToReturn,
        refund_amount: i.qtyToReturn * i.price,
        restock_item: restock,
      })),
    });

    setSubmitting(false);
    updateNotification(notificationId, { type: "success", title: "Return processed", message: `Credit note ${returnResult?.credit_note_no || "created"}.` });
    onSuccess?.();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-400">
              <RotateCcw size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold">
                Item-Level Sales Return & Credit Note
              </h2>
              <p className="text-xs text-slate-500">
                Invoice #{invoice.invoice_no} · {invoice.customer_name || "Walk-in"} ·{" "}
                {new Date(invoice.created_at).toLocaleDateString("en-IN")}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X size={18} />
          </button>
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Content */}
        {loading ? (
          <div className="flex h-48 items-center justify-center gap-2 text-sm text-slate-400">
            <Loader2 size={18} className="animate-spin" />
            Loading returnable invoice items…
          </div>
        ) : items.length === 0 ? (
          <div className="flex h-40 flex-col items-center justify-center gap-2 text-sm text-slate-400">
            <Pill size={32} className="opacity-30" />
            <p>No items found or all items have already been returned.</p>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {/* Items Table */}
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Select Items & Quantities to Return
              </p>
              <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500 dark:bg-slate-800">
                    <tr className="border-b border-slate-100 text-left dark:border-slate-700">
                      <th className="w-8 px-3 py-2.5 text-center">#</th>
                      <th className="px-3 py-2.5">Medicine / Item</th>
                      <th className="px-3 py-2.5">Batch</th>
                      <th className="px-3 py-2.5 text-center">Bought</th>
                      <th className="px-3 py-2.5 text-center">Return Qty</th>
                      <th className="px-3 py-2.5 text-right">Unit Rate</th>
                      <th className="px-3 py-2.5 text-right">Refund Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {items.map((item) => {
                      const disabled = item.returnable_quantity <= 0;
                      return (
                        <tr
                          key={item.invoice_item_id}
                          className={`transition ${disabled ? "opacity-40" : "hover:bg-slate-50/70 dark:hover:bg-slate-800/40"}`}
                        >
                          <td className="px-3 py-2.5 text-center">
                            <button
                              type="button"
                              disabled={disabled}
                              onClick={() => toggleItem(item.invoice_item_id)}
                              className="text-slate-400 hover:text-rose-600 disabled:opacity-30"
                            >
                              {item.selected && !disabled ? (
                                <CheckSquare size={16} className="text-rose-600" />
                              ) : (
                                <Square size={16} />
                              )}
                            </button>
                          </td>
                          <td className="px-3 py-2.5 font-medium text-slate-800 dark:text-slate-200">
                            {item.product_name}
                            {item.already_returned_quantity > 0 && (
                              <span className="ml-1 text-[10px] text-amber-600">
                                ({item.already_returned_quantity} already returned)
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-slate-500">
                            {item.batch || "—"}
                          </td>
                          <td className="px-3 py-2.5 text-center text-slate-500">
                            {item.original_quantity}
                          </td>
                          {/* Qty Stepper */}
                          <td className="px-3 py-2.5 text-center">
                            {disabled ? (
                              <span className="text-[10px] text-slate-400">Returned</span>
                            ) : (
                              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateQty(item.invoice_item_id, item.qtyToReturn - 1)
                                  }
                                  className="px-2 py-0.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                                >
                                  −
                                </button>
                                <input
                                  type="number"
                                  min="1"
                                  max={item.returnable_quantity}
                                  value={item.qtyToReturn}
                                  onChange={(e) =>
                                    updateQty(
                                      item.invoice_item_id,
                                      Number(e.target.value) || 1,
                                    )
                                  }
                                  className="w-10 bg-transparent text-center font-bold text-slate-800 focus:outline-none dark:text-slate-100"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateQty(item.invoice_item_id, item.qtyToReturn + 1)
                                  }
                                  className="px-2 py-0.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                                >
                                  +
                                </button>
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-600 dark:text-slate-400">
                            {inr(item.price)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-bold tabular-nums text-rose-600 dark:text-rose-400">
                            {item.selected && !disabled
                              ? inr(item.qtyToReturn * item.price)
                              : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Refund Options Grid */}
            <div className="grid gap-4 sm:grid-cols-2">
              {/* Refund Mode */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Refund Method
                </label>
                <div className="mt-1 grid grid-cols-3 gap-2">
                  {(["Cash", "UPI", "Store Credit"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setRefundMode(mode)}
                      className={`rounded-xl border py-2 text-xs font-semibold transition ${
                        refundMode === mode
                          ? "border-rose-600 bg-rose-50 text-rose-700 dark:border-rose-500 dark:bg-rose-950/40 dark:text-rose-300"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              {/* Restock Toggle */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Inventory Restocking
                </label>
                <label className="mt-1 flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800">
                  <input
                    type="checkbox"
                    checked={restock}
                    onChange={(e) => setRestock(e.target.checked)}
                    className="h-4 w-4 rounded-sm text-rose-600"
                  />
                  <span className="text-xs text-slate-700 dark:text-slate-200">
                    Restock items back into active inventory
                  </span>
                </label>
              </div>
            </div>

            {refundMode === "Store Credit" && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Customer phone for store credit
                </label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(event) => setCustomerPhone(event.target.value)}
                  placeholder="Enter customer phone number"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>
            )}

            {/* Return Reason */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Reason for Return
              </label>
              <select
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {REASON_PRESETS.map((preset) => (
                  <option key={preset} value={preset}>
                    {preset}
                  </option>
                ))}
                <option value="Other">Other (enter custom reason)</option>
              </select>
              {returnReason === "Other" && (
                <input
                  type="text"
                  placeholder="Specify return reason…"
                  value={customReason}
                  onChange={(e) => setCustomReason(e.target.value)}
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
              )}
            </div>

            {/* Refund Total Banner */}
            <div className="flex items-center justify-between rounded-2xl border border-rose-100 bg-rose-50/80 p-4 dark:border-rose-900/40 dark:bg-rose-950/20">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-rose-600 dark:text-rose-400">
                  Total Refund Amount
                </p>
                <p className="text-xs text-slate-500">
                  {selectedItems.length} products · {totalUnits} units returning
                </p>
              </div>
              <p className="text-2xl font-bold text-rose-700 dark:text-rose-300">
                {inr(totalRefund)}
              </p>
            </div>

            {/* Submit Action */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSubmit()}
                disabled={submitting || selectedItems.length === 0 || (refundMode === "Store Credit" && !customerPhone.trim())}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-rose-700 disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    Processing Return…
                  </>
                ) : (
                  <>
                    <RotateCcw size={14} />
                    Issue Credit Note ({inr(totalRefund)})
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
