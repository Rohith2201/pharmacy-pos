"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { useApp } from "@/components/app-provider";
import { AdminOnly } from "@/app/admin/admin-access";
import { useRecordsPagination } from "@/components/records-pagination";

type AuditRow = {
  id: string;
  store_id: string;
  actor_user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};
type Branch = { id: string; name: string };

export default function AuditLogPage() {
  const { client, profile, branches: ownerBranches, allBranches } = useApp();
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [branchOptions, setBranchOptions] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState("");
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (
      !client ||
      !profile ||
      (profile.role !== "owner" && profile.role !== "admin")
    )
      return;
    const branchQuery =
      profile.role === "admin"
        ? client.from("stores").select("id,name").order("name")
        : Promise.resolve({ data: ownerBranches, error: null });
    void Promise.all([
      branchQuery,
      client
        .from("audit_log")
        .select(
          "id,store_id,actor_user_id,action,entity_type,entity_id,metadata,created_at",
        )
        .order("created_at", { ascending: false }),
    ]).then(([branchResult, auditResult]) => {
      if (branchResult.error || auditResult.error) {
        setError(
          (branchResult.error || auditResult.error)?.message ||
            "Unable to load audit history.",
        );
        return;
      }
      setBranchOptions((branchResult.data || []) as Branch[]);
      setRows((auditResult.data || []) as AuditRow[]);
    });
  }, [client, profile, ownerBranches]);

  const branchName = new Map(
    branchOptions.map((branch) => [branch.id, branch.name]),
  );
  const shown = rows.filter((row) => {
    const date = row.created_at.slice(0, 10);
    return (
      (profile?.role !== "owner" ||
        allBranches ||
        row.store_id === (profile?.active_store_id || profile?.store_id)) &&
      (!branchId || row.store_id === branchId) &&
      (!actionFilter || row.action === actionFilter) &&
      `${row.action} ${row.entity_type} ${row.entity_id || ""} ${JSON.stringify(row.metadata || {})}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (!fromDate || date >= fromDate) &&
      (!toDate || date <= toDate)
    );
  });
  const { pageItems: pagedRows, pagination } = useRecordsPagination(shown);
  if (!profile || (profile.role !== "owner" && profile.role !== "admin"))
    return (
      <p className="rounded-2xl border bg-white p-6 text-sm text-slate-500">
        Owner or admin access required to view the audit log.
      </p>
    );
  const content = (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-slate-500">Security and activity history</p>
        <h1 className="mt-1 text-2xl font-bold">Audit log</h1>
        <p className="mt-1 text-sm text-slate-500">
          Recorded activity, newest first.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-2xl p-2 dark:bg-slate-900/60">
        <div className="relative min-w-52 flex-1">
          <Search size={16} className="absolute left-3 top-3 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search action, entity, or details..."
            className="w-full rounded-xl bg-slate-100 py-2.5 pl-9 pr-3 text-sm dark:bg-slate-800"
          />
        </div>
        {(profile.role === "admin" || allBranches) && (
          <select
            aria-label="Filter by branch"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="rounded-xl bg-slate-100 px-3 py-2.5 text-sm dark:bg-slate-800"
          >
            <option value="">All branches</option>
            {branchOptions.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Filter by audit action"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="rounded-xl bg-slate-100 px-3 py-2.5 text-sm dark:bg-slate-800"
        >
          <option value="">All actions</option>
          {Array.from(new Set(rows.map((row) => row.action)))
            .sort()
            .map((action) => (
              <option key={action} value={action}>
                {action.replaceAll("_", " ")}
              </option>
            ))}
        </select>
        <input
          aria-label="Audit events from date"
          type="date"
          value={fromDate}
          max={toDate || undefined}
          onChange={(e) => setFromDate(e.target.value)}
          className="rounded-xl bg-slate-100 px-3 py-2.5 text-sm dark:bg-slate-800"
        />
        <input
          aria-label="Audit events to date"
          type="date"
          value={toDate}
          min={fromDate || undefined}
          onChange={(e) => setToDate(e.target.value)}
          className="rounded-xl bg-slate-100 px-3 py-2.5 text-sm dark:bg-slate-800"
        />
      </div>
      {error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
      )}
      <div className="overflow-auto rounded-2xl border bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-950">
            <tr>
              <th className="p-4">When</th>
              {(profile.role === "admin" || allBranches) && (
                <th className="p-4">Branch</th>
              )}
              <th className="p-4">Action</th>
              <th className="p-4">Entity</th>
              <th className="p-4">Details</th>
              <th className="p-4">Actor ID</th>
            </tr>
          </thead>
          <tbody>
            {pagedRows.map((row) => (
              <tr
                key={row.id}
                className="border-t align-top dark:border-slate-800"
              >
                <td className="whitespace-nowrap p-4">
                  {new Date(row.created_at).toLocaleString("en-IN")}
                </td>
                {(profile.role === "admin" || allBranches) && (
                  <td className="p-4">
                    {branchName.get(row.store_id) || row.store_id}
                  </td>
                )}
                <td className="p-4 font-semibold">
                  {row.action.replaceAll("_", " ")}
                </td>
                <td className="p-4">
                  {row.entity_type}
                  {row.entity_id ? (
                    <small className="block max-w-40 truncate text-slate-500">
                      {row.entity_id}
                    </small>
                  ) : null}
                </td>
                <td className="max-w-sm p-4 text-xs text-slate-600 dark:text-slate-300">
                  {Object.entries(row.metadata || {}).map(([key, value]) => (
                    <span key={key} className="mr-2 inline-block">
                      <b>{key.replaceAll("_", " ")}:</b> {String(value)}
                    </span>
                  ))}
                </td>
                <td className="p-4 font-mono text-xs text-slate-500">
                  {row.actor_user_id || "System"}
                </td>
              </tr>
            ))}
            {!shown.length && (
              <tr>
                <td
                  className="p-6 text-slate-500"
                  colSpan={profile.role === "admin" || allBranches ? 6 : 5}
                >
                  No audit events found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {pagination}
    </div>
  );
  return profile.role === "admin" ? <AdminOnly>{content}</AdminOnly> : content;
}
