"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Building2,
  CalendarClock,
  ChevronDown,
  FileBarChart,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  Settings,
  ShoppingCart,
  Sparkles,
  Sun,
  X,
  History,
  ClipboardList,
  Users as UsersIcon,
  FileX2,
  Stethoscope,
  ShieldCheck,
  Truck,
  RotateCcw,
  CreditCard,
  Settings2,
  CalendarCheck,
  FileDown,
  MessageSquareText,
  CheckCircle2,
  CircleAlert,
  Info,
  LoaderCircle,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useApp, type AppNotification } from "@/components/app-provider";

const navigation = [
  ["Dashboard", LayoutDashboard, "/dashboard"],
  ["Billing", ShoppingCart, "/billing"],
  ["Products", Package, "/products"],
  ["Expiry tracking", CalendarClock, "/expiry-tracking"],
  ["Reorder & POs", Truck, "/reorder"],
  ["Product performance", FileBarChart, "/product-performance"],
  ["Doctor performance", Stethoscope, "/doctor"],
  ["Analytics", BarChart3, "/analytics"],
  ["Invoice history", FileText, "/invoices"],
  ["Customer history", History, "/customers"],
  ["Stock movements", Package, "/stock-movements"],
  ["Register close", CalendarCheck, "/register-close"],
  ["Audit log", ClipboardList, "/audit-log"],
  ["Cancellations", FileX2, "/cancellations"],
  ["Sales returns", RotateCcw, "/returns"],
  ["Store credits", CreditCard, "/store-credits"],
  ["Store credit policy", Settings2, "/settings/store-credits"],
  ["Schedule H / H1 register", ShieldCheck, "/schedule-h"],
  ["Settings", Settings, "/settings"],
  ["Data export", FileDown, "/settings/data"],
  ["SMS delivery", MessageSquareText, "/sms-log"],
] as const;

const billingNavigation = [
  ["Dashboard", LayoutDashboard, "/dashboard"],
  ["Billing", ShoppingCart, "/billing"],
  ["Products", Package, "/products"],
  ["Expiry tracking", CalendarClock, "/expiry-tracking"],
  ["Invoice history", FileText, "/invoices"],
  ["Sales returns", RotateCcw, "/returns"],
  ["Register close", CalendarCheck, "/register-close"],
  ["Store credits", CreditCard, "/store-credits"],
] as const;

const ownerNavigation = [...navigation, ["Team", UsersIcon, "/team"]] as const;
const ALL_BRANCHES = "__all_branches__";

