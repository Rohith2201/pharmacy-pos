"use client";

import { useApp } from "@/components/app-provider";
import { SettingsPanel } from "@/app/settings/settings";

export default function SettingsPage() {
  const { profile, refresh, allBranches, setAllBranchesView } = useApp();
  if (allBranches)
    return (
      <div className="rounded-2xl bg-white p-6 dark:bg-slate-900">
        <h1 className="text-xl font-bold">Choose a branch for settings</h1>
        <p className="mt-2 text-sm text-slate-500">
          Store settings belong to one branch at a time. Select a branch in the
          sidebar to edit its settings.
        </p>
        <button
          onClick={() => setAllBranchesView(false)}
          className="mt-4 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
        >
          Return to active branch
        </button>
      </div>
    );
  return <SettingsPanel profile={profile} onSaved={() => void refresh()} />;
}
