"use client";

import { useApp } from "@/components/app-provider";

export function AdminOnly({ children }: { children: React.ReactNode }) {
  const { profile } = useApp();
  if (profile?.role !== "admin") {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
        Admin access required. This page is restricted to administrators.
      </div>
    );
  }
  return children;
}
