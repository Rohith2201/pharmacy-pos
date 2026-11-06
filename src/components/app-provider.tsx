"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { Branch, demoProducts, Invoice, PaymentSummary, Product, Profile, Summary } from "@/components/shared";

type AppContextValue = {
  client: ReturnType<typeof createSupabaseBrowserClient>;
  loggedIn: boolean;
  loading: boolean;
  profile: Profile | null;
  branches: Branch[];
  products: Product[];
  invoices: Invoice[];
  summary: Summary;
  paymentSummary: PaymentSummary[];
  refresh: () => Promise<void>;
  switchBranch: (storeId: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const [loggedIn, setLoggedIn] = useState(!client);
  const [loading, setLoading] = useState(Boolean(client));
  const [profile, setProfile] = useState<Profile | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [products, setProducts] = useState<Product[]>(client ? [] : demoProducts);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [summary, setSummary] = useState<Summary>({ sales_total: 0, bill_count: 0, average_bill: 0 });
  const [paymentSummary, setPaymentSummary] = useState<PaymentSummary[]>([]);

  const refresh = useCallback(async () => {
    if (!client) return;
    const { data: auth } = await client.auth.getUser();
    if (!auth.user) {
      setLoggedIn(false);
      setLoading(false);
      return;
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
    const { data: branchAccess } = nextProfile.role === "owner"
      ? await client.from("owner_store_access").select("store_id,stores(name)").eq("user_id", auth.user.id)
      : { data: [] };
    const nextBranches = nextProfile.role === "admin"
      ? ((await client.from("stores").select("id,name").order("name")).data || []).map((item) => ({ id: item.id, name: item.name }))
      : (branchAccess || []).map((item) => ({
          id: item.store_id,
          name: (Array.isArray(item.stores) ? item.stores[0] : item.stores)?.name || "Unnamed branch",
        }));
    setBranches(nextBranches);
    setProfile({ ...nextProfile, store_id: activeStoreId, active_store_id: activeStoreId, store_name: store?.name || null });
    const storeId = activeStoreId;
    const [{ data: nextProducts }, { data: nextInvoices }, { data: nextSummary }, { data: nextPaymentSummary }] = await Promise.all([
      client.from("products").select("*").eq("store_id", storeId).eq("active", true).order("name"),
      client.from("invoices").select("id,invoice_no,customer_name,prescribed_by,address,total,payment_mode,status,created_at").eq("store_id", storeId).order("created_at", { ascending: false }).limit(50),
      client.rpc("sales_summary", {
        from_date: new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().slice(0, 10),
        to_date: new Date().toISOString().slice(0, 10),
      }),
      client.rpc("payment_summary", {
        from_date: new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().slice(0, 10),
        to_date: new Date().toISOString().slice(0, 10),
      }),
    ]);
    setProducts(nextProducts || []);
    setInvoices(nextInvoices || []);
    setSummary(nextSummary?.[0] || { sales_total: 0, bill_count: 0, average_bill: 0 });
    setPaymentSummary((nextPaymentSummary || []) as PaymentSummary[]);
    setLoggedIn(true);
    setLoading(false);
  }, [client]);

  const switchBranch = useCallback(async (storeId: string) => {
    if (!client) return;
    const { error } = await client.rpc("switch_store", { target_store_id: storeId });
    if (error) throw new Error(error.message);
    setLoading(true);
    await refresh();
  }, [client, refresh]);

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    if (!client) return () => window.clearTimeout(timer);
    const { data } = client.auth.onAuthStateChange(() => void refresh());
    return () => {
      window.clearTimeout(timer);
      data.subscription.unsubscribe();
    };
  }, [client, refresh]);

  const value = useMemo(() => ({
    client, loggedIn, loading, profile, branches, products, invoices, summary, paymentSummary, refresh, switchBranch,
    signOut: async () => {
      if (client) await client.auth.signOut();
      setLoggedIn(false);
    },
  }), [client, loggedIn, loading, profile, branches, products, invoices, summary, paymentSummary, refresh, switchBranch]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside AppProvider");
  return value;
}
