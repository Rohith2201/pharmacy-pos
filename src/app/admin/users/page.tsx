"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { ChevronDown, Pencil, Plus, UserPlus, X } from "lucide-react";
import { useApp } from "@/components/app-provider";
import { AdminOnly } from "@/app/admin/admin-access";
import { useRecordsPagination } from "@/components/records-pagination";
import { RecordsFilterBar } from "@/components/records-filter-bar";

type AdminUser = {
  user_id: string;
  display_name: string | null;
  role: "owner" | "admin" | "billing";
  store_id: string;
  contact_email: string | null;
  phone_number: string | null;
  address: string | null;
};
type Branch = { id: string; name: string };
type OwnerBranchAccess = { user_id: string; store_id: string };

export default function AdminUsersPage() {
  const { client, profile, notify, updateNotification } = useApp();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [ownerBranches, setOwnerBranches] = useState<Record<string, string[]>>(
    {},
  );
  const [userId, setUserId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [address, setAddress] = useState("");
  const [storeId, setStoreId] = useState("");
  const [role, setRole] = useState<AdminUser["role"]>("billing");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");

  const loadUsers = useCallback(async () => {
    if (!client || profile?.role !== "admin") return;
    const [
      { data: nextUsers, error: usersError },
      { data: nextBranches, error: branchesError },
      { data: accessRows, error: accessError },
    ] = await Promise.all([
      client
        .from("profiles")
        .select(
          "user_id,display_name,role,store_id,contact_email,phone_number,address",
        )
        .order("display_name"),
      client.from("stores").select("id,name").order("name"),
      client.from("owner_store_access").select("user_id,store_id"),
    ]);
    if (usersError || branchesError || accessError) {
      setError(
        (usersError || branchesError || accessError)?.message ||
          "Unable to load users.",
      );
      return;
    }
    setUsers((nextUsers || []) as AdminUser[]);
    const accessByOwner: Record<string, string[]> = {};
    for (const access of (accessRows || []) as OwnerBranchAccess[])
      (accessByOwner[access.user_id] ||= []).push(access.store_id);
    setOwnerBranches(accessByOwner);
    const availableBranches = nextBranches || [];
    setBranches(availableBranches);
    if (!storeId && availableBranches[0]) setStoreId(availableBranches[0].id);
  }, [client, profile?.role, storeId]);

  useEffect(() => {
    void Promise.resolve().then(() => void loadUsers());
  }, [loadUsers]);

  async function saveUser(event: FormEvent) {
    event.preventDefault();
    if (!client || !userId.trim() || !storeId) return;
    setMessage("");
    setError("");
    const notificationId = notify({ type: "loading", title: "Saving user access", message: "Updating role and branch access…" });
    const { error: saveError } = await client.rpc("admin_upsert_user_profile", {
      target_user_id: userId.trim(),
      target_store_id: storeId,
      target_role: role,
      target_display_name: displayName,
      target_contact_email: contactEmail,
      target_phone_number: phoneNumber,
      target_address: address,
    });
    if (saveError) {
      setError(saveError.message);
      updateNotification(notificationId, { type: "error", title: "User access not saved", message: saveError.message });
    }
    else {
      setMessage("User access saved.");
      updateNotification(notificationId, { type: "success", title: "User access saved", message: "The role and branch assignment were updated." });
      setUserId("");
      setDisplayName("");
      setContactEmail("");
      setPhoneNumber("");
      setAddress("");
      setShowForm(false);
      await loadUsers();
    }
  }

  const branchName = new Map(
    branches.map((branch) => [branch.id, branch.name]),
  );
  const branchIdsForUser = (user: AdminUser) =>
    user.role === "owner"
      ? ownerBranches[user.user_id]?.length
        ? ownerBranches[user.user_id]
        : [user.store_id]
      : [user.store_id];
  const visibleUsers = users.filter(
    (user) =>
      `${user.display_name || ""} ${user.user_id} ${user.contact_email || ""} ${user.phone_number || ""} ${user.address || ""} ${branchIdsForUser(
        user,
      )
        .map((id) => branchName.get(id) || "")
        .join(" ")}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (!roleFilter || user.role === roleFilter) &&
      (!branchFilter || branchIdsForUser(user).includes(branchFilter)),
  );
  const { pageItems: pagedUsers, pagination } =
    useRecordsPagination(visibleUsers);

  function editUser(user: AdminUser) {
    setUserId(user.user_id);
    setDisplayName(user.display_name || "");
    setContactEmail(user.contact_email || "");
    setPhoneNumber(user.phone_number || "");
    setAddress(user.address || "");
    setStoreId(user.store_id);
    setRole(user.role);
    setMessage("");
    setError("");
    setShowForm(true);
  }

  return (
    <AdminOnly>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-rose-600 dark:text-rose-300">
              Access directory
            </p>
            <h1 className="mt-1 text-2xl font-bold">Users and roles</h1>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((value) => !value)}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
          >
            {showForm ? <X size={16} /> : <Plus size={16} />}
            {showForm ? "Close" : "Add user"}
          </button>
        </div>
        {showForm && (
          <form
            onSubmit={saveUser}
            className="grid gap-3 rounded-2xl border border-rose-200 bg-gradient-to-br from-rose-50 to-white p-4 shadow-sm dark:border-rose-900 dark:from-rose-950/30 dark:to-slate-900 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div className="sm:col-span-2 lg:col-span-4">
              <h2 className="flex items-center gap-2 font-semibold">
                <UserPlus size={18} /> Add or update user
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Use the user UUID from Supabase Authentication. Enter an
                existing UUID to update the user’s contact details.
              </p>
            </div>
            <label className="text-sm text-slate-500">
              Auth user UUID
              <input
                required
                value={userId}
                onChange={(event) => setUserId(event.target.value)}
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                className="mt-1 w-full rounded-lg border p-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="text-sm text-slate-500">
              Display name
              <input
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                className="mt-1 w-full rounded-lg border p-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="text-sm text-slate-500">
              Email
              <input
                required
                type="email"
                value={contactEmail}
                onChange={(event) => setContactEmail(event.target.value)}
                className="mt-1 w-full rounded-lg border p-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="text-sm text-slate-500">
              Phone number
              <input
                required
                type="tel"
                value={phoneNumber}
                onChange={(event) => setPhoneNumber(event.target.value)}
                className="mt-1 w-full rounded-lg border p-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="text-sm text-slate-500 sm:col-span-2">
              Address
              <textarea
                required
                rows={2}
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                className="mt-1 w-full rounded-lg border p-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="text-sm text-slate-500">
              Branch
              <span className="relative mt-1 block">
                <select
                  required
                  value={storeId}
                  onChange={(event) => setStoreId(event.target.value)}
                  className="w-full appearance-none rounded-lg border bg-white p-2.5 pr-8 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={15}
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-rose-500"
                />
              </span>
            </label>
            <label className="text-sm text-slate-500">
              Role
              <span className="relative mt-1 block">
                <select
                  value={role}
                  onChange={(event) =>
                    setRole(event.target.value as AdminUser["role"])
                  }
                  className="w-full appearance-none rounded-lg border bg-white p-2.5 pr-8 text-sm capitalize dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="billing">Billing</option>
                  <option value="owner">Owner</option>
                  <option value="admin">Admin</option>
                </select>
                <ChevronDown
                  size={15}
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-rose-500"
                />
              </span>
            </label>
            <button className="self-end rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-rose-700">
              Save user
            </button>
          </form>
        )}
        {(message || (error && !showForm)) && (
          <p
            className={`rounded-lg p-3 text-sm ${error ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}
          >
            {error || message}
          </p>
        )}
        {error && showForm && (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}
        <RecordsFilterBar
          fields={[
            { key: "search", type: "search", placeholder: "Search users..." },
            {
              key: "roleFilter",
              type: "select",
              label: "Role",
              emptyOption: "All roles",
              options: [
                { value: "admin", label: "Admin" },
                { value: "owner", label: "Owner" },
                { value: "billing", label: "Billing" },
              ],
            },
            {
              key: "branchFilter",
              type: "select",
              label: "Branch",
              emptyOption: "All branches",
              options: branches.map((branch) => ({
                value: branch.id,
                label: branch.name,
              })),
            },
          ]}
          values={{ search, roleFilter, branchFilter }}
          onChange={(key, value) => {
            if (key === "search") setSearch(value);
            if (key === "roleFilter") setRoleFilter(value);
            if (key === "branchFilter") setBranchFilter(value);
          }}
          onClear={() => {
            setSearch("");
            setRoleFilter("");
            setBranchFilter("");
          }}
        />
        <div className="overflow-auto rounded-2xl border border-rose-200 bg-white shadow-sm dark:border-rose-900 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="bg-rose-50 text-xs uppercase text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
              <tr>
                <th className="p-4">User</th>
                <th className="p-4">Role</th>
                <th className="p-4">Branches</th>
                <th className="p-4">Communication</th>
                <th className="p-4">Auth user ID</th>
                <th className="p-4">Action</th>
              </tr>
            </thead>
            <tbody>
              {pagedUsers.map((user) => (
                <tr
                  key={user.user_id}
                  className="border-t align-top dark:border-slate-800"
                >
                  <td className="p-4">{user.display_name || "Unnamed user"}</td>
                  <td className="p-4 capitalize">{user.role}</td>
                  <td className="p-4">
                    {branchIdsForUser(user)
                      .map((id) => branchName.get(id) || "Unknown branch")
                      .join(", ")}
                  </td>
                  <td className="max-w-64 p-4 text-sm">
                    <p>
                      {user.contact_email || (
                        <span className="text-amber-600">Email missing</span>
                      )}
                    </p>
                    <p className="mt-1">
                      {user.phone_number || (
                        <span className="text-amber-600">Phone missing</span>
                      )}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {user.address || "Address missing"}
                    </p>
                  </td>
                  <td className="p-4 font-mono text-xs text-slate-500">
                    {user.user_id}
                  </td>
                  <td className="p-4">
                    <button
                      type="button"
                      onClick={() => editUser(user)}
                      aria-label={`Edit ${user.display_name || "user"} contact details`}
                      title="Edit user details"
                      className="rounded-lg p-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Pencil size={16} />
                    </button>
                  </td>
                </tr>
              ))}
              {!visibleUsers.length && (
                <tr>
                  <td className="p-6 text-slate-500" colSpan={6}>
                    No users match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {visibleUsers.length > 0 && pagination}
      </div>
    </AdminOnly>
  );
}
