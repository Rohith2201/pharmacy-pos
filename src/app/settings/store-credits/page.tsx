"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Check, Clock3, Store, Wallet } from "lucide-react";
import Link from "next/link";
import { useApp } from "@/components/app-provider";

type CreditPolicy = {
  expiry_days: number | null;
  branch_policy: "same_store" | "all_branches";
};

export default function StoreCreditSettingsPage() {
  const { client, profile, notify, updateNotification } = useApp();
  const canManage = profile?.role === "owner" || profile?.role === "admin";
  const [policy, setPolicy] = useState<CreditPolicy>({
    expiry_days: null,
    branch_policy: "same_store",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadPolicy = useCallback(async () => {
    if (!client) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error: loadError } = await client.rpc("get_store_credit_policy");
    if (loadError) setError(loadError.message);
    else if (data?.[0]) {
      setPolicy({
        expiry_days: data[0].expiry_days,
        branch_policy: data[0].branch_policy,
      });
      setError("");
    }
    setLoading(false);
  }, [client]);

  useEffect(() => {
    void Promise.resolve().then(() => void loadPolicy());
  }, [loadPolicy]);

  async function savePolicy() {
    if (!client || !canManage) return;
    setSaving(true);
    setMessage("");
    setError("");
    const notificationId = notify({ type: "loading", title: "Saving store credit policy", message: "Updating branch rules…" });
    const { error: saveError } = await client.rpc("update_store_credit_policy", {
      expiry_days_input: policy.expiry_days,
      branch_policy_input: policy.branch_policy,
    });
    setSaving(false);
    if (saveError) {
      setError(saveError.message);
      updateNotification(notificationId, { type: "error", title: "Policy not saved", message: saveError.message });
    } else {
      setMessage("");
      updateNotification(notificationId, { type: "success", title: "Store credit policy saved", message: "The new rules apply to credits issued by this branch." });
    }
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-4">
        <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-700 text-white shadow-lg shadow-emerald-900/15">
          <Wallet size={25} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-teal-700 dark:text-teal-300">Settings</p>
          <h1 className="text-2xl font-bold tracking-tight">Store credit policy</h1>
          <p className="mt-1 text-sm text-slate-500">Set expiry and branch redemption rules for new store credits.</p>
        </div>
        <Link href="/store-credits" className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-800 dark:bg-teal-700 dark:hover:bg-teal-600">
          <ArrowLeft size={16} /> Claims
        </Link>
      </div>

      {loading ? (
        <div className="rounded-2xl bg-slate-100 p-8 text-center text-sm text-slate-500 dark:bg-slate-900">Loading credit policy…</div>
      ) : !canManage ? (
        <div className="rounded-2xl bg-amber-100 p-5 text-sm text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
          Only store owners and admins can change this policy. Ask an owner to update it.
        </div>
      ) : (
        <>
          <section className="rounded-3xl bg-teal-50 p-6 shadow-sm dark:bg-teal-950/30">
            <div className="mb-5 flex items-center gap-3">
              <Clock3 className="text-teal-700 dark:text-teal-300" size={20} />
              <div>
                <h2 className="font-bold">Credit expiry</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Existing credits keep their current expiry date.</p>
              </div>
            </div>
            <label className="block max-w-md text-sm font-semibold">
              New credits expire
              <select
                value={policy.expiry_days ?? "never"}
                onChange={(event) => setPolicy((value) => ({
                  ...value,
                  expiry_days: event.target.value === "never" ? null : Number(event.target.value),
                }))}
                className="mt-2 w-full rounded-xl bg-white px-4 py-3 text-sm font-normal text-slate-800 shadow-sm outline-none focus:ring-2 focus:ring-teal-500/40 dark:bg-slate-900 dark:text-white"
              >
                <option value="never">Never</option>
                <option value="90">After 90 days</option>
                <option value="180">After 180 days</option>
                <option value="365">After 1 year</option>
                <option value="730">After 2 years</option>
              </select>
            </label>
          </section>

          <section className="rounded-3xl bg-indigo-50 p-6 shadow-sm dark:bg-indigo-950/30">
            <div className="mb-5 flex items-center gap-3">
              <Store className="text-indigo-700 dark:text-indigo-300" size={20} />
              <div>
                <h2 className="font-bold">Where customers can redeem</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">All-branch credits work only within this owner’s branch group.</p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {([
                ["same_store", "Issuing branch only", "Redeem credit only at the branch that issued it."],
                ["all_branches", "All branches", "Allow redemption at branches owned by the same business."],
              ] as const).map(([value, title, description]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setPolicy((current) => ({ ...current, branch_policy: value }))}
                  className={`rounded-2xl p-4 text-left transition ${policy.branch_policy === value ? "bg-indigo-700 text-white shadow-lg shadow-indigo-900/15" : "bg-white/80 text-slate-800 hover:bg-white dark:bg-slate-900/80 dark:text-slate-100"}`}
                >
                  <span className="font-bold">{title}</span>
                  <span className={`mt-1 block text-xs ${policy.branch_policy === value ? "text-indigo-100" : "text-slate-500 dark:text-slate-400"}`}>{description}</span>
                </button>
              ))}
            </div>
          </section>

          {message && <p className="rounded-xl bg-teal-100 px-4 py-3 text-sm text-teal-900 dark:bg-teal-950/50 dark:text-teal-200">{message}</p>}
          {error && <p className="rounded-xl bg-rose-100 px-4 py-3 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">{error}</p>}
          <div className="flex justify-end">
            <button type="button" onClick={() => void savePolicy()} disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-teal-800 disabled:opacity-50">
              <Check size={16} /> {saving ? "Saving…" : "Save policy"}
            </button>
          </div>
        </>
      )}
    </main>
  );
}
