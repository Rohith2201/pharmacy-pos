"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { Profile } from "@/components/shared";

export function SettingsPanel({
  profile,
  onSaved,
}: {
  profile: Profile | null;
  onSaved: () => void;
}) {
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const [values, setValues] = useState({
    store_name: profile?.store_name || "",
    address: "",
    gstin: "",
    drug_licence_no: "",
    invoice_footer: "",
    max_discount_percent: "5",
  });
  const [message, setMessage] = useState("");
  const owner = profile?.role === "owner";

  useEffect(() => {
    if (!client || !profile) return;
    void client
      .from("store_settings")
      .select(
        "store_name,address,gstin,drug_licence_no,invoice_footer,max_discount_percent",
      )
      .eq("store_id", profile.store_id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) setMessage(error.message);
        else if (data) {
          setValues({
            store_name: data.store_name,
            address: data.address,
            gstin: data.gstin || "",
            drug_licence_no: data.drug_licence_no || "",
            invoice_footer: data.invoice_footer,
            max_discount_percent: String(data.max_discount_percent),
          });
        }
      });
  }, [client, profile]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!client || !profile || !owner) return;
    const { error } = await client.from("store_settings").upsert({
      store_id: profile.store_id,
      ...values,
      max_discount_percent: Number(values.max_discount_percent),
    });
    if (error) setMessage(error.message);
    else {
      const { error: storeError } = await client
        .from("stores")
        .update({ name: values.store_name })
        .eq("id", profile.store_id);
      if (storeError) {
        setMessage(storeError.message);
        return;
      }
      setMessage("Settings saved.");
      onSaved();
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-slate-500">Store administration</p>
        <h1 className="text-2xl font-bold">Settings</h1>
      </div>
      {!owner ? (
        <div className="rounded-2xl border bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-semibold">Owner access required</h2>
          <p className="mt-2 text-sm text-slate-500">
            Only the store owner can view and update store settings.
          </p>
        </div>
      ) : (
        <form
          onSubmit={save}
          className="grid gap-4 rounded-2xl border bg-white p-6 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900"
        >
          <label className="text-sm text-slate-500">
            Store name
            <input
              required
              value={values.store_name}
              onChange={(e) =>
                setValues({ ...values, store_name: e.target.value })
              }
              className="mt-1 w-full rounded-lg border p-2.5 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
          <label className="text-sm text-slate-500">
            GSTIN
            <input
              value={values.gstin}
              onChange={(e) => setValues({ ...values, gstin: e.target.value })}
              className="mt-1 w-full rounded-lg border p-2.5 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
          <label className="text-sm text-slate-500 sm:col-span-2">
            Address
            <textarea
              value={values.address}
              onChange={(e) =>
                setValues({ ...values, address: e.target.value })
              }
              rows={2}
              className="mt-1 w-full rounded-lg border p-2.5 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
          <label className="text-sm text-slate-500">
            Drug licence number
            <input
              value={values.drug_licence_no}
              onChange={(e) =>
                setValues({ ...values, drug_licence_no: e.target.value })
              }
              className="mt-1 w-full rounded-lg border p-2.5 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
          <label className="text-sm text-slate-500">
            Maximum discount %
            <input
              required
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={values.max_discount_percent}
              onChange={(e) =>
                setValues({ ...values, max_discount_percent: e.target.value })
              }
              className="mt-1 w-full rounded-lg border p-2.5 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
          <label className="text-sm text-slate-500 sm:col-span-2">
            Invoice footer
            <textarea
              value={values.invoice_footer}
              onChange={(e) =>
                setValues({ ...values, invoice_footer: e.target.value })
              }
              rows={2}
              className="mt-1 w-full rounded-lg border p-2.5 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
          {message && (
            <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800 sm:col-span-2">
              {message}
            </p>
          )}
          <button className="rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white sm:col-span-2">
            Save settings
          </button>
        </form>
      )}
    </div>
  );
}
