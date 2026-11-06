"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3, Bell, Building2, ChevronDown, FileText, LayoutDashboard, LogOut, Menu, Moon, Package, Settings, ShoppingCart, Sparkles, Sun, X, History, ClipboardList } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useApp } from "@/components/app-provider";

const navigation = [
  ["Dashboard", LayoutDashboard, "/dashboard"],
  ["Billing", ShoppingCart, "/billing"],
  ["Products", Package, "/products"],
  ["Invoice history", FileText, "/invoices"],
  ["Customer history", History, "/customers"],
  ["Stock movements", Package, "/stock-movements"],
  ["Audit log", ClipboardList, "/audit-log"],
  ["Settings", Settings, "/settings"],
] as const;

const billingNavigation = [
  ["Dashboard", LayoutDashboard, "/dashboard"],
  ["Billing", ShoppingCart, "/billing"],
  ["Products", Package, "/products"],
  ["Invoice history", FileText, "/invoices"],
] as const;

const adminNavigation = [
  ["Admin dashboard", BarChart3, "/admin/dashboard"],
  ["Branches", Building2, "/admin/branches"],
  ["Products", Package, "/admin/products"],
  ["Invoices", FileText, "/admin/invoices"],
  ["Customer history", History, "/customers"],
  ["Reports", BarChart3, "/admin/reports"],
  ["Users", Settings, "/admin/users"],
  ["Stock movements", Package, "/stock-movements"],
  ["Audit log", ClipboardList, "/audit-log"],
  ["Settings", Settings, "/admin/settings"],
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const { loggedIn, loading, profile, branches, refresh, switchBranch, signOut } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const [dark, setDark] = useState(false);
  const [mobile, setMobile] = useState(false);
  const section = pathname.startsWith("/admin/branch/")
    ? "Branch overview"
    : pathname.startsWith("/admin/")
      ? adminNavigation.find(([, , href]) => href === pathname)?.[0] || "Admin dashboard"
      : navigation.find(([, , href]) => href === pathname)?.[0] || "Dashboard";

  useEffect(() => {
    if (loading) return;
    if (!loggedIn && pathname !== "/sign-in") {
      router.replace("/sign-in");
    } else if (loggedIn && profile && (pathname === "/" || pathname === "/sign-in")) {
      router.replace(profile.role === "admin" ? "/admin/dashboard" : "/dashboard");
    }
  }, [loading, loggedIn, pathname, profile, router]);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem("med-more-theme");
    if (savedTheme === "dark") {
      setDark(true);
    } else if (savedTheme === "light") {
      setDark(false);
    } else {
      setDark(window.matchMedia("(prefers-color-scheme: dark)").matches);
    }
  }, []);

  function toggleTheme() {
    const nextDark = !dark;
    setDark(nextDark);
    window.localStorage.setItem("med-more-theme", nextDark ? "dark" : "light");
  }

  const visibleNavigation = profile?.role === "admin"
    ? adminNavigation
    : profile?.role === "billing"
      ? billingNavigation
      : navigation;

  if (pathname === "/sign-in") return <>{children}</>;

  return (
    <div className={dark ? "dark" : ""}>
      <div className="min-h-screen bg-slate-50 text-slate-800 dark:bg-black dark:text-slate-100">
        <aside className={`fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r bg-white px-3 py-5 shadow-xl shadow-slate-200/40 transition-transform dark:border-slate-800 dark:bg-black dark:shadow-black/20 ${mobile ? "translate-x-0" : "-translate-x-full md:translate-x-0"}`}>
          <div className="flex items-center gap-3 px-2">
            <div className={`grid h-11 w-11 place-items-center rounded-2xl text-white shadow-lg ${profile?.role === "admin" ? "bg-gradient-to-br from-slate-800 to-black shadow-black/30" : "bg-gradient-to-br from-blue-600 to-indigo-600 shadow-blue-500/25"}`}><Sparkles size={21} /></div>
            <div className="min-w-0">
              <b className="block tracking-tight">Sree Rama Medical & Fancy Stores</b>
              <p className="text-xs text-slate-500">{profile?.role === "admin" ? "Admin console" : "Retail operations"}</p>
            </div>
            <button className="ml-auto rounded-lg p-2 text-slate-500 hover:bg-slate-100 md:hidden dark:hover:bg-slate-800" onClick={() => setMobile(false)}><X size={20} /></button>
          </div>
          {profile?.role !== "admin" && (
            <div className="mt-7 rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 to-indigo-50 p-3 dark:border-slate-800 dark:from-slate-950 dark:to-black">
              <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-300">Store</p>
              <div className="mt-2 flex items-center gap-2">
                <div className="grid h-8 w-8 place-items-center rounded-lg bg-white text-blue-600 shadow-sm dark:bg-slate-900"><Package size={16} /></div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{profile?.store_name || "Your store"}</p>
                  <p className="text-[11px] text-slate-500">{profile?.role === "owner" ? "Owner access" : "Billing access"}</p>
                </div>
              </div>
              {profile?.role === "owner" && branches.length > 1 && (
                <span className="relative mt-3 block">
                  <select
                    value={profile.active_store_id}
                    onChange={(event) => {
                      void switchBranch(event.target.value).catch((error: Error) => alert(error.message));
                    }}
                    className="w-full appearance-none rounded-lg border border-blue-200 bg-white px-2.5 py-2 pr-8 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-black dark:text-slate-200"
                    aria-label="Switch branch"
                  >
                    {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                  </select>
                  <ChevronDown size={15} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-blue-500" />
                </span>
              )}
            </div>
          )}
          <p className="mb-2 mt-7 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">{profile?.role === "admin" ? "Admin tools" : "Workspace"}</p>
          <nav className="space-y-1">
            {visibleNavigation.map(([label, Icon, href]) => (
              <Link
                key={label}
                href={href}
                onClick={() => setMobile(false)}
                className={`group flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-all hover:translate-x-0.5 hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-slate-900 ${section === label || (profile?.role === "admin" && section === "Branch overview" && label === "Admin dashboard") ? "bg-blue-600 text-white shadow-md shadow-blue-500/20 hover:bg-blue-600 dark:bg-black dark:text-white dark:shadow-black/40 dark:hover:bg-black" : "text-slate-600 dark:text-slate-400"}`}
              >
                <Icon size={18} className={section === label || (profile?.role === "admin" && section === "Branch overview" && label === "Admin dashboard") ? "text-white" : "text-slate-400 transition-colors group-hover:text-blue-500"} /> {label}
              </Link>
            ))}
          </nav>
          <div className="mt-auto border-t pt-4 dark:border-slate-800">
            <div className="mb-3 flex items-center gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
              <div className="grid h-9 w-9 place-items-center rounded-full bg-blue-100 text-sm font-bold text-blue-700 dark:bg-blue-900 dark:text-blue-200">{(profile?.display_name || "S").slice(0, 1).toUpperCase()}</div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold">{profile?.display_name || "Store user"}</p>
                <p className="text-[11px] capitalize text-slate-500">{profile?.role === "admin" ? "Administrator" : `${profile?.role || "demo"} account`}</p>
              </div>
            </div>
            <button onClick={() => void signOut()} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"><LogOut size={15} /> Sign out</button>
          </div>
        </aside>
        <main className="md:pl-64">
          <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b bg-white/90 px-5 backdrop-blur dark:border-slate-800 dark:bg-black/90">
            <button className="md:hidden" onClick={() => setMobile(true)}><Menu size={22} /></button>
            <div className="hidden text-sm text-slate-400 sm:block">Med & More / <b>{section}</b></div>
            <div className="flex items-center gap-3">
              <button
                onClick={toggleTheme}
                className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-blue-300"
                aria-label={`Switch to ${dark ? "light" : "dark"} theme`}
                title={`Switch to ${dark ? "light" : "dark"} theme`}
              >
                {dark ? <Sun size={17} /> : <Moon size={17} />}
              </button>
              <Bell size={18} className="text-slate-500" />
            </div>
          </header>
          <div className={`mx-auto max-w-[1500px] p-5 md:p-8 ${!loggedIn || loading ? "invisible" : ""}`}>
            {children}
          </div>
        </main>
        {loading && (
          <div className="fixed inset-0 z-40 grid place-items-center bg-slate-50 p-5 dark:bg-slate-950">
            <p className="text-slate-500">Loading your store...</p>
          </div>
        )}
      </div>
    </div>
  );
}
