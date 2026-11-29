"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  Building2,
  FileText,
  Sliders,
  Lock,
  Printer,
  Receipt,
  Volume2,
  Sun,
  Moon,
  Laptop,
  ShieldCheck,
  Check,
  Store,
  FileSpreadsheet,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { Profile } from "@/components/shared";
import { useApp } from "@/components/app-provider";
import { playScanBeep } from "@/lib/sound";

type PaperFormat = "a5" | "a4" | "thermal";
type ThemeChoice = "light" | "dark" | "system";

export function SettingsPanel({
  profile,
  onSaved,
  initialStoreId,
}: {
  profile: Profile | null;
  onSaved: () => void;
  initialStoreId?: string;
}) {
  const { branches, notify, updateNotification } = useApp();
  const client = useMemo(() => createSupabaseBrowserClient(), []);

  const isAdmin = profile?.role === "admin";
  const isOwner = profile?.role === "owner";

  // Active tab
  const [activeTab, setActiveTab] = useState<"store" | "invoice" | "preferences">("store");

  // Selected store (Admin can select any store, Owner can select among their accessible branches)
  const defaultStoreId =
    initialStoreId || profile?.active_store_id || profile?.store_id || branches[0]?.id || "";
  const [selectedStoreId, setSelectedStoreId] = useState(defaultStoreId);

  // Store & Invoice Settings State
  const [storeValues, setStoreValues] = useState({
    store_name: profile?.store_name || "Sreerama Medicals",
    address: "Main Road, Near Bus Stand, Velvadam",
    phone_number: "+91 98480 12345",
    contact_email: "contact@sreeramamedicals.com",
    gstin: "37AAAAA0000A1Z5",
    drug_licence_no: "AP-VJA-2024-DL-8910",
    max_discount_percent: "5.00",
    invoice_prefix: "INV-",
    invoice_title: "TAX INVOICE",
    invoice_footer: "Thank you for shopping with us! Get well soon.",
    terms_and_conditions:
      "Goods once sold cannot be returned without invoice. Consult registered practitioner before medicine intake.",
    paper_format: (typeof window !== "undefined"
      ? ((window.localStorage.getItem(`sreerama_paper_format_${defaultStoreId}`) ||
          window.localStorage.getItem("sreerama_paper_format")) as PaperFormat)
      : null) || ("a5" as PaperFormat),
    show_prescription_info: true,
    show_tax_breakup: true,
    show_drug_licence: true,
    show_signatory: true,
    signatory_label: "Authorized Signatory",
  });

  // User Preferences State
  const [userPrefs, setUserPrefs] = useState(() => {
    let initialTheme: ThemeChoice = "system";
    let initialPrefs = {
      auto_print_invoice: false,
      sound_alerts: true,
      compact_tables: false,
      low_stock_alerts: true,
      default_payment_mode: "Cash",
      default_date_range: "30d",
    };
    if (typeof window !== "undefined") {
      try {
        const savedTheme = window.localStorage.getItem("med-more-theme") as ThemeChoice;
        if (savedTheme) initialTheme = savedTheme;
        const savedPrefsRaw = window.localStorage.getItem("sreerama_user_prefs");
        if (savedPrefsRaw) {
          initialPrefs = { ...initialPrefs, ...JSON.parse(savedPrefsRaw) };
        }
      } catch {
        // ignore
      }
    }
    return {
      theme: initialTheme,
      ...initialPrefs,
    };
  });

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Load User Preferences from DB on mount
  useEffect(() => {
    if (!client) return;
    void client.auth.getUser().then(({ data: authData }) => {
      const user = authData?.user;
      if (!user) return;
      void client
        .from("user_preferences")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle()
        .then(({ data }) => {
          if (data) {
            setUserPrefs((prev) => ({
              ...prev,
              theme: (data.theme as ThemeChoice) || prev.theme,
              auto_print_invoice: Boolean(data.auto_print_invoice),
              sound_alerts: Boolean(data.sound_alerts),
              compact_tables: Boolean(data.compact_tables),
              low_stock_alerts: Boolean(data.low_stock_alerts),
              default_payment_mode: data.default_payment_mode || prev.default_payment_mode,
              default_date_range: data.default_date_range || prev.default_date_range,
            }));
          }
        });
    });
  }, [client]);

  // Load store settings whenever active target store changes
  const activeTargetStoreId = selectedStoreId || defaultStoreId;
  useEffect(() => {
    if (!client || !activeTargetStoreId) return;
    let active = true;

    const timeout = setTimeout(() => {
      if (active) {
        setLoading(true);
        setMessage(null);
      }
    }, 0);

    Promise.all([
      client.from("stores").select("name").eq("id", activeTargetStoreId).maybeSingle(),
      client.from("store_settings").select("*").eq("store_id", activeTargetStoreId).maybeSingle(),
    ])
      .then(([storeRes, settingsRes]) => {
        if (!active) return;
        const storeData = storeRes.data;
        const settings = settingsRes.data;

        setStoreValues((prev) => ({
          ...prev,
          store_name: storeData?.name || settings?.store_name || prev.store_name,
          address: settings?.address || prev.address,
          phone_number: settings?.phone_number ?? prev.phone_number,
          contact_email: settings?.contact_email ?? prev.contact_email,
          gstin: settings?.gstin ?? prev.gstin,
          drug_licence_no: settings?.drug_licence_no ?? prev.drug_licence_no,
          max_discount_percent: settings?.max_discount_percent !== undefined
            ? String(settings.max_discount_percent)
            : prev.max_discount_percent,
          invoice_prefix: settings?.invoice_prefix ?? prev.invoice_prefix,
          invoice_title: settings?.invoice_title ?? prev.invoice_title,
          invoice_footer: settings?.invoice_footer ?? prev.invoice_footer,
          terms_and_conditions: settings?.terms_and_conditions ?? prev.terms_and_conditions,
          paper_format:
            (settings?.paper_format as PaperFormat) ||
            (typeof window !== "undefined"
              ? ((window.localStorage.getItem(
                  `sreerama_paper_format_${activeTargetStoreId}`,
                ) ||
                  window.localStorage.getItem("sreerama_paper_format")) as PaperFormat)
              : null) ||
            prev.paper_format,
          show_prescription_info: settings?.show_prescription_info ?? prev.show_prescription_info,
          show_tax_breakup: settings?.show_tax_breakup ?? prev.show_tax_breakup,
          show_drug_licence: settings?.show_drug_licence ?? prev.show_drug_licence,
          show_signatory: settings?.show_signatory ?? prev.show_signatory,
          signatory_label: settings?.signatory_label ?? prev.signatory_label,
        }));
      })
      .catch((err) => {
        if (!active) return;
        setMessage({ type: "error", text: err.message || "Failed to load store settings." });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [client, activeTargetStoreId]);

  // Save Store Details
  async function saveStoreDetails(e: FormEvent) {
    e.preventDefault();
    if (!client || !selectedStoreId) return;
    if (!isAdmin && !isOwner) {
      setMessage({ type: "error", text: "You do not have permission to modify store settings." });
      return;
    }

    setSaving(true);
    setMessage(null);
    const notificationId = notify({ type: "loading", title: "Saving store details", message: "Updating branch settings…" });

    try {
      if (isAdmin) {
        // Admin can manage everything
        const { error: rpcError } = await client.rpc("admin_save_store_settings", {
          target_store_id: selectedStoreId,
          target_store_name: storeValues.store_name,
          target_address: storeValues.address,
          target_phone_number: storeValues.phone_number,
          target_contact_email: storeValues.contact_email,
          target_gstin: storeValues.gstin,
          target_drug_licence_no: storeValues.drug_licence_no,
          target_max_discount_percent: Number(storeValues.max_discount_percent) || 5,
          target_invoice_prefix: storeValues.invoice_prefix,
          target_invoice_title: storeValues.invoice_title,
          target_invoice_footer: storeValues.invoice_footer,
          target_terms_and_conditions: storeValues.terms_and_conditions,
          target_paper_format: storeValues.paper_format,
          target_show_prescription_info: storeValues.show_prescription_info,
          target_show_tax_breakup: storeValues.show_tax_breakup,
          target_show_drug_licence: storeValues.show_drug_licence,
          target_show_signatory: storeValues.show_signatory,
          target_signatory_label: storeValues.signatory_label,
        });

        if (rpcError) {
          // Fallback direct update
          const { error: upsertErr } = await client.from("store_settings").upsert({
            store_id: selectedStoreId,
            store_name: storeValues.store_name,
            address: storeValues.address,
            phone_number: storeValues.phone_number,
            contact_email: storeValues.contact_email,
            gstin: storeValues.gstin,
            drug_licence_no: storeValues.drug_licence_no,
            max_discount_percent: Number(storeValues.max_discount_percent) || 5,
            invoice_prefix: storeValues.invoice_prefix,
            invoice_title: storeValues.invoice_title,
            invoice_footer: storeValues.invoice_footer,
            terms_and_conditions: storeValues.terms_and_conditions,
            paper_format: storeValues.paper_format,
            show_prescription_info: storeValues.show_prescription_info,
            show_tax_breakup: storeValues.show_tax_breakup,
            show_drug_licence: storeValues.show_drug_licence,
            show_signatory: storeValues.show_signatory,
            signatory_label: storeValues.signatory_label,
          });
          if (upsertErr) throw upsertErr;

          await client
            .from("stores")
            .update({ name: storeValues.store_name })
            .eq("id", selectedStoreId);
        }
      } else {
        // Owner can manage few: address, phone_number, contact_email
        const { error: rpcError } = await client.rpc("owner_save_store_settings", {
          target_store_id: selectedStoreId,
          target_address: storeValues.address,
          target_phone_number: storeValues.phone_number,
          target_contact_email: storeValues.contact_email,
          target_invoice_footer: storeValues.invoice_footer,
          target_paper_format: storeValues.paper_format,
        });

        if (rpcError) {
          // Fallback direct update permitted fields only
          const { error: updateErr } = await client
            .from("store_settings")
            .update({
              address: storeValues.address,
              phone_number: storeValues.phone_number,
              contact_email: storeValues.contact_email,
              invoice_footer: storeValues.invoice_footer,
              paper_format: storeValues.paper_format,
            })
            .eq("store_id", selectedStoreId);
          if (updateErr) throw updateErr;
        }
      }

      setMessage(null);
      updateNotification(notificationId, { type: "success", title: "Store details saved", message: "Branch settings have been updated." });
      onSaved();
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : "Failed to save store details.";
      setMessage({ type: "error", text: errorMessage });
      updateNotification(notificationId, { type: "error", title: "Store details not saved", message: errorMessage });
    } finally {
      setSaving(false);
    }
  }

  // Save Invoice Formatting
  async function saveInvoiceFormatting(e: FormEvent) {
    e.preventDefault();
    if (!client || !selectedStoreId) return;
    if (!isAdmin && !isOwner) {
      setMessage({ type: "error", text: "You do not have permission to modify invoice settings." });
      return;
    }

    setSaving(true);
    setMessage(null);
    const notificationId = notify({ type: "loading", title: "Saving invoice settings", message: "Updating invoice formatting…" });

    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem("sreerama_paper_format", storeValues.paper_format);
        if (selectedStoreId) {
          window.localStorage.setItem(
            `sreerama_paper_format_${selectedStoreId}`,
            storeValues.paper_format,
          );
        }
      }

      if (isAdmin) {
        // Admin manages all formatting
        const { error: rpcError } = await client.rpc("admin_save_store_settings", {
          target_store_id: selectedStoreId,
          target_store_name: storeValues.store_name,
          target_address: storeValues.address,
          target_phone_number: storeValues.phone_number,
          target_contact_email: storeValues.contact_email,
          target_gstin: storeValues.gstin,
          target_drug_licence_no: storeValues.drug_licence_no,
          target_max_discount_percent: Number(storeValues.max_discount_percent) || 5,
          target_invoice_prefix: storeValues.invoice_prefix,
          target_invoice_title: storeValues.invoice_title,
          target_invoice_footer: storeValues.invoice_footer,
          target_terms_and_conditions: storeValues.terms_and_conditions,
          target_paper_format: storeValues.paper_format,
          target_show_prescription_info: storeValues.show_prescription_info,
          target_show_tax_breakup: storeValues.show_tax_breakup,
          target_show_drug_licence: storeValues.show_drug_licence,
          target_show_signatory: storeValues.show_signatory,
          target_signatory_label: storeValues.signatory_label,
        });

        if (rpcError) {
          try {
            const { error: upsertErr } = await client.from("store_settings").upsert({
              store_id: selectedStoreId,
              store_name: storeValues.store_name,
              address: storeValues.address,
              phone_number: storeValues.phone_number,
              contact_email: storeValues.contact_email,
              gstin: storeValues.gstin,
              drug_licence_no: storeValues.drug_licence_no,
              max_discount_percent: Number(storeValues.max_discount_percent) || 5,
              invoice_prefix: storeValues.invoice_prefix,
              invoice_title: storeValues.invoice_title,
              invoice_footer: storeValues.invoice_footer,
              terms_and_conditions: storeValues.terms_and_conditions,
              paper_format: storeValues.paper_format,
              show_prescription_info: storeValues.show_prescription_info,
              show_tax_breakup: storeValues.show_tax_breakup,
              show_drug_licence: storeValues.show_drug_licence,
              show_signatory: storeValues.show_signatory,
              signatory_label: storeValues.signatory_label,
            });
            if (upsertErr) throw upsertErr;
          } catch {
            // Fallback for standard columns if new columns not yet in DB
            await client.from("store_settings").upsert({
              store_id: selectedStoreId,
              store_name: storeValues.store_name,
              address: storeValues.address,
              gstin: storeValues.gstin,
              drug_licence_no: storeValues.drug_licence_no,
              invoice_footer: storeValues.invoice_footer,
              max_discount_percent: Number(storeValues.max_discount_percent) || 5,
            });
          }
        }
      } else {
        // Owner manages few: invoice_footer & paper_format
        const { error: rpcError } = await client.rpc("owner_save_store_settings", {
          target_store_id: selectedStoreId,
          target_address: storeValues.address,
          target_phone_number: storeValues.phone_number,
          target_contact_email: storeValues.contact_email,
          target_invoice_footer: storeValues.invoice_footer,
          target_paper_format: storeValues.paper_format,
        });

        if (rpcError) {
          try {
            const { error: updateErr } = await client
              .from("store_settings")
              .update({
                invoice_footer: storeValues.invoice_footer,
                paper_format: storeValues.paper_format,
              })
              .eq("store_id", selectedStoreId);
            if (updateErr) throw updateErr;
          } catch {
            await client
              .from("store_settings")
              .update({
                invoice_footer: storeValues.invoice_footer,
              })
              .eq("store_id", selectedStoreId);
          }
        }
      }

      setMessage(null);
      updateNotification(notificationId, { type: "success", title: "Invoice settings saved", message: "Invoice formatting has been updated." });
      onSaved();
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : "Failed to save invoice options.";
      setMessage({ type: "error", text: errorMessage });
      updateNotification(notificationId, { type: "error", title: "Invoice settings not saved", message: errorMessage });
    } finally {
      setSaving(false);
    }
  }

  // Save User Preferences
  async function saveUserPreferences(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    const notificationId = notify({ type: "loading", title: "Saving preferences", message: "Applying your settings…" });

    try {
      // 1. Save to localStorage immediately
      window.localStorage.setItem("sreerama_user_prefs", JSON.stringify(userPrefs));

      // Apply theme changes
      if (userPrefs.theme === "system") {
        window.localStorage.removeItem("med-more-theme");
        const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
        document.documentElement.classList.toggle("dark", prefersDark);
      } else {
        window.localStorage.setItem("med-more-theme", userPrefs.theme);
        document.documentElement.classList.toggle("dark", userPrefs.theme === "dark");
      }

      // 2. Persist to Supabase if authenticated
      if (client) {
        const { data: auth } = await client.auth.getUser();
        if (auth?.user) {
          await client.from("user_preferences").upsert({
            user_id: auth.user.id,
            theme: userPrefs.theme,
            auto_print_invoice: userPrefs.auto_print_invoice,
            sound_alerts: userPrefs.sound_alerts,
            compact_tables: userPrefs.compact_tables,
            low_stock_alerts: userPrefs.low_stock_alerts,
            default_payment_mode: userPrefs.default_payment_mode,
            default_date_range: userPrefs.default_date_range,
          });
        }
      }

      setMessage(null);
      updateNotification(notificationId, { type: "success", title: "Preferences saved", message: "Your settings have been applied." });
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : "Failed to save preferences.";
      setMessage({ type: "error", text: errorMessage });
      updateNotification(notificationId, { type: "error", title: "Preferences not saved", message: errorMessage });
    } finally {
      setSaving(false);
    }
  }

  const selectedBranchName =
    branches.find((b) => b.id === selectedStoreId)?.name ||
    storeValues.store_name ||
    "Selected Store";

  if (!isAdmin && !isOwner) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3 text-amber-600">
          <Lock size={24} />
          <h2 className="text-lg font-bold">Access Restricted</h2>
        </div>
        <p className="mt-2 text-sm text-slate-500">
          Only Store Administrators and Store Owners are permitted to access system configuration.
          Cashiers and billing staff may review their profile settings.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Role Indicator */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                isAdmin
                  ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                  : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
              }`}
            >
              {isAdmin ? <ShieldCheck size={13} /> : <Store size={13} />}
              {isAdmin ? "Admin Console: Full Management" : "Owner Console: Branch & Store Management"}
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Settings</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isAdmin
              ? "Manage all store credentials, legal compliance, invoice templates, and system defaults."
              : "Manage branch contact information, custom invoice greetings, counter paper format, and your preferences."}
          </p>
        </div>

        {/* Branch Selector */}
        {branches.length > 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <Building2 size={16} className="text-slate-400" />
            <div className="flex flex-col">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Active Branch
              </span>
              <select
                aria-label="Select Branch"
                value={selectedStoreId}
                onChange={(e) => setSelectedStoreId(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-800 outline-none dark:text-slate-100"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id} className="dark:bg-slate-900">
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Tabs Navigation */}
      <div className="flex border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => {
            setActiveTab("store");
            setMessage(null);
          }}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${
            activeTab === "store"
              ? "border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <Building2 size={16} />
          Store Details
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("invoice");
            setMessage(null);
          }}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${
            activeTab === "invoice"
              ? "border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <FileText size={16} />
          Invoice Formatting
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("preferences");
            setMessage(null);
          }}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${
            activeTab === "preferences"
              ? "border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <Sliders size={16} />
          User Preferences
        </button>
      </div>

      {/* Status Message Notification */}
      {message && (
        <div
          role="alert"
          className={`flex items-center gap-3 rounded-xl p-4 text-sm font-medium ${
            message.type === "success"
              ? "border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
          }`}
        >
          {message.type === "success" ? (
            <Check size={18} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Lock size={18} className="shrink-0 text-rose-600 dark:text-rose-400" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {/* TAB 1: STORE DETAILS */}
      {activeTab === "store" && (
        <div className="space-y-6">
          {/* Permission explanation banner */}
          <div
            className={`rounded-2xl border p-4 text-sm ${
              isAdmin
                ? "border-indigo-100 bg-indigo-50/70 text-indigo-900 dark:border-indigo-900/40 dark:bg-indigo-950/20 dark:text-indigo-200"
                : "border-amber-100 bg-amber-50/70 text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200"
            }`}
          >
            {isAdmin ? (
              <p>
                <strong>Admin Mode:</strong> You can edit all business credentials, GSTIN, Drug
                Licence, store legal names, address, and maximum discount limit for{" "}
                <span className="font-semibold underline">{selectedBranchName}</span>.
              </p>
            ) : (
              <p>
                <strong>Owner Mode:</strong> You can manage branch communication details (address,
                phone, email). Statutory credentials like GSTIN, Drug Licence, legal name, and
                corporate discount limit are locked and managed centrally by Administrator.
              </p>
            )}
          </div>

          <form
            onSubmit={saveStoreDetails}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="grid gap-5 sm:grid-cols-2">
              {/* Store Name */}
              <div className="space-y-1 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Store Legal Name
                  </label>
                  {!isAdmin && (
                    <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800">
                      <Lock size={11} /> Admin Managed
                    </span>
                  )}
                </div>
                <input
                  required
                  disabled={!isAdmin}
                  value={storeValues.store_name}
                  onChange={(e) => setStoreValues({ ...storeValues, store_name: e.target.value })}
                  placeholder="e.g. Sreerama Medicals & Fancy Stores"
                  className={`w-full rounded-xl border p-3 text-sm transition ${
                    isAdmin
                      ? "border-slate-200 bg-white text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      : "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400"
                  }`}
                />
              </div>

              {/* Branch Address */}
              <div className="space-y-1 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Branch Address
                  </label>
                  <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    Editable by Admin & Owner
                  </span>
                </div>
                <textarea
                  rows={3}
                  required
                  value={storeValues.address}
                  onChange={(e) => setStoreValues({ ...storeValues, address: e.target.value })}
                  placeholder="Street address, landmark, town, pin code"
                  className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              {/* Contact Phone Number */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Phone Number
                  </label>
                  <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    Editable
                  </span>
                </div>
                <input
                  type="tel"
                  value={storeValues.phone_number}
                  onChange={(e) => setStoreValues({ ...storeValues, phone_number: e.target.value })}
                  placeholder="+91 98480 12345"
                  className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              {/* Contact Email */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Email Address
                  </label>
                  <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    Editable
                  </span>
                </div>
                <input
                  type="email"
                  value={storeValues.contact_email}
                  onChange={(e) => setStoreValues({ ...storeValues, contact_email: e.target.value })}
                  placeholder="branch@sreeramamedicals.com"
                  className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              {/* GSTIN */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    GSTIN (Tax ID)
                  </label>
                  {!isAdmin && (
                    <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800">
                      <Lock size={11} /> Admin Managed
                    </span>
                  )}
                </div>
                <input
                  disabled={!isAdmin}
                  value={storeValues.gstin}
                  onChange={(e) => setStoreValues({ ...storeValues, gstin: e.target.value })}
                  placeholder="37AAAAA0000A1Z5"
                  className={`w-full rounded-xl border p-3 text-sm transition ${
                    isAdmin
                      ? "border-slate-200 bg-white text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      : "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400"
                  }`}
                />
              </div>

              {/* Drug Licence Number */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Drug Licence No.
                  </label>
                  {!isAdmin && (
                    <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800">
                      <Lock size={11} /> Admin Managed
                    </span>
                  )}
                </div>
                <input
                  disabled={!isAdmin}
                  value={storeValues.drug_licence_no}
                  onChange={(e) =>
                    setStoreValues({ ...storeValues, drug_licence_no: e.target.value })
                  }
                  placeholder="AP-VJA-2024-DL-8910"
                  className={`w-full rounded-xl border p-3 text-sm transition ${
                    isAdmin
                      ? "border-slate-200 bg-white text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      : "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400"
                  }`}
                />
              </div>

              {/* Maximum Discount % */}
              <div className="space-y-1 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Maximum Discount Allowed (%)
                  </label>
                  {!isAdmin && (
                    <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800">
                      <Lock size={11} /> Admin Policy Limit
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    disabled={!isAdmin}
                    value={storeValues.max_discount_percent}
                    onChange={(e) =>
                      setStoreValues({ ...storeValues, max_discount_percent: e.target.value })
                    }
                    className={`w-40 rounded-xl border p-3 text-sm transition ${
                      isAdmin
                        ? "border-slate-200 bg-white text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        : "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400"
                    }`}
                  />
                  <p className="text-xs text-slate-500">
                    Cashiers cannot apply discounts exceeding this ceiling during billing.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-8 flex justify-end">
              <button
                type="submit"
                disabled={saving || loading}
                className="flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-500/20 transition hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Store Details"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: INVOICE FORMATTING */}
      {activeTab === "invoice" && (
        <div className="space-y-6">
          {/* Permission banner */}
          <div
            className={`rounded-2xl border p-4 text-sm ${
              isAdmin
                ? "border-indigo-100 bg-indigo-50/70 text-indigo-900 dark:border-indigo-900/40 dark:bg-indigo-950/20 dark:text-indigo-200"
                : "border-amber-100 bg-amber-50/70 text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200"
            }`}
          >
            {isAdmin ? (
              <p>
                <strong>Admin Mode:</strong> You have full control over invoice numbering prefix,
                paper templates, tax layout columns, doctor details, and legal disclaimers.
              </p>
            ) : (
              <p>
                <strong>Owner Mode:</strong> You can select the printer paper size for your
                counter (A5 or POS Thermal) and customize the thank-you greeting note. Legal
                disclaimers and regulatory tax formats are controlled by Administrator.
              </p>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left: Invoice Controls Form */}
            <form
              onSubmit={saveInvoiceFormatting}
              className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7 dark:border-slate-800 dark:bg-slate-900"
            >
              {/* Paper Format Selector */}
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Paper / Printer Format
                </label>
                <p className="mt-0.5 text-xs text-slate-500">
                  Choose the invoice format suited to your checkout counter printer.
                </p>
                <div className="mt-3 grid grid-cols-3 gap-3">
                  {[
                    {
                      id: "a5" as PaperFormat,
                      label: "A5 Half-Sheet",
                      desc: "Standard pharmacy slip",
                      icon: Receipt,
                    },
                    {
                      id: "thermal" as PaperFormat,
                      label: "POS Thermal (80mm)",
                      desc: "3-inch roll receipt",
                      icon: Printer,
                    },
                    {
                      id: "a4" as PaperFormat,
                      label: "A4 Full-Sheet",
                      desc: "Detailed tax invoice",
                      icon: FileSpreadsheet,
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    const isSelected = storeValues.paper_format === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setStoreValues({ ...storeValues, paper_format: item.id });
                          if (typeof window !== "undefined") {
                            window.localStorage.setItem("sreerama_paper_format", item.id);
                            if (selectedStoreId) {
                              window.localStorage.setItem(
                                `sreerama_paper_format_${selectedStoreId}`,
                                item.id,
                              );
                            }
                          }
                        }}
                        className={`flex flex-col items-center justify-center rounded-xl border p-3 text-center transition ${
                          isSelected
                            ? "border-blue-600 bg-blue-50/60 text-blue-700 shadow-sm dark:border-blue-500 dark:bg-blue-950/30 dark:text-blue-300"
                            : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                        }`}
                      >
                        <Icon size={20} className={isSelected ? "text-blue-600" : "text-slate-400"} />
                        <span className="mt-2 text-xs font-semibold">{item.label}</span>
                        <span className="text-[10px] text-slate-500">{item.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Invoice Footer / Greeting Message */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Invoice Footer / Thank You Note
                  </label>
                  <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    Editable by Admin & Owner
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={storeValues.invoice_footer}
                  onChange={(e) =>
                    setStoreValues({ ...storeValues, invoice_footer: e.target.value })
                  }
                  placeholder="e.g. Thank you for shopping with us! Get well soon."
                  className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <p className="text-[11px] text-slate-500">
                  Appears at the bottom of customer invoices and printed receipts.
                </p>
              </div>

              {/* Invoice Prefix & Title (Admin Only) */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Invoice Prefix
                    </label>
                    {!isAdmin && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                        <Lock size={11} /> Admin only
                      </span>
                    )}
                  </div>
                  <input
                    disabled={!isAdmin}
                    value={storeValues.invoice_prefix}
                    onChange={(e) =>
                      setStoreValues({ ...storeValues, invoice_prefix: e.target.value })
                    }
                    placeholder="INV-"
                    className={`w-full rounded-xl border p-3 text-sm ${
                      isAdmin
                        ? "border-slate-200 bg-white text-slate-900 focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        : "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400"
                    }`}
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Invoice Title
                    </label>
                    {!isAdmin && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                        <Lock size={11} /> Admin only
                      </span>
                    )}
                  </div>
                  <input
                    disabled={!isAdmin}
                    value={storeValues.invoice_title}
                    onChange={(e) =>
                      setStoreValues({ ...storeValues, invoice_title: e.target.value })
                    }
                    placeholder="TAX INVOICE"
                    className={`w-full rounded-xl border p-3 text-sm ${
                      isAdmin
                        ? "border-slate-200 bg-white text-slate-900 focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        : "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400"
                    }`}
                  />
                </div>
              </div>

              {/* Legal Terms & Conditions */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Legal Terms & Return Policy
                  </label>
                  {!isAdmin && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                      <Lock size={11} /> Admin managed
                    </span>
                  )}
                </div>
                <textarea
                  rows={2}
                  disabled={!isAdmin}
                  value={storeValues.terms_and_conditions}
                  onChange={(e) =>
                    setStoreValues({ ...storeValues, terms_and_conditions: e.target.value })
                  }
                  className={`w-full rounded-xl border p-3 text-sm ${
                    isAdmin
                      ? "border-slate-200 bg-white text-slate-900 focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      : "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400"
                  }`}
                />
              </div>

              {/* Layout & Visibility Toggles */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Layout & Section Toggles
                  </h3>
                  {!isAdmin && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                      <Lock size={11} /> Admin controlled
                    </span>
                  )}
                </div>

                <div className="space-y-2 rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                  {/* Doctor & Patient Info */}
                  <label className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-slate-700 dark:text-slate-300">
                      Show Doctor Prescription & Patient Address
                    </span>
                    <input
                      type="checkbox"
                      disabled={!isAdmin}
                      checked={storeValues.show_prescription_info}
                      onChange={(e) =>
                        setStoreValues({
                          ...storeValues,
                          show_prescription_info: e.target.checked,
                        })
                      }
                      className="h-4 w-4 rounded text-blue-600 focus:ring-blue-500 disabled:opacity-50"
                    />
                  </label>

                  {/* Tax Breakdown */}
                  <label className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-slate-700 dark:text-slate-300">
                      Show Detailed Tax Breakdown (CGST / SGST columns)
                    </span>
                    <input
                      type="checkbox"
                      disabled={!isAdmin}
                      checked={storeValues.show_tax_breakup}
                      onChange={(e) =>
                        setStoreValues({ ...storeValues, show_tax_breakup: e.target.checked })
                      }
                      className="h-4 w-4 rounded text-blue-600 focus:ring-blue-500 disabled:opacity-50"
                    />
                  </label>

                  {/* Drug Licence Header */}
                  <label className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-slate-700 dark:text-slate-300">
                      Show Drug Licence Number in Header
                    </span>
                    <input
                      type="checkbox"
                      disabled={!isAdmin}
                      checked={storeValues.show_drug_licence}
                      onChange={(e) =>
                        setStoreValues({ ...storeValues, show_drug_licence: e.target.checked })
                      }
                      className="h-4 w-4 rounded text-blue-600 focus:ring-blue-500 disabled:opacity-50"
                    />
                  </label>

                  {/* Authorized Signatory */}
                  <label className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-slate-700 dark:text-slate-300">
                      Show Authorized Signature Line
                    </span>
                    <input
                      type="checkbox"
                      disabled={!isAdmin}
                      checked={storeValues.show_signatory}
                      onChange={(e) =>
                        setStoreValues({ ...storeValues, show_signatory: e.target.checked })
                      }
                      className="h-4 w-4 rounded text-blue-600 focus:ring-blue-500 disabled:opacity-50"
                    />
                  </label>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={saving || loading}
                  className="flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-500/20 transition hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Invoice Formatting"}
                </button>
              </div>
            </form>

            {/* Right: Live Invoice Preview */}
            <div className="space-y-3 lg:col-span-5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Live Print Preview
                </h3>
                <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                  Format: {storeValues.paper_format.toUpperCase()}
                </span>
              </div>

              {/* Realistic invoice simulation */}
              <div className="flex justify-center rounded-2xl border border-slate-200 bg-slate-100 p-4 dark:border-slate-800 dark:bg-slate-950">
                {storeValues.paper_format === "thermal" ? (
                  /* Thermal POS Receipt simulation */
                  <div className="w-full max-w-[300px] rounded-lg bg-white p-4 font-mono text-[11px] text-slate-900 shadow-md dark:bg-slate-900 dark:text-slate-100">
                    <div className="text-center">
                      <p className="font-bold uppercase tracking-wider">
                        {storeValues.store_name}
                      </p>
                      <p className="text-[9px] text-slate-600 dark:text-slate-400">
                        {storeValues.address}
                      </p>
                      {storeValues.phone_number && (
                        <p className="text-[9px] text-slate-600 dark:text-slate-400">
                          Tel: {storeValues.phone_number}
                        </p>
                      )}
                      {storeValues.show_drug_licence && storeValues.drug_licence_no && (
                        <p className="text-[9px] text-slate-600 dark:text-slate-400">
                          DL: {storeValues.drug_licence_no}
                        </p>
                      )}
                      {storeValues.gstin && (
                        <p className="text-[9px] text-slate-600 dark:text-slate-400">
                          GSTIN: {storeValues.gstin}
                        </p>
                      )}
                      <p className="mt-1 font-bold">{storeValues.invoice_title}</p>
                    </div>

                    <div className="my-2 border-t border-dashed border-slate-400" />

                    <div className="flex justify-between text-[10px]">
                      <span>{storeValues.invoice_prefix}0042</span>
                      <span>{new Date().toLocaleDateString("en-IN")}</span>
                    </div>
                    <div className="text-[10px]">
                      <span>Customer: Ramesh Kumar</span>
                    </div>

                    <div className="my-2 border-t border-dashed border-slate-400" />

                    {/* Sample items */}
                    <div className="space-y-1 text-[10px]">
                      <div className="flex justify-between">
                        <span>1x Paracetamol 650mg</span>
                        <span>₹32.00</span>
                      </div>
                      <div className="flex justify-between">
                        <span>2x Vitamin C 500mg</span>
                        <span>₹90.00</span>
                      </div>
                    </div>

                    <div className="my-2 border-t border-dashed border-slate-400" />

                    <div className="space-y-0.5 text-[10px]">
                      <div className="flex justify-between">
                        <span>Subtotal:</span>
                        <span>₹122.00</span>
                      </div>
                      <div className="flex justify-between font-bold text-[11px]">
                        <span>NET TOTAL:</span>
                        <span>₹122.00</span>
                      </div>
                    </div>

                    <div className="my-2 border-t border-dashed border-slate-400" />

                    <p className="text-center text-[9px] italic">
                      {storeValues.invoice_footer || "Thank you for shopping with us."}
                    </p>

                    <div className="mt-3 text-center">
                      <div className="mx-auto h-6 w-3/4 bg-slate-300 dark:bg-slate-700" />
                      <p className="mt-0.5 text-[8px] tracking-widest text-slate-500">
                        *100429812*
                      </p>
                    </div>
                  </div>
                ) : (
                  /* A5 / A4 Standard Sheet Simulation */
                  <div
                    className={`w-full rounded-lg border border-slate-300 bg-white p-4 text-[11px] text-slate-900 shadow-md dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${
                      storeValues.paper_format === "a4" ? "max-w-[430px]" : "max-w-[380px]"
                    }`}
                  >
                    {/* Header */}
                    <div className="rounded-md bg-slate-900 p-2.5 text-white dark:bg-slate-950">
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider">
                            SREE RAMA MEDICALS
                          </p>
                          <p className="text-[9.5px] font-semibold text-blue-300">
                            Branch: {storeValues.store_name}
                          </p>
                          <p className="mt-0.5 text-[8.5px] text-slate-300">{storeValues.address}</p>
                          {storeValues.phone_number && (
                            <p className="text-[8px] text-slate-400">
                              Tel: {storeValues.phone_number}
                            </p>
                          )}
                        </div>
                        <div className="text-right">
                          <p className="text-[9px] font-bold text-blue-400">
                            {storeValues.invoice_title}
                          </p>
                          {storeValues.gstin && (
                            <p className="text-[8px] text-slate-300">GST: {storeValues.gstin}</p>
                          )}
                          {storeValues.show_drug_licence && storeValues.drug_licence_no && (
                            <p className="text-[8px] text-slate-300">
                              DL: {storeValues.drug_licence_no}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Meta & Prescription */}
                    <div className="mt-2.5 grid grid-cols-2 gap-1 border-b pb-2 text-[10px] dark:border-slate-800">
                      <div>
                        <p>
                          <strong>Customer:</strong> Ramesh Kumar
                        </p>
                        {storeValues.show_prescription_info && (
                          <p className="text-[9px] text-slate-600 dark:text-slate-400">
                            Dr: Dr. K. Rao (MBBS)
                          </p>
                        )}
                      </div>
                      <div className="text-right">
                        <p>
                          <strong>Invoice:</strong> {storeValues.invoice_prefix}0084
                        </p>
                        <p className="text-[9px] text-slate-500">
                          {new Date().toLocaleDateString("en-IN")}
                        </p>
                      </div>
                    </div>

                    {/* Item Table */}
                    <div className="mt-2.5 overflow-hidden rounded-md border border-slate-200 dark:border-slate-800">
                      <table className="w-full text-left text-[9px]">
                        <thead className="bg-slate-50 text-[8.5px] font-bold uppercase tracking-wider text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          <tr className="border-b dark:border-slate-700">
                            <th className="py-1.5 pl-2 text-center">#</th>
                            <th className="py-1.5 pl-1">ITEM / HSN</th>
                            <th className="py-1.5 text-center">QTY</th>
                            <th className="py-1.5 text-right">RATE</th>
                            {storeValues.show_tax_breakup && (
                              <th className="py-1.5 text-right">GST</th>
                            )}
                            <th className="py-1.5 pr-2 text-right">TOTAL</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                          <tr>
                            <td className="py-1.5 pl-2 text-center text-slate-400">1</td>
                            <td className="py-1.5 pl-1">
                              <p className="font-semibold text-slate-900 dark:text-white">
                                Dolo 650mg
                              </p>
                              <p className="text-[7.5px] text-slate-400">HSN: 30049099</p>
                            </td>
                            <td className="py-1.5 text-center">
                              <span className="inline-block rounded bg-blue-50 px-1.5 py-0.5 font-bold text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
                                2 pcs
                              </span>
                            </td>
                            <td className="py-1.5 text-right">₹32.00</td>
                            {storeValues.show_tax_breakup && (
                              <td className="py-1.5 text-right text-slate-500">5%</td>
                            )}
                            <td className="py-1.5 pr-2 text-right font-semibold">₹64.00</td>
                          </tr>
                          <tr>
                            <td className="py-1.5 pl-2 text-center text-slate-400">2</td>
                            <td className="py-1.5 pl-1">
                              <p className="font-semibold text-slate-900 dark:text-white">
                                Crocin 500mg
                              </p>
                              <p className="text-[7.5px] text-slate-400">HSN: 30049099</p>
                            </td>
                            <td className="py-1.5 text-center">
                              <span className="inline-block rounded bg-blue-50 px-1.5 py-0.5 font-bold text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
                                1 pc
                              </span>
                            </td>
                            <td className="py-1.5 text-right">₹24.50</td>
                            {storeValues.show_tax_breakup && (
                              <td className="py-1.5 text-right text-slate-500">5%</td>
                            )}
                            <td className="py-1.5 pr-2 text-right font-semibold">₹24.50</td>
                          </tr>
                        </tbody>
                        <tfoot className="border-t bg-slate-50 text-[8.5px] dark:bg-slate-800/50">
                          <tr>
                            <td colSpan={2} className="py-1 pl-2 text-slate-500">
                              Total: 2 items
                            </td>
                            <td className="py-1 text-center font-bold text-blue-600 dark:text-blue-400">
                              3 units
                            </td>
                            <td
                              colSpan={storeValues.show_tax_breakup ? 2 : 1}
                              className="py-1 text-right text-slate-500"
                            >
                              Subtotal:
                            </td>
                            <td className="py-1 pr-2 text-right font-bold text-slate-900 dark:text-white">
                              ₹88.50
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    {/* Totals */}
                    <div className="mt-2.5 flex justify-end">
                      <div className="w-40 space-y-1 text-right text-[10px]">
                        <div className="flex justify-between text-slate-500">
                          <span>Subtotal</span>
                          <span>₹88.50</span>
                        </div>
                        <div className="flex justify-between border-t pt-1 font-bold text-[11px] text-blue-600 dark:border-slate-800 dark:text-blue-400">
                          <span>Grand Total</span>
                          <span>₹88.50</span>
                        </div>
                      </div>
                    </div>

                    {/* Footer note */}
                    <div className="mt-3 border-t pt-2 text-center text-[9px] text-slate-500 dark:border-slate-800">
                      <p className="italic">
                        {storeValues.invoice_footer || "Thank you for shopping with us."}
                      </p>
                    </div>

                    {/* Signatory line */}
                    {storeValues.show_signatory && (
                      <div className="mt-4 flex justify-end text-right">
                        <div>
                          <div className="w-24 border-t border-slate-400" />
                          <p className="mt-0.5 text-[8px] text-slate-500">
                            {storeValues.signatory_label || "Authorized Signatory"}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: USER PREFERENCES */}
      {activeTab === "preferences" && (
        <form onSubmit={saveUserPreferences} className="space-y-6">
          {/* Theme Section */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold">Appearance & Theme</h2>
            <p className="text-xs text-slate-500">
              Customize the look and feel of the retail application across your devices.
            </p>

            <div className="mt-4 grid grid-cols-3 gap-3">
              {[
                { id: "light" as ThemeChoice, label: "Light", icon: Sun },
                { id: "dark" as ThemeChoice, label: "Dark", icon: Moon },
                { id: "system" as ThemeChoice, label: "System Default", icon: Laptop },
              ].map((t) => {
                const Icon = t.icon;
                const isSelected = userPrefs.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setUserPrefs({ ...userPrefs, theme: t.id })}
                    className={`flex flex-col items-center justify-center rounded-xl border p-4 text-center transition ${
                      isSelected
                        ? "border-blue-600 bg-blue-50/60 text-blue-700 shadow-sm dark:border-blue-500 dark:bg-blue-950/30 dark:text-blue-300"
                        : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                    }`}
                  >
                    <Icon size={20} className={isSelected ? "text-blue-600" : "text-slate-400"} />
                    <span className="mt-2 text-xs font-semibold">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Workflow & POS Automation */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold">Billing & POS Workflow</h2>
            <p className="text-xs text-slate-500">
              Configure counter automation, sound alerts, and invoice printing behaviors.
            </p>

            <div className="mt-4 space-y-4">
              {/* Auto-print toggle */}
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold">Auto-Print Invoices</p>
                  <p className="text-xs text-slate-500">
                    Automatically trigger the print / download dialogue upon completing a sale.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={userPrefs.auto_print_invoice}
                  onChange={(e) =>
                    setUserPrefs({ ...userPrefs, auto_print_invoice: e.target.checked })
                  }
                  className="h-5 w-5 rounded text-blue-600 focus:ring-blue-500"
                />
              </div>

              {/* Barcode scanner audio feedback */}
              <div className="flex items-start justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold">Barcode Scanner Audio Confirmation</p>
                    <button
                      type="button"
                      onClick={() => playScanBeep()}
                      className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                    >
                      <Volume2 size={12} /> Test Beep
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">
                    Plays an audible confirmation chime when a product barcode is detected.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={userPrefs.sound_alerts}
                  onChange={(e) =>
                    setUserPrefs({ ...userPrefs, sound_alerts: e.target.checked })
                  }
                  className="h-5 w-5 rounded text-blue-600 focus:ring-blue-500"
                />
              </div>

              {/* Low stock alerts */}
              <div className="flex items-start justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                <div>
                  <p className="text-sm font-semibold">Low-Stock Alert Badges</p>
                  <p className="text-xs text-slate-500">
                    Display warning highlights in product lists when inventory is near depletion.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={userPrefs.low_stock_alerts}
                  onChange={(e) =>
                    setUserPrefs({ ...userPrefs, low_stock_alerts: e.target.checked })
                  }
                  className="h-5 w-5 rounded text-blue-600 focus:ring-blue-500"
                />
              </div>

              {/* Compact table density */}
              <div className="flex items-start justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                <div>
                  <p className="text-sm font-semibold">Compact Table Density</p>
                  <p className="text-xs text-slate-500">
                    Reduce vertical padding in invoice and product tables to fit more items on screen.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={userPrefs.compact_tables}
                  onChange={(e) =>
                    setUserPrefs({ ...userPrefs, compact_tables: e.target.checked })
                  }
                  className="h-5 w-5 rounded text-blue-600 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Defaults */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold">Billing & Analytics Defaults</h2>
            <p className="text-xs text-slate-500">
              Select pre-filled payment mode and time periods for your workflow.
            </p>

            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Default Payment Mode
                </label>
                <select
                  value={userPrefs.default_payment_mode}
                  onChange={(e) =>
                    setUserPrefs({ ...userPrefs, default_payment_mode: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-2.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="Cash">Cash (Recommended for retail counter)</option>
                  <option value="UPI">UPI / QR Code</option>
                  <option value="Card">Card</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Default Reports Range
                </label>
                <select
                  value={userPrefs.default_date_range}
                  onChange={(e) =>
                    setUserPrefs({ ...userPrefs, default_date_range: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-2.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="today">Today</option>
                  <option value="7d">Last 7 Days</option>
                  <option value="30d">Last 30 Days</option>
                  <option value="90d">Last 90 Days</option>
                </select>
              </div>
            </div>
          </div>

          {/* Admin platform summary section */}
          {isAdmin && (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-6 dark:border-indigo-900 dark:bg-indigo-950/20">
              <div className="flex items-center gap-2 text-indigo-900 dark:text-indigo-200">
                <ShieldCheck size={18} />
                <h3 className="font-bold">Platform Central Supervision</h3>
              </div>
              <p className="mt-1 text-xs text-indigo-800 dark:text-indigo-300">
                Supervising {branches.length} retail store branch
                {branches.length === 1 ? "" : "es"}. Central security, audit logs, and
                regulatory limits are actively monitored.
              </p>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-500/20 transition hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Preferences"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
