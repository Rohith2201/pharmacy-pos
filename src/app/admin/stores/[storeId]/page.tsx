"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { BriefcaseBusiness, Crown, UserRound, Users } from "lucide-react";
import { useApp } from "@/components/app-provider";
import { AdminStoreSummary, inr } from "@/components/shared";

type BranchUser = {
  user_id: string;
  display_name: string | null;
  role: "owner" | "admin" | "billing";
};
type OwnerBranchAccess = { user_id: string };

export default function AdminStorePage() {
  const { client, profile } = useApp();
  const { storeId } = useParams<{ storeId: string }>();
  const [store, setStore] = useState<AdminStoreSummary | null>(null);
  const [users, setUsers] = useState<BranchUser[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!client || profile?.role !== "admin" || !storeId) return;
    const to = new Date();
    const from = new Date();
    from.setDate(to.getDate() - 30);
    void Promise.all([
      client.rpc("admin_store_summary", {
        target_store_id: storeId,
        from_date: from.toISOString().slice(0, 10),
        to_date: to.toISOString().slice(0, 10),
      }),
      client
        .from("profiles")
        .select("user_id,display_name,role")
        .eq("store_id", storeId)
        .order("display_name"),
      client
        .from("owner_store_access")
        .select("user_id")
        .eq("store_id", storeId),
    ]).then(async ([summaryResult, usersResult, accessResult]) => {
      const { data, error: nextError } = summaryResult;
      if (nextError) setError(nextError.message);
      else setStore(data?.[0] || null);
      if (usersResult.error || accessResult.error) {
        setError(
          (usersResult.error || accessResult.error)?.message ||
            "Unable to load branch team.",
        );
        return;
      }
      const directUsers = (usersResult.data || []) as BranchUser[];
      const ownerIds = [
        ...new Set(
          ((accessResult.data || []) as OwnerBranchAccess[]).map(
            (access) => access.user_id,
          ),
        ),
      ];
      const ownersResult = ownerIds.length
        ? await client
            .from("profiles")
            .select("user_id,display_name,role")
            .in("user_id", ownerIds)
            .eq("role", "owner")
        : { data: [], error: null };
      if (ownersResult.error) {
        setError(ownersResult.error.message);
        return;
      }
      const byUserId = new Map(
        [...directUsers, ...((ownersResult.data || []) as BranchUser[])].map(
          (user) => [user.user_id, user],
        ),
      );
      setUsers(
        [...byUserId.values()].sort((left, right) =>
          (left.display_name || "").localeCompare(right.display_name || ""),
        ),
      );
    });
  }, [client, profile?.role, storeId]);

  if (profile?.role !== "admin")
    return (
      <p className="rounded-2xl border bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        Admin access required. This branch view is restricted to administrators.
      </p>
    );
  if (error)
    return (
      <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>
    );
  if (!store)
    return <p className="text-sm text-slate-500">Loading branch overview...</p>;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-slate-500">Admin branch view</p>
        <h1 className="mt-1 text-2xl font-bold">{store.store_name}</h1>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Sales · 30 days"
          value={inr(Number(store.sales_total))}
        />
        <Metric label="Bills · 30 days" value={String(store.bill_count)} />
        <Metric label="Active products" value={String(store.product_count)} />
        <Metric label="Low stock items" value={String(store.low_stock_count)} />
      </div>
      <div className="rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <Users size={19} />
          <h2 className="font-semibold">Owner and team hierarchy</h2>
        </div>
        <div className="mt-5">
          {users
            .filter((user) => user.role === "owner")
            .map((owner) => (
              <div
                key={owner.user_id}
                className="mx-auto max-w-xs rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-center dark:border-amber-700 dark:bg-amber-950/30"
              >
                <div className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-amber-500 text-white">
                  <Crown size={18} />
                </div>
                <p className="mt-2 font-semibold">
                  {owner.display_name || "Unnamed owner"}
                </p>
                <p className="text-xs uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  Owner
                </p>
              </div>
            ))}
          {users.some((user) => user.role === "owner") && (
            <div className="mx-auto h-7 w-px bg-slate-300 dark:bg-slate-700" />
          )}
          <div className="relative grid gap-3 border-t border-slate-300 pt-5 dark:border-slate-700 sm:grid-cols-2 lg:grid-cols-3">
            {users
              .filter((user) => user.role !== "owner")
              .map((user) => {
                const Icon =
                  user.role === "admin" ? BriefcaseBusiness : UserRound;
                const style =
                  user.role === "admin"
                    ? "border-blue-200 bg-blue-50 dark:border-blue-900 dark:bg-blue-950/30"
                    : "border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30";
                const iconStyle =
                  user.role === "admin"
                    ? "bg-blue-600 text-white"
                    : "bg-emerald-600 text-white";
                return (
                  <div
                    key={user.user_id}
                    className={`flex items-center gap-3 rounded-xl border p-3 ${style}`}
                  >
                    <div
                      className={`grid h-9 w-9 place-items-center rounded-full ${iconStyle}`}
                    >
                      <Icon size={16} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold">
                        {user.display_name || "Unnamed user"}
                      </p>
                      <p
                        className={`text-xs capitalize ${user.role === "admin" ? "text-blue-700 dark:text-blue-300" : "text-emerald-700 dark:text-emerald-300"}`}
                      >
                        {user.role}
                      </p>
                    </div>
                  </div>
                );
              })}
            {!users.length && (
              <p className="text-sm text-slate-500 sm:col-span-2 lg:col-span-3">
                No owner or team members assigned.
              </p>
            )}
            {users.length > 0 &&
              !users.some((user) => user.role !== "owner") && (
                <p className="text-sm text-slate-500 sm:col-span-2 lg:col-span-3">
                  No team members assigned.
                </p>
              )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-bold">{value}</p>
    </div>
  );
}
