"use client";

import { useApp } from "@/components/app-provider";
import { AdminOnly } from "@/app/admin/admin-access";

export default function AdminSettingsPage() {
  const { branches } = useApp();
  return (
    <AdminOnly>
      <div className="space-y-5">
        <div>
          <p className="text-sm font-medium text-indigo-600 dark:text-indigo-300">
            Platform supervision
          </p>
          <h1 className="mt-1 text-2xl font-bold">Admin settings</h1>
        </div>
        <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50 to-white p-6 dark:border-indigo-900 dark:from-indigo-950/40 dark:to-slate-900">
          <h2 className="font-semibold text-indigo-950 dark:text-indigo-100">
            Branch coverage
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            You currently supervise {branches.length} branch
            {branches.length === 1 ? "" : "es"}.
          </p>
          <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">
            Use Users and roles to assign existing Auth users to branches and
            manage their application roles.
          </p>
        </div>
      </div>
    </AdminOnly>
  );
}
