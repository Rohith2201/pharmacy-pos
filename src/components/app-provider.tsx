"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import {
  Branch,
  BranchSummary,
  demoProducts,
  Invoice,
  PaymentSummary,
  Product,
  Profile,
  Summary,
} from "@/components/shared";

export type AppNotificationType = "loading" | "success" | "error" | "info";
export type NewAppNotification = {
  type: AppNotificationType;
  title: string;
  message?: string;
};
export type AppNotification = NewAppNotification & { id: string };

type AppContextValue = {
  client: ReturnType<typeof createSupabaseBrowserClient>;
  loggedIn: boolean;
  loading: boolean;
  allBranches: boolean;
  profile: Profile | null;
  branches: Branch[];
  products: Product[];
  invoices: Invoice[];
  summary: Summary;
  branchSummaries: BranchSummary[];
  paymentSummary: PaymentSummary[];
  notifications: AppNotification[];
  notify: (notification: NewAppNotification) => string;
  updateNotification: (id: string, notification: NewAppNotification) => void;
  dismissNotification: (id: string) => void;
  refresh: () => Promise<void>;
  switchBranch: (storeId: string) => Promise<void>;
  setAllBranchesView: (showAllBranches: boolean) => void;
  signOut: () => Promise<void>;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const [loggedIn, setLoggedIn] = useState(!client);
  const [loading, setLoading] = useState(Boolean(client));
  const [allBranches, setAllBranches] = useState(false);
  const branchScopeWasChosen = useRef(false);
  const branchScopeUserId = useRef<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [products, setProducts] = useState<Product[]>(
    client ? [] : demoProducts,
  );
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [summary, setSummary] = useState<Summary>({
    sales_total: 0,
    bill_count: 0,
    average_bill: 0,
  });
  const [branchSummaries, setBranchSummaries] = useState<BranchSummary[]>([]);
  const [paymentSummary, setPaymentSummary] = useState<PaymentSummary[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const dismissNotification = useCallback((id: string) => {
    setNotifications((current) => current.filter((notification) => notification.id !== id));
  }, []);
  const updateNotification = useCallback((id: string, notification: NewAppNotification) => {
    setNotifications((current) => current.map((item) => item.id === id ? { ...notification, id } : item));
    if (notification.type !== "loading") {
      window.setTimeout(() => dismissNotification(id), notification.type === "error" ? 6000 : 4000);
    }
  }, [dismissNotification]);
  const notify = useCallback((notification: NewAppNotification) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setNotifications((current) => [...current, { ...notification, id }].slice(-4));
    if (notification.type !== "loading") {
      window.setTimeout(() => dismissNotification(id), notification.type === "error" ? 6000 : 4000);
    }
    return id;
  }, [dismissNotification]);

  const refresh = useCallback(
    async (showAllBranches = allBranches) => {
      if (!client) return;
      const { data: auth } = await client.auth.getUser();
      if (!auth.user) {
        branchScopeUserId.current = null;
        branchScopeWasChosen.current = false;
        setAllBranches(false);
        setLoggedIn(false);
        setLoading(false);
        return;
      }
      if (branchScopeUserId.current !== auth.user.id) {
        branchScopeUserId.current = auth.user.id;
        branchScopeWasChosen.current = false;
        setAllBranches(false);
      }
      const { data: nextProfile } = await client
        .from("profiles")
        .select("store_id,active_store_id,role,display_name")
        .eq("user_id", auth.user.id)
        .single();
      if (!nextProfile) {
        setLoading(false);
        setLoggedIn(true);
        return;
      }
      const activeStoreId = nextProfile.active_store_id || nextProfile.store_id;
      const { data: store } = await client
        .from("stores")
        .select("name")
        .eq("id", activeStoreId)
        .single();
      const { data: branchAccess } =
        nextProfile.role === "owner"
          ? await client
              .from("owner_store_access")
              .select("store_id,stores(name)")
              .eq("user_id", auth.user.id)
          : { data: [] };
      const nextBranches =
        nextProfile.role === "admin"
          ? (
              (await client.from("stores").select("id,name").order("name"))
                .data || []
            ).map((item) => ({ id: item.id, name: item.name }))
          : (branchAccess || []).map((item) => ({
              id: item.store_id,
              name:
                (Array.isArray(item.stores) ? item.stores[0] : item.stores)
                  ?.name || "Unnamed branch",
            }));
      setBranches(nextBranches);
      setProfile({
        ...nextProfile,
        store_id: activeStoreId,
        active_store_id: activeStoreId,
        store_name: store?.name || null,
      });
      const allBranchOwner =
        nextProfile.role === "owner" &&
        nextBranches.length > 1 &&
        (showAllBranches || !branchScopeWasChosen.current);
      const storeIds = allBranchOwner
        ? nextBranches.map((branch) => branch.id)
        : [activeStoreId];
      const fromDate = new Date();
      fromDate.setDate(fromDate.getDate() - 29);
      const fromDateKey = fromDate.toISOString().slice(0, 10);
      const toDateKey = new Date().toISOString().slice(0, 10);
      const productsQuery = client
        .from("products")
        .select("*")
        .eq("active", true)
        .order("name");
      const invoicesQuery = client
        .from("invoices")
        .select(
          allBranchOwner
            ? "id,invoice_no,customer_name,prescribed_by,address,total,payment_mode,status,created_at,store_id"
            : "id,invoice_no,customer_name,prescribed_by,address,total,payment_mode,status,created_at,store_id",
        )
        .order("created_at", { ascending: false })
        .limit(allBranchOwner ? 250 : 50);
      if (allBranchOwner) {
        productsQuery.in("store_id", storeIds);
        invoicesQuery.in("store_id", storeIds);
      } else {
        productsQuery.eq("store_id", activeStoreId);
        invoicesQuery.eq("store_id", activeStoreId);
      }
      const [{ data: nextProducts }, { data: nextInvoices }] =
        await Promise.all([productsQuery, invoicesQuery]);
      const branchNames = new Map(
        nextBranches.map((branch) => [branch.id, branch.name]),
      );
      const mappedProducts = (nextProducts || []).map((product) => ({
        ...product,
        store_name: allBranchOwner
          ? branchNames.get(product.store_id) || "Unknown branch"
          : store?.name || "Unknown branch",
      })) as Product[];
      const mappedInvoices = (nextInvoices || []).map((invoice) => ({
        ...invoice,
        store_name: allBranchOwner
          ? branchNames.get(invoice.store_id) || "Unknown branch"
          : store?.name || "Unknown branch",
      })) as Invoice[];
      setProducts(mappedProducts);
      setInvoices(mappedInvoices);
      if (allBranchOwner) {
        const [{ data: branchSummaries }, { data: branchPayments }] =
          await Promise.all([
            client.rpc("owner_store_summaries", {
              from_date: fromDateKey,
              to_date: toDateKey,
            }),
            client.rpc("owner_payment_summary", {
              from_date: fromDateKey,
              to_date: toDateKey,
            }),
          ]);
        const summaryRows = (branchSummaries || []) as BranchSummary[];
        const totals = summaryRows.reduce<{
          sales_total: number;
          gross_sales: number;
          returns_total: number;
          returns_count: number;
          bill_count: number;
        }>(
          (sum, branch) => ({
            sales_total: sum.sales_total + Number(branch.sales_total || 0),
            gross_sales:
              sum.gross_sales +
              Number(branch.gross_sales ?? branch.sales_total ?? 0),
            returns_total: sum.returns_total + Number(branch.returns_total || 0),
            returns_count: sum.returns_count + Number(branch.returns_count || 0),
            bill_count: sum.bill_count + Number(branch.bill_count || 0),
          }),
          {
            sales_total: 0,
            gross_sales: 0,
            returns_total: 0,
            returns_count: 0,
            bill_count: 0,
          },
        );
        setSummary({
          ...totals,
          average_bill: totals.bill_count
            ? totals.sales_total / totals.bill_count
            : 0,
        });
        setBranchSummaries(summaryRows);
        setPaymentSummary((branchPayments || []) as PaymentSummary[]);
      } else {
        const [{ data: nextSummary }, { data: nextPaymentSummary }] =
          await Promise.all([
            client.rpc("sales_summary", {
              from_date: fromDateKey,
              to_date: toDateKey,
            }),
            client.rpc("payment_summary", {
              from_date: fromDateKey,
              to_date: toDateKey,
            }),
          ]);
        setSummary(
          nextSummary?.[0] || {
            sales_total: 0,
            gross_sales: 0,
            returns_total: 0,
            returns_count: 0,
            bill_count: 0,
            average_bill: 0,
          },
        );
        setBranchSummaries([]);
        setPaymentSummary((nextPaymentSummary || []) as PaymentSummary[]);
      }
      setAllBranches(allBranchOwner);
      setLoggedIn(true);
      setLoading(false);
    },
    [client, allBranches],
  );

  const switchBranch = useCallback(
    async (storeId: string) => {
      if (!client) return;
      const { error } = await client.rpc("switch_store", {
        target_store_id: storeId,
      });
      if (error) throw new Error(error.message);
      branchScopeWasChosen.current = true;
      setAllBranches(false);
      setLoading(true);
      await refresh(false);
    },
    [client, refresh],
  );

  const setAllBranchesView = useCallback(
    (showAllBranches: boolean) => {
      if (profile?.role !== "owner") return;
      branchScopeWasChosen.current = true;
      setLoading(true);
      setAllBranches(showAllBranches);
    },
    [profile?.role],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    if (!client) return () => window.clearTimeout(timer);
    const { data } = client.auth.onAuthStateChange(() => void refresh());
    return () => {
      window.clearTimeout(timer);
      data.subscription.unsubscribe();
    };
  }, [client, refresh]);

  const value = useMemo(
    () => ({
      client,
      loggedIn,
      loading,
      allBranches,
      profile,
      branches,
      products,
      invoices,
      summary,
      branchSummaries,
      paymentSummary,
      notifications,
      notify,
      updateNotification,
      dismissNotification,
      refresh,
      switchBranch,
      setAllBranchesView,
      signOut: async () => {
        if (client) await client.auth.signOut();
        setLoggedIn(false);
      },
    }),
    [
      client,
      loggedIn,
      loading,
      allBranches,
      profile,
      branches,
      products,
      invoices,
      summary,
      branchSummaries,
      paymentSummary,
      notifications,
      notify,
      updateNotification,
      dismissNotification,
      refresh,
      switchBranch,
      setAllBranchesView,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside AppProvider");
  return value;
}
