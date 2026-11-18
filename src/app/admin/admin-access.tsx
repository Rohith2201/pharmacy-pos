"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/app-provider";

export function AdminOnly({ children }: { children: React.ReactNode }) {
  const { profile } = useApp();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return (
      <div
        className="min-h-24 rounded-2xl bg-slate-50 dark:bg-slate-950"
        aria-busy="true"
      />
    );
  }

  if (profile?.role !== "admin") {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
        Admin access required. This page is restricted to administrators.
      </div>
    );
  }
  return children;
}
