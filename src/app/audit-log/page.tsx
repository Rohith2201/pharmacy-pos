"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/app-provider";
import { AdminOnly } from "@/app/admin/admin-access";

type AuditRow = { id: string; store_id: string; actor_user_id: string | null; action: string; entity_type: string; entity_id: string | null; metadata: Record<string, unknown>; created_at: string };
type Branch = { id: string; name: string };

export default function AuditLogPage() {
  const { client, profile } = useApp();
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!client || !profile || (profile.role !== "owner" && profile.role !== "admin")) return;
    const branchQuery = profile.role === "admin"
      ? client.from("stores").select("id,name").order("name")
      : Promise.resolve({ data: [], error: null });
    void Promise.all([
      branchQuery,
      client.from("audit_log").select("id,store_id,actor_user_id,action,entity_type,entity_id,metadata,created_at").order("created_at", { ascending: false }).limit(250),
    ]).then(([branchResult, auditResult]) => {
      if (branchResult.error || auditResult.error) { setError((branchResult.error || auditResult.error)?.message || "Unable to load audit history."); return; }
      setBranches((branchResult.data || []) as Branch[]);
      setRows((auditResult.data || []) as AuditRow[]);
    });
  }, [client, profile]);

  if (!profile || (profile.role !== "owner" && profile.role !== "admin")) return <p className="rounded-2xl border bg-white p-6 text-sm text-slate-500">Owner or admin access required to view the audit log.</p>;
  const branchName = new Map(branches.map(branch => [branch.id, branch.name]));
  const shown = rows.filter(row => !branchId || row.store_id === branchId);
  const content = <div className="space-y-5"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm text-slate-500">Security and activity history</p><h1 className="mt-1 text-2xl font-bold">Audit log</h1><p className="mt-1 text-sm text-slate-500">Latest 250 recorded events.</p></div>{profile.role === "admin" && <label className="text-sm text-slate-500">Branch<select value={branchId} onChange={e => setBranchId(e.target.value)} className="ml-2 rounded-lg border bg-white p-2 dark:border-slate-700 dark:bg-slate-900"><option value="">All branches</option>{branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>}</div>
    {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <div className="overflow-auto rounded-2xl border bg-white dark:border-slate-800 dark:bg-slate-900"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-950"><tr><th className="p-4">When</th>{profile.role === "admin" && <th className="p-4">Branch</th>}<th className="p-4">Action</th><th className="p-4">Entity</th><th className="p-4">Details</th><th className="p-4">Actor ID</th></tr></thead><tbody>{shown.map(row => <tr key={row.id} className="border-t align-top dark:border-slate-800"><td className="whitespace-nowrap p-4">{new Date(row.created_at).toLocaleString("en-IN")}</td>{profile.role === "admin" && <td className="p-4">{branchName.get(row.store_id) || row.store_id}</td>}<td className="p-4 font-semibold">{row.action.replaceAll("_", " ")}</td><td className="p-4">{row.entity_type}{row.entity_id ? <small className="block max-w-40 truncate text-slate-500">{row.entity_id}</small> : null}</td><td className="max-w-sm p-4 text-xs text-slate-600 dark:text-slate-300">{Object.entries(row.metadata || {}).map(([key, value]) => <span key={key} className="mr-2 inline-block"><b>{key.replaceAll("_", " ")}:</b> {String(value)}</span>)}</td><td className="p-4 font-mono text-xs text-slate-500">{row.actor_user_id || "System"}</td></tr>)}{!shown.length && <tr><td className="p-6 text-slate-500" colSpan={profile.role === "admin" ? 6 : 5}>No audit events found.</td></tr>}</tbody></table></div>
  </div>;
  return profile.role === "admin" ? <AdminOnly>{content}</AdminOnly> : content;
}
