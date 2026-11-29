"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/app-provider";
import { AdminOnly } from "@/app/admin/admin-access";
import { useRecordsPagination } from "@/components/records-pagination";
import { RecordsFilterBar } from "@/components/records-filter-bar";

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
      <RecordsFilterBar
        fields={[
          { key: "search", type: "search", placeholder: "Search action, entity, or details..." },
          ...(profile.role === "admin" || allBranches
            ? [{
                key: "branchId",
                type: "select" as const,
                label: "Branch",
                emptyOption: "All branches",
                options: branchOptions.map((branch) => ({ value: branch.id, label: branch.name })),
              }]
            : []),
          {
            key: "actionFilter",
            type: "select",
            label: "Audit action",
            emptyOption: "All actions",
            options: Array.from(new Set(rows.map((row) => row.action)))
              .sort()
              .map((action) => ({ value: action, label: action.replaceAll("_", " ") })),
          },
          { key: "fromDate", type: "date", label: "Audit events from", maxKey: "toDate" },
          { key: "toDate", type: "date", label: "Audit events to", minKey: "fromDate" },
        ]}
        values={{ search, branchId, actionFilter, fromDate, toDate }}
        onChange={(key, value) => {
          if (key === "search") setSearch(value);
          if (key === "branchId") setBranchId(value);
          if (key === "actionFilter") setActionFilter(value);
          if (key === "fromDate") setFromDate(value);
          if (key === "toDate") setToDate(value);
        }}
        onClear={() => {
          setSearch("");
          setBranchId("");
          setActionFilter("");
          setFromDate("");
          setToDate("");
        }}
      />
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
