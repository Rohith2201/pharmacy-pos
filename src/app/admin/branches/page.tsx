"use client";

import Link from "next/link";
import { Building2, ExternalLink } from "lucide-react";
import { useState } from "react";
import { useApp } from "@/components/app-provider";
import { AdminOnly } from "@/app/admin/admin-access";
import { useRecordsPagination } from "@/components/records-pagination";
import { RecordsFilterBar } from "@/components/records-filter-bar";

export default function AdminBranchesPage() {
  const { branches } = useApp();
  const [search, setSearch] = useState("");
  const filteredBranches = branches.filter((branch) =>
    branch.name.toLowerCase().includes(search.toLowerCase()),
  );
  const { pageItems: pagedBranches, pagination } =
    useRecordsPagination(filteredBranches);

  return (
    <AdminOnly>
      <div className="space-y-6">
        <div>
          <p className="text-sm font-medium text-cyan-600 dark:text-cyan-300">
            Branch directory
          </p>
          <h1 className="mt-1 text-2xl font-bold">Branches</h1>
        </div>
        <RecordsFilterBar
          fields={[
            {
              key: "search",
              type: "search",
              placeholder: "Search branches...",
            },
          ]}
          values={{ search }}
          onChange={(_, value) => setSearch(value)}
          onClear={() => setSearch("")}
        />
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {pagedBranches.map((branch) => (
            <Link
              href={`/admin/branch/${branch.id}`}
              key={branch.id}
              className="relative block rounded-2xl border border-cyan-200 bg-gradient-to-br from-cyan-50 to-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-cyan-400 hover:shadow-md dark:border-cyan-900 dark:from-cyan-950/40 dark:to-slate-900"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Building2 size={21} className="shrink-0 text-cyan-600" />
                  <p className="truncate font-bold">{branch.name}</p>
                </div>
                <ExternalLink size={15} className="shrink-0 text-cyan-500" />
              </div>
              <p className="mt-3 text-xs text-slate-500">
                Open branch team hierarchy
              </p>
            </Link>
          ))}
          {!filteredBranches.length && (
            <p className="py-8 text-center text-sm text-slate-500">
              No branches match this search.
            </p>
          )}
        </div>
        {filteredBranches.length > 0 && pagination}
      </div>
    </AdminOnly>
  );
}
