"use client";

import { useState } from "react";
import { Download, FileArchive } from "lucide-react";
import { useApp } from "@/components/app-provider";

export default function DataExportPage() {
  const { client, profile, branches, notify, updateNotification } = useApp();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function downloadBackup() {
    if (!client || !profile) return;
    setBusy(true); setMessage(""); setError("");
    const notificationId = notify({ type: "loading", title: "Preparing backup", message: "Collecting branch records…" });
    try {
      const storeIds = profile.role === "admin"
        ? branches.map((branch) => branch.id)
        : branches.map((branch) => branch.id);
      if (!storeIds.length) throw new Error("No branches are available for this account.");
      const tables = ["products", "invoices", "sales_returns", "sales_return_items", "stock_movements", "purchase_orders", "daily_closings", "store_settings", "sms_delivery_logs"] as const;
      const bundle: Record<string, unknown> = {};
      for (const table of tables) {
        const rows: unknown[] = [];
        for (let offset = 0; ; offset += 1000) {
          const query = client.from(table).select(table === "invoices" ? "*,invoice_items(*)" : table === "purchase_orders" ? "*,purchase_order_items(*)" : "*").in("store_id", storeIds).range(offset, offset + 999);
          const { data, error: queryError } = await query;
          if (queryError) throw new Error(`${table}: ${queryError.message}`);
          rows.push(...(data || []));
          if (!data || data.length < 1000) break;
        }
        bundle[table] = rows;
      }
      bundle.exported_at = new Date().toISOString();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `pharmacy-backup-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      setMessage("");
      updateNotification(notificationId, { type: "success", title: "Backup downloaded", message: "The JSON file includes customer and sales data. Store it securely." });
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : "Unable to export the backup.";
      setError(detail);
      updateNotification(notificationId, { type: "error", title: "Backup not created", message: detail });
    } finally { setBusy(false); }
  }

  if (!profile || !["owner", "admin"].includes(profile.role)) return <p className="rounded-xl bg-slate-100 p-5 text-sm text-slate-600">Owner or admin access required.</p>;

  return <div className="mx-auto max-w-3xl space-y-6"><header><p className="text-sm text-slate-500">Data portability</p><h1 className="text-2xl font-bold">Backup & export</h1></header><section className="rounded-2xl bg-white p-6 shadow-sm dark:bg-slate-900"><div className="flex items-start gap-4"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300"><FileArchive /></span><div><h2 className="font-semibold">Download branch data</h2><p className="mt-1 text-sm text-slate-500">Exports inventory, invoices and invoice lines, returns, stock movements, purchase orders, register closes, and store settings as JSON for archiving.</p><p className="mt-3 text-xs text-amber-700 dark:text-amber-300">The file includes customer details. Keep it encrypted and limit access. Restore should be performed by an administrator to avoid duplicating financial records.</p><button type="button" disabled={busy} onClick={() => void downloadBackup()} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Download size={16} />{busy ? "Preparing export…" : "Download JSON backup"}</button>{(message || error) && <p role="status" className={`mt-3 text-sm ${error ? "text-rose-600" : "text-emerald-700"}`}>{error || message}</p>}</div></div></section></div>;
}