function NotificationViewport({
  notifications,
  onDismiss,
}: {
  notifications: AppNotification[];
  onDismiss: (id: string) => void;
}) {
  if (!notifications.length) return null;
  return (
    <div aria-live="polite" aria-relevant="additions text" className="pointer-events-none fixed bottom-4 right-4 z-[60] flex max-h-[calc(100dvh-2rem)] w-96 max-w-[calc(100vw-2rem)] flex-col gap-2 overflow-y-auto">
      {notifications.map((notification) => {
        const Icon = notification.type === "loading" ? LoaderCircle
          : notification.type === "success" ? CheckCircle2
            : notification.type === "error" ? CircleAlert : Info;
        const color = notification.type === "success" ? "text-emerald-600 dark:text-emerald-400"
          : notification.type === "error" ? "text-rose-600 dark:text-rose-400"
            : notification.type === "loading" ? "text-blue-600 dark:text-blue-400" : "text-slate-500";
        return (
          <div key={notification.id} role={notification.type === "error" ? "alert" : "status"} className="pointer-events-auto flex items-start gap-3 rounded-xl bg-white p-4 shadow-xl ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
            <Icon size={19} className={`mt-0.5 shrink-0 ${color} ${notification.type === "loading" ? "animate-spin" : ""}`} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{notification.title}</p>
              {notification.message && <p className="mt-0.5 break-words text-xs text-slate-600 dark:text-slate-300">{notification.message}</p>}
            </div>
            {notification.type !== "loading" && <button type="button" aria-label="Dismiss notification" onClick={() => onDismiss(notification.id)} className="-mr-1 -mt-1 rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={15} /></button>}
          </div>
        );
      })}
    </div>
  );
}

const adminNavigation = [
  ["Admin dashboard", BarChart3, "/admin/dashboard"],
  ["Branches", Building2, "/admin/branches"],
  ["Products", Package, "/admin/products"],
  ["Expiry tracking", CalendarClock, "/expiry-tracking"],
  ["Reorder & POs", Truck, "/reorder"],
  ["Product performance", FileBarChart, "/product-performance"],
  ["Doctor performance", Stethoscope, "/doctor"],
  ["Analytics", BarChart3, "/analytics"],
  ["Invoices", FileText, "/admin/invoices"],
  ["Customer history", History, "/customers"],
  ["Reports", BarChart3, "/admin/reports"],
  ["Users", Settings, "/admin/users"],
  ["Stock movements", Package, "/stock-movements"],
  ["Register close", CalendarCheck, "/register-close"],
  ["Audit log", ClipboardList, "/audit-log"],
  ["Cancellations", FileX2, "/admin/cancellations"],
  ["Sales returns", RotateCcw, "/returns"],
  ["Store credits", CreditCard, "/store-credits"],
  ["Store credit policy", Settings2, "/settings/store-credits"],
  ["Schedule H / H1 register", ShieldCheck, "/schedule-h"],
  ["Settings", Settings, "/admin/settings"],
  ["Data export", FileDown, "/settings/data"],
  ["SMS delivery", MessageSquareText, "/sms-log"],
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    loggedIn,
    loading,
    profile,
    branches,
    allBranches,
    notifications,
    dismissNotification,
    switchBranch,
    setAllBranchesView,
    signOut,
  } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const [dark, setDark] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [openNavigationGroup, setOpenNavigationGroup] = useState("");
  const [mounted, setMounted] = useState(false);
  const shellProfile = mounted ? profile : null;
  const section = pathname.startsWith("/admin/branch/")
    ? "Branch overview"
    : pathname.startsWith("/settings/store-credits")
      ? "Store credit policy"
      : pathname.startsWith("/doctor") || pathname.startsWith("/doctors")
        ? "Doctor performance"
        : pathname.startsWith("/admin/")
          ? adminNavigation.find(([, , href]) => href === pathname)?.[0] ||
            "Admin dashboard"
          : (shellProfile?.role === "owner"
              ? ownerNavigation
              : navigation
            ).find(([, , href]) => href === pathname)?.[0] || "Dashboard";

  useEffect(() => {
    if (loading) return;
    const publicAuthRoute =
      pathname === "/sign-in" ||
      pathname === "/forgot-password" ||
      pathname === "/reset-password";
    if (!loggedIn && pathname !== "/" && !publicAuthRoute) {
      router.replace("/sign-in");
    } else if (
      loggedIn &&
      profile &&
      (pathname === "/" || pathname === "/sign-in")
    ) {
      router.replace(
        profile.role === "admin" ? "/admin/dashboard" : "/dashboard",
      );
    }
  }, [loading, loggedIn, pathname, profile, router]);

  useEffect(() => {
    void Promise.resolve().then(() => {
      setMounted(true);
      const savedTheme = window.localStorage.getItem("med-more-theme");
      if (savedTheme === "dark") {
        setDark(true);
      } else if (savedTheme === "light") {
        setDark(false);
      } else {
        setDark(window.matchMedia("(prefers-color-scheme: dark)").matches);
      }
    });
  }, []);

  function toggleTheme() {
    const nextDark = !dark;
    setDark(nextDark);
    window.localStorage.setItem("med-more-theme", nextDark ? "dark" : "light");
  }

  const visibleNavigation =
    shellProfile?.role === "admin"
      ? adminNavigation
      : shellProfile?.role === "billing"
        ? billingNavigation
        : ownerNavigation;
  const primaryRoutes =
    shellProfile?.role === "admin"
      ? ["/admin/dashboard"]
      : ["/dashboard", "/billing"];
  const primaryNavigation = visibleNavigation.filter(([, , href]) =>
    primaryRoutes.includes(href),
  );
  const navigationGroups = [
    {
      label: "Inventory",
      routes: [
        "/products",
        "/admin/products",
        "/expiry-tracking",
        "/reorder",
        "/stock-movements",
      ],
    },
    {
      label: "Performance",
      routes: [
        "/product-performance",
        "/doctor",
        "/doctors",
        "/doctor-performance",
        "/admin/doctor-performance",
      ],
    },
    {
      label: "Analytics",
      routes: ["/analytics", "/admin/reports"],
    },
    {
      label: "Records",
      routes: [
        "/invoices",
        "/admin/invoices",
        "/customers",
        "/register-close",
        "/returns",
        "/store-credits",
        "/sms-log",
        "/audit-log",
        "/cancellations",
        "/admin/cancellations",
        "/schedule-h",
      ],
    },
    {
      label: "Management",
      routes: [
        "/admin/branches",
        "/admin/users",
        "/team",
        "/settings",
        "/settings/store-credits",
        "/settings/data",
        "/admin/settings",
      ],
    },
  ]
    .map(({ label, routes }) => ({
      label,
      items: visibleNavigation.filter(([, , href]) => routes.includes(href)),
    }))
    .filter((group) => group.items.length > 0);
  const activeNavigationGroup = pathname.startsWith("/admin/branch/")
    ? "Management"
    : navigationGroups.find((group) =>
        group.items.some(([, , href]) => href === pathname),
      )?.label || "";

  useEffect(() => {
    void Promise.resolve().then(() => {
      setOpenNavigationGroup(activeNavigationGroup);
    });
  }, [activeNavigationGroup]);

  if (
    pathname === "/" ||
    pathname === "/sign-in" ||
    pathname === "/forgot-password" ||
    pathname === "/reset-password"
  )
    return <>{children}</>;

  return (
    <div className={dark ? "dark" : ""}>
      <div className="min-h-screen bg-slate-50 text-slate-800 dark:bg-black dark:text-slate-100">
        <aside
          className={`fixed inset-y-0 left-0 z-30 flex h-dvh max-h-dvh w-64 flex-col overflow-hidden border-r bg-white px-3 py-5 shadow-xl shadow-slate-200/40 transition-transform dark:border-slate-800 dark:bg-black dark:shadow-black/20 ${mobile ? "translate-x-0" : "-translate-x-full md:translate-x-0"}`}
        >
          <div className="flex items-center gap-3 px-2">
            <div
              className={`grid h-11 w-11 place-items-center rounded-2xl text-white shadow-lg ${shellProfile?.role === "admin" ? "bg-gradient-to-br from-slate-800 to-black shadow-black/30" : "bg-gradient-to-br from-blue-600 to-indigo-600 shadow-blue-500/25"}`}
            >
              <Sparkles size={21} />
            </div>
            <div className="min-w-0">
              <b className="block tracking-tight">
                Sree Rama Medical & Fancy Stores
              </b>
              <p className="text-xs text-slate-500">
                {shellProfile?.role === "admin"
                  ? "Admin console"
                  : "Retail operations"}
              </p>
            </div>
            <button
              className="ml-auto rounded-lg p-2 text-slate-500 hover:bg-slate-100 md:hidden dark:hover:bg-slate-800"
              onClick={() => setMobile(false)}
            >
              <X size={20} />
            </button>
          </div>
          {shellProfile?.role !== "admin" && (
            <div className="mt-7 rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 to-indigo-50 p-3 dark:border-slate-800 dark:from-slate-950 dark:to-black">
              <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-300">
                Store
              </p>
              <div className="mt-2 flex items-center gap-2">
                <div className="grid h-8 w-8 place-items-center rounded-lg bg-white text-blue-600 shadow-sm dark:bg-slate-900">
                  <Package size={16} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {shellProfile?.store_name || "Your store"}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {shellProfile?.role === "owner"
                      ? "Owner access"
                      : "Billing access"}
                  </p>
                </div>
              </div>
              {shellProfile?.role === "owner" && branches.length > 1 && (
                <span className="relative mt-3 block">
                  <select
                    value={
                      allBranches ? ALL_BRANCHES : shellProfile.active_store_id
                    }
                    onChange={(event) => {
                      const selected = event.target.value;
                      if (selected === ALL_BRANCHES) {
                        setAllBranchesView(true);
                        setMobile(false);
                        return;
                      }
                      void switchBranch(selected).catch((error: Error) =>
                        alert(error.message),
                      );
                    }}
                    className="w-full appearance-none rounded-lg border border-blue-200 bg-white px-2.5 py-2 pr-8 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-black dark:text-slate-200"
                    aria-label="Switch branch"
                  >
                    <option value={ALL_BRANCHES}>All branches</option>
                    {branches.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={15}
                    className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-blue-500"
                  />
                </span>
              )}
            </div>
          )}
          <p className="mb-2 mt-7 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {shellProfile?.role === "admin" ? "Admin tools" : "Workspace"}
          </p>
          <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain pb-3 pr-1">
            {primaryNavigation.map(([label, Icon, href]) => {
              const active =
                section === label ||
                (shellProfile?.role === "admin" &&
                  section === "Branch overview" &&
                  label === "Admin dashboard");
              return (
                <Link
                  key={label}
                  href={href}
                  onClick={() => setMobile(false)}
                  className={`group flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-all hover:translate-x-0.5 hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-slate-900 ${active ? "bg-blue-600 text-white shadow-md shadow-blue-500/20 hover:bg-blue-600 dark:bg-black dark:text-white dark:shadow-black/40 dark:hover:bg-black" : "text-slate-600 dark:text-slate-400"}`}
                >
                  <Icon
                    size={18}
                    className={
                      active
                        ? "text-white"
                        : "text-slate-400 transition-colors group-hover:text-blue-500"
                    }
                  />{" "}
                  {label}
                </Link>
              );
            })}
            {navigationGroups.map(({ label, items }) => {
              const isOpen = openNavigationGroup === label;
              const isActive =
                items.some(([, , href]) => href === pathname) ||
                (label === "Management" &&
                  pathname.startsWith("/admin/branch/"));
              const groupId = `sidebar-${label.toLowerCase()}-navigation`;
              return (
                <div key={label} className="pt-1">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={groupId}
                    onClick={() => setOpenNavigationGroup(isOpen ? "" : label)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-3 text-sm font-semibold transition-colors hover:bg-blue-50 dark:hover:bg-slate-900 ${isActive ? "text-blue-700 dark:text-blue-300" : "text-slate-500"}`}
                  >
                    <span>{label}</span>
                    <ChevronDown
                      size={16}
                      className={`transition-transform ${isOpen ? "rotate-180" : ""}`}
                    />
                  </button>
                  {isOpen && (
                    <div
                      id={groupId}
                      className="mt-1 space-y-1 border-l border-slate-200 pl-2 dark:border-slate-800"
                    >
                      {items.map(([itemLabel, Icon, href]) => {
                        const active = section === itemLabel;
                        return (
                          <Link
                            key={itemLabel}
                            href={href}
                            onClick={() => setMobile(false)}
                            className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-slate-900 ${active ? "bg-blue-600 text-white shadow-md shadow-blue-500/20 hover:bg-blue-600 dark:bg-black dark:text-white dark:shadow-black/40 dark:hover:bg-black" : "text-slate-600 dark:text-slate-400"}`}
                          >
                            <Icon
                              size={17}
                              className={
                                active
                                  ? "text-white"
                                  : "text-slate-400 transition-colors group-hover:text-blue-500"
                              }
                            />{" "}
                            {itemLabel}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
          <div className="mt-auto shrink-0 border-t pt-4 dark:border-slate-800">
            <div className="mb-3 flex items-center gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
              <div className="grid h-9 w-9 place-items-center rounded-full bg-blue-100 text-sm font-bold text-blue-700 dark:bg-blue-900 dark:text-blue-200">
                {(shellProfile?.display_name || "S").slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold">
                  {shellProfile?.display_name || "Store user"}
                </p>
                <p className="text-[11px] capitalize text-slate-500">
                  {shellProfile?.role === "admin"
                    ? "Administrator"
                    : `${shellProfile?.role || "demo"} account`}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={toggleTheme}
                  className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-white dark:hover:bg-slate-800"
                  aria-label={`Switch to ${dark ? "light" : "dark"} theme`}
                  title={`Switch to ${dark ? "light" : "dark"} theme`}
                >
                  {dark ? <Sun size={16} /> : <Moon size={16} />}
                </button>
              </div>
            </div>
            <button
              onClick={() => void signOut()}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
            >
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </aside>
        <main className="md:pl-64">
          <button
            aria-label="Open navigation menu"
            className="fixed left-3 top-3 z-20 rounded-lg bg-white/90 p-2 shadow md:hidden dark:bg-slate-900/90"
            onClick={() => setMobile(true)}
          >
            <Menu size={22} />
          </button>
          <div
            className={`mx-auto max-w-[1500px] p-5 md:p-8 ${!mounted || !loggedIn || loading ? "invisible" : ""}`}
          >
            {children}
          </div>
        </main>
        {mounted && loading && (
          <div className="fixed inset-0 z-40 grid place-items-center bg-slate-50 p-5 dark:bg-slate-950">
            <p className="text-slate-500">Loading your store...</p>
          </div>
        )}
        <NotificationViewport notifications={notifications} onDismiss={dismissNotification} />
      </div>
    </div>
  );
}
