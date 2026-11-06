"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { ChevronDown, UserPlus } from "lucide-react";
import { useApp } from "@/components/app-provider";
import { AdminOnly } from "@/app/admin/admin-access";

type AdminUser = { user_id: string; display_name: string | null; role: "owner" | "admin" | "billing"; store_id: string };
type Branch = { id: string; name: string };

export default function AdminUsersPage() {
  const { client, profile } = useApp();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [userId, setUserId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [storeId, setStoreId] = useState("");
  const [role, setRole] = useState<AdminUser["role"]>("billing");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadUsers = useCallback(async () => {
    if (!client || profile?.role !== "admin") return;
    const [{ data: nextUsers, error: usersError }, { data: nextBranches, error: branchesError }] = await Promise.all([
      client.from("profiles").select("user_id,display_name,role,store_id").order("display_name"),
      client.from("stores").select("id,name").order("name"),
    ]);
    if (usersError || branchesError) {
      setError((usersError || branchesError)?.message || "Unable to load users.");
      return;
    }
    setUsers((nextUsers || []) as AdminUser[]);
    const availableBranches = nextBranches || [];
    setBranches(availableBranches);
    if (!storeId && availableBranches[0]) setStoreId(availableBranches[0].id);
  }, [client, profile?.role, storeId]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  async function saveUser(event: FormEvent) {
    event.preventDefault();
    if (!client || !userId.trim() || !storeId) return;
    setMessage("");
    setError("");
    const { error: saveError } = await client.rpc("admin_upsert_user_profile", {
      target_user_id: userId.trim(),
      target_store_id: storeId,
      target_role: role,
      target_display_name: displayName,
    });
    if (saveError) setError(saveError.message);
    else {
      setMessage("User access saved.");
      setUserId("");
      setDisplayName("");
      await loadUsers();
    }
  }

  const branchName = new Map(branches.map((branch) => [branch.id, branch.name]));

  return <AdminOnly><div className="space-y-6">
    <div><p className="text-sm font-medium text-rose-600 dark:text-rose-300">Access directory</p><h1 className="mt-1 text-2xl font-bold">Users and roles</h1></div>
    <form onSubmit={saveUser} className="grid gap-3 rounded-2xl border border-rose-200 bg-gradient-to-br from-rose-50 to-white p-4 shadow-sm dark:border-rose-900 dark:from-rose-950/30 dark:to-slate-900 md:grid-cols-[1.25fr_1fr_1fr_0.75fr_auto] md:items-end">
      <div className="md:col-span-5"><h2 className="flex items-center gap-2 font-semibold"><UserPlus size={18} /> Add or assign user</h2><p className="mt-1 text-xs text-slate-500">Use the user UUID from Supabase Authentication. This does not create a new Auth account.</p></div>
      <label className="text-sm text-slate-500">Auth user UUID<input required value={userId} onChange={(event) => setUserId(event.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" className="mt-1 w-full rounded-lg border p-2.5 text-sm dark:border-slate-700 dark:bg-slate-800" /></label>
      <label className="text-sm text-slate-500">Display name<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} className="mt-1 w-full rounded-lg border p-2.5 text-sm dark:border-slate-700 dark:bg-slate-800" /></label>
      <label className="text-sm text-slate-500">Branch<span className="relative mt-1 block"><select required value={storeId} onChange={(event) => setStoreId(event.target.value)} className="w-full appearance-none rounded-lg border bg-white p-2.5 pr-8 text-sm dark:border-slate-700 dark:bg-slate-800">{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select><ChevronDown size={15} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-rose-500" /></span></label>
      <label className="text-sm text-slate-500">Role<span className="relative mt-1 block"><select value={role} onChange={(event) => setRole(event.target.value as AdminUser["role"])} className="w-full appearance-none rounded-lg border bg-white p-2.5 pr-8 text-sm capitalize dark:border-slate-700 dark:bg-slate-800"><option value="billing">Billing</option><option value="owner">Owner</option><option value="admin">Admin</option></select><ChevronDown size={15} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-rose-500" /></span></label>
      <button className="rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-rose-700">Save</button>
      {(message || error) && <p className={`rounded-lg p-3 text-sm md:col-span-5 ${error ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>{error || message}</p>}
    </form>
    <div className="overflow-auto rounded-2xl border border-rose-200 bg-white shadow-sm dark:border-rose-900 dark:bg-slate-900"><table className="w-full text-left text-sm"><thead className="bg-rose-50 text-xs uppercase text-rose-800 dark:bg-rose-950/40 dark:text-rose-200"><tr><th className="p-4">User</th><th className="p-4">Role</th><th className="p-4">Branch</th><th className="p-4">Auth user ID</th></tr></thead><tbody>{users.map((user) => <tr key={user.user_id} className="border-t dark:border-slate-800"><td className="p-4">{user.display_name || "Unnamed user"}</td><td className="p-4 capitalize">{user.role}</td><td className="p-4">{branchName.get(user.store_id) || "Unknown branch"}</td><td className="p-4 font-mono text-xs text-slate-500">{user.user_id}</td></tr>)}</tbody></table></div>
  </div></AdminOnly>;
}
