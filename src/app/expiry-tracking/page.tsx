"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarClock } from "lucide-react";
import { useApp } from "@/components/app-provider";
import { Product } from "@/components/shared";
import { useRecordsPagination } from "@/components/records-pagination";
import { RecordsFilterBar } from "@/components/records-filter-bar";

type TrackedProduct = Product & { store_id: string; store_name?: string };
type ExpiryFilter = "all" | "soon" | "expired" | "no-date";
const SOON_DAYS = 90;

function daysUntilExpiry(expiryDate: string | null | undefined, today: string) {
  if (!expiryDate) return null;
  const [year, month, day] = expiryDate.slice(0, 10).split("-").map(Number);
  const [todayYear, todayMonth, todayDay] = today.split("-").map(Number);
  return Math.floor(
    (Date.UTC(year, month - 1, day) -
      Date.UTC(todayYear, todayMonth - 1, todayDay)) /
      86_400_000,
  );
}

function localDateKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export default function ExpiryTrackingPage() {
  const { client, profile, branches, products, allBranches } = useApp();
  const [adminProducts, setAdminProducts] = useState<TrackedProduct[]>([]);
  const [loadingAdmin, setLoadingAdmin] = useState(false);
  const [error, setError] = useState("");
  const [expiryFilter, setExpiryFilter] = useState<ExpiryFilter>("all");
  const [branchFilter, setBranchFilter] = useState("");
  const [search, setSearch] = useState("");
  const [today, setToday] = useState("");

  useEffect(() => setToday(localDateKey()), []);

  useEffect(() => {
    if (!client || profile?.role !== "admin") return;
    let cancelled = false;
    setLoadingAdmin(true);
    void client
      .from("products")
      .select("*,store_id,stores(name)")
      .eq("active", true)
      .order("expiry_date", { ascending: true, nullsFirst: false })
      .then(({ data, error: queryError }) => {
        if (cancelled) return;
        if (queryError) setError(queryError.message);
        else
          setAdminProducts(
            (data || []).map((product) => ({
              ...product,
              store_name:
                (Array.isArray(product.stores)
                  ? product.stores[0]
                  : product.stores
                )?.name || "Unknown branch",
            })) as TrackedProduct[],
          );
        setLoadingAdmin(false);
      });
    return () => {
      cancelled = true;
    };
  }, [client, profile?.role]);

  const sourceProducts =
    profile?.role === "admin"
      ? adminProducts
      : products.filter((product): product is TrackedProduct =>
          Boolean(product.store_id),
        );
  const rows = useMemo(
    () =>
      sourceProducts
        .filter((product) => !branchFilter || product.store_id === branchFilter)
        .filter((product) =>
          `${product.name} ${product.company || ""} ${product.batch || ""} ${product.barcode}`
            .toLowerCase()
            .includes(search.trim().toLowerCase()),
        )
        .filter((product) => {
          if (!today) return true;
          const remaining = daysUntilExpiry(product.expiry_date, today);
          if (expiryFilter === "no-date") return remaining === null;
          if (expiryFilter === "expired")
            return remaining !== null && remaining < 0;
          if (expiryFilter === "soon")
            return (
              remaining !== null && remaining >= 0 && remaining <= SOON_DAYS
            );
          return true;
        })
        .sort((a, b) =>
          (a.expiry_date || "9999-12-31").localeCompare(
            b.expiry_date || "9999-12-31",
          ),
        ),
    [sourceProducts, branchFilter, search, expiryFilter, today],
  );
  const { pageItems: pageRows, pagination } = useRecordsPagination(rows);

  const scopedProducts = branchFilter
    ? sourceProducts.filter((product) => product.store_id === branchFilter)
    : sourceProducts;
  const expiringCount = today
    ? scopedProducts.filter((product) => {
        const remaining = daysUntilExpiry(product.expiry_date, today);
        return remaining !== null && remaining >= 0 && remaining <= SOON_DAYS;
      }).length
    : 0;
  const expiredStock = today
    ? scopedProducts
        .filter((product) => {
          const remaining = daysUntilExpiry(product.expiry_date, today);
          return remaining !== null && remaining < 0 && product.stock > 0;
        })
        .reduce((total, product) => total + product.stock, 0)
    : 0;
  const showBranchFilter =
    profile?.role === "admin" ||
    (profile?.role === "owner" && allBranches && branches.length > 1);
  const isLoading = profile?.role === "admin" && loadingAdmin;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-medium text-amber-600 dark:text-amber-300">
          Inventory safety
        </p>
        <h1 className="mt-1 text-2xl font-bold">Expiry tracking</h1>
        <p className="mt-1 text-sm text-slate-500">
          Review products nearing expiry and expired stock
          {profile?.role === "admin" ||
          (profile?.role === "owner" && allBranches)
            ? " across branches"
            : ""}
          .
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-amber-50 p-4 dark:bg-amber-950/30">
          <div className="flex items-center gap-2 text-sm font-medium text-amber-800 dark:text-amber-200">
            <CalendarClock size={17} /> Expiring in the next {SOON_DAYS} days
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-900 dark:text-amber-100">
            {expiringCount}
          </p>
        </div>
        <div className="rounded-2xl bg-rose-50 p-4 dark:bg-rose-950/30">
          <div className="flex items-center gap-2 text-sm font-medium text-rose-800 dark:text-rose-200">
            <AlertTriangle size={17} /> Expired units in stock
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-900 dark:text-rose-100">
            {expiredStock}
          </p>
        </div>
      </div>

      <RecordsFilterBar
        fields={[
          {
            key: "search",
            type: "search",
            placeholder: "Search product, batch, company...",
          },
          {
            key: "expiryFilter",
            type: "select",
            label: "Expiry status",
            emptyOption: "All expiry dates",
            options: [
              { value: "soon", label: "Expiring within 90 days" },
              { value: "expired", label: "Expired" },
              { value: "no-date", label: "No expiry date" },
            ],
          },
          ...(showBranchFilter
            ? [
                {
                  key: "branchFilter",
                  type: "select" as const,
                  label: "Branch",
                  emptyOption: "All branches",
                  options: branches.map((branch) => ({
                    value: branch.id,
                    label: branch.name,
                  })),
                },
              ]
            : []),
        ]}
        values={{
          search,
          expiryFilter: expiryFilter === "all" ? "" : expiryFilter,
          branchFilter,
        }}
        onChange={(key, value) => {
          if (key === "search") setSearch(value);
          if (key === "expiryFilter")
            setExpiryFilter((value || "all") as ExpiryFilter);
          if (key === "branchFilter") setBranchFilter(value);
        }}
        onClear={() => {
          setSearch("");
          setExpiryFilter("all");
          setBranchFilter("");
        }}
      />

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/30 dark:text-rose-300"
        >
          {error}
        </p>
      )}
      <div className="overflow-auto rounded-2xl border border-amber-200 bg-white shadow-sm dark:border-amber-900 dark:bg-slate-900">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-amber-50 text-xs uppercase text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <tr>
              {showBranchFilter && <th className="p-4">Branch</th>}
              <th className="p-4">Product</th>
              <th className="p-4">Batch</th>
              <th className="p-4">Expiry date</th>
              <th className="p-4">Stock</th>
              <th className="p-4">Status</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((product) => {
              const remaining = daysUntilExpiry(product.expiry_date, today);
              const expired = remaining !== null && remaining < 0;
              const soon =
                remaining !== null && remaining >= 0 && remaining <= SOON_DAYS;
              return (
                <tr
                  key={product.id}
                  className="border-t border-amber-100 dark:border-slate-800"
                >
                  {showBranchFilter && (
                    <td className="p-4">
                      {product.store_name ||
                        branches.find(
                          (branch) => branch.id === product.store_id,
                        )?.name ||
                        "—"}
                    </td>
                  )}
                  <td className="p-4 font-semibold">
                    {product.name}
                    <small className="block font-normal text-slate-500">
                      {product.company || product.barcode}
                    </small>
                  </td>
                  <td className="p-4">{product.batch || "—"}</td>
                  <td className="p-4">{product.expiry_date || "—"}</td>
                  <td
                    className={`p-4 font-semibold ${expired && product.stock > 0 ? "text-rose-600" : ""}`}
                  >
                    {product.stock}
                  </td>
                  <td className="p-4">
                    {!product.expiry_date ? (
                      <span className="text-slate-500">No date recorded</span>
                    ) : expired ? (
                      <span className="font-semibold text-rose-600">
                        Expired
                        {product.stock > 0 ? " · in stock" : " · no stock"}
                      </span>
                    ) : soon ? (
                      <span className="font-semibold text-amber-600">
                        Expires in {remaining} days
                      </span>
                    ) : (
                      <span className="text-emerald-700 dark:text-emerald-400">
                        In date
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
            {!isLoading && !rows.length && (
              <tr>
                <td
                  colSpan={showBranchFilter ? 6 : 5}
                  className="p-6 text-center text-slate-500"
                >
                  No products match these filters.
                </td>
              </tr>
            )}
            {isLoading && (
              <tr>
                <td
                  colSpan={showBranchFilter ? 6 : 5}
                  className="p-6 text-center text-slate-500"
                >
                  Loading expiry records...
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {rows.length > 0 && pagination}
    </div>
  );
}
