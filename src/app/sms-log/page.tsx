"use client";

import { useCallback, useEffect, useState } from "react";
import { MessageSquareText, RefreshCw } from "lucide-react";
import { useApp } from "@/components/app-provider";
import { useRecordsPagination } from "@/components/records-pagination";

type SmsRow = {
  id: string;
  phone: string;
  message: string;
  status: "sent" | "failed";
  error_message: string | null;
  created_at: string;
  store_id: string;
};

export default function SmsLogPage() {
  const { client, profile, branches } = useApp();
  const [rows, setRows] = useState<SmsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!client || !profile) return;
    setLoading(true);
    const { data, error: queryError } = await client
      .from("sms_delivery_logs")
      .select("id,phone,message,status,error_message,created_at,store_id")
      .order("created_at", { ascending: false })
      .limit(1000);
    if (queryError) setError(queryError.message);
    else {
      setRows((data || []) as SmsRow[]);
      setError("");
    }
    setLoading(false);
  }, [client, profile]);
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void load();
    });
    return () => {
      cancelled = true;
    };
  }, [load]);
  const branchNames = new Map(
    branches.map((branch) => [branch.id, branch.name]),
  );
  const { pageItems, pagination } = useRecordsPagination(rows);
  if (!profile || !["owner", "admin"].includes(profile.role))
    return (
      <p className="rounded-xl bg-slate-100 p-5 text-sm">
        Owner or admin access required.
      </p>
    );
  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300">
            <MessageSquareText />
          </span>
          <div>
            <p className="text-sm text-slate-500">
              Consent based customer receipts
            </p>
            <h1 className="text-2xl font-bold">SMS delivery log</h1>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-sm dark:bg-slate-800"
        >
          <RefreshCw size={15} />
          Refresh
        </button>
      </header>
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700"
        >
          {error}
        </p>
      )}
      <div className="overflow-auto rounded-2xl bg-white shadow-sm dark:bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800">
            <tr>
              <th className="p-4">Status</th>
              <th className="p-4">Phone</th>
              <th className="p-4">Branch</th>
              <th className="p-4">Message</th>
              <th className="p-4">Sent at</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-slate-500">
                  Loading delivery records…
                </td>
              </tr>
            ) : (
              pageItems.map((row) => (
                <tr key={row.id} className="border-t dark:border-slate-800">
                  <td className="p-4">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${row.status === "sent" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"}`}
                    >
                      {row.status}
                    </span>
                    {row.error_message && (
                      <p className="mt-1 max-w-48 text-xs text-rose-600">
                        {row.error_message}
                      </p>
                    )}
                  </td>
                  <td className="p-4">{row.phone}</td>
                  <td className="p-4">
                    {branchNames.get(row.store_id) || "Branch"}
                  </td>
                  <td className="max-w-md p-4 text-slate-600 dark:text-slate-300">
                    {row.message}
                  </td>
                  <td className="whitespace-nowrap p-4 text-slate-500">
                    {new Date(row.created_at).toLocaleString("en-IN")}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {rows.length > 0 && pagination}
    </div>
  );
}
