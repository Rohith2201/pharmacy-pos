"use client";

import { Billing } from "@/app/billing/billing";
import { useApp } from "@/components/app-provider";

export default function BillingPage() {
  const { products, refresh, allBranches, setAllBranchesView } = useApp();
  if (allBranches)
    return (
      <div className="rounded-2xl bg-white p-6 dark:bg-slate-900">
        <h1 className="text-xl font-bold">Choose a branch to bill</h1>
        <p className="mt-2 text-sm text-slate-500">
          Billing transactions must be created for one branch at a time.
        </p>
        <button
          onClick={() => setAllBranchesView(false)}
          className="mt-4 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
        >
          Return to active branch
        </button>
      </div>
    );
  return <Billing products={products} onSaved={() => void refresh()} />;
}
