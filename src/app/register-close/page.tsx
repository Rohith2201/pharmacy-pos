"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { CalendarCheck, RefreshCw } from "lucide-react";
import { useApp } from "@/components/app-provider";
import { inr } from "@/components/shared";

type Closing = {
  id: string;
  closing_date: string;
  expected_cash: number;
  expected_upi: number;
  expected_card: number;
  counted_cash: number;
  counted_upi: number;
  counted_card: number;
  note: string | null;
  closed_at: string;
};

function localDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export default function RegisterClosePage() {
  const { client, profile, notify, updateNotification } = useApp();
  const [date, setDate] = useState(localDate);
  const [cash, setCash] = useState("");
  const [upi, setUpi] = useState("");
  const [card, setCard] = useState("");
  const [note, setNote] = useState("");
  const [closing, setClosing] = useState<Closing | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (!client || !profile) return;
    const { data, error: loadError } = await client
      .from("daily_closings")
      .select("id,closing_date,expected_cash,expected_upi,expected_card,counted_cash,counted_upi,counted_card,note,closed_at")
      .eq("store_id", profile.active_store_id || profile.store_id)
      .eq("closing_date", date)
      .maybeSingle();
    if (loadError) setError(loadError.message);
    else if (data) {
      const row = data as Closing;
      setClosing(row);
      setCash(String(row.counted_cash));
      setUpi(String(row.counted_upi));
      setCard(String(row.counted_card));
      setNote(row.note || "");
    } else {
      setClosing(null);
      setCash(""); setUpi(""); setCard(""); setNote("");
    }
  }, [client, profile, date]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => { if (!cancelled) void load(); });
    return () => { cancelled = true; };
  }, [load]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!client) return;
    setBusy(true); setError(""); setMessage("");
    const notificationId = notify({ type: "loading", title: "Saving register close", message: "Comparing counted amounts with invoice totals…" });
    try {
      const { error: saveError } = await client.rpc("close_daily_register", {
        closing_date_input: date,
        counted_cash_input: Number(cash),
        counted_upi_input: Number(upi),
        counted_card_input: Number(card),
        note_input: note,
      });
      if (saveError) throw saveError;
      updateNotification(notificationId, { type: "success", title: "Register close saved", message: "Payment totals have been recorded." });
      await load();
    } catch (err) {
      const detail = err instanceof Error ? err.message : "Could not save the register close.";
      setError(detail);
      updateNotification(notificationId, { type: "error", title: "Register close not saved", message: detail });
    } finally {
      setBusy(false);
    }
  }

  if (!profile) return null;
  if (!["owner", "admin", "billing"].includes(profile.role)) return <p className="p-6">Access restricted.</p>;

  const rows = closing ? [
    ["Cash", Number(closing.expected_cash), Number(closing.counted_cash)],
    ["UPI", Number(closing.expected_upi), Number(closing.counted_upi)],
    ["Card", Number(closing.expected_card), Number(closing.counted_card)],
  ] as const : [];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"><CalendarCheck size={20} /></span>
          <div><p className="text-sm text-slate-500">End-of-day payment check</p><h1 className="text-2xl font-bold">Daily register close</h1></div>
        </div>
        <label className="text-sm text-slate-500">Business date<input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="ml-2 rounded-lg bg-slate-100 px-3 py-2 text-slate-800 dark:bg-slate-800 dark:text-slate-100" /></label>
      </header>
      <form onSubmit={submit} className="space-y-4 rounded-2xl bg-white p-5 shadow-sm dark:bg-slate-900">
        <p className="text-sm text-slate-500">Enter the amounts physically counted for this branch. Expected totals are calculated from active invoices for the selected date.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          {([["Cash", cash, setCash], ["UPI", upi, setUpi], ["Card", card, setCard]] as const).map(([label, value, setter]) => (
            <label key={label} className="text-sm font-medium">{label} counted
              <div className="mt-1 flex items-center rounded-lg bg-slate-100 px-3 dark:bg-slate-800"><span className="text-slate-500">₹</span><input required min="0" step="0.01" type="number" value={value} onChange={(event) => setter(event.target.value)} className="w-full bg-transparent p-2.5 outline-none" /></div>
            </label>
          ))}
        </div>
        <label className="block text-sm font-medium">Close note<textarea value={note} onChange={(event) => setNote(event.target.value)} rows={2} className="mt-1 w-full rounded-lg bg-slate-100 p-3 dark:bg-slate-800" placeholder="Optional cash variance or handover note" /></label>
        <div className="flex flex-wrap items-center gap-3"><button disabled={busy} className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : closing ? "Update close" : "Save close"}</button><button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-4 py-2.5 text-sm dark:bg-slate-800"><RefreshCw size={15} /> Refresh</button>{(error || message) && <span role="status" className={error ? "text-sm text-rose-600" : "text-sm text-emerald-700"}>{error || message}</span>}</div>
      </form>
      {closing && <section className="rounded-2xl bg-white p-5 shadow-sm dark:bg-slate-900"><h2 className="font-semibold">Reconciliation · {closing.closing_date}</h2><p className="mt-1 text-xs text-slate-500">Saved {new Date(closing.closed_at).toLocaleString("en-IN")}</p><div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">{rows.map(([label, expected, counted]) => <div key={label} className="grid grid-cols-4 gap-2 py-3 text-sm"><b>{label}</b><span>Expected {inr(expected)}</span><span>Counted {inr(counted)}</span><b className={counted - expected === 0 ? "text-emerald-700" : "text-amber-700"}>{counted - expected >= 0 ? "+" : "−"}{inr(Math.abs(counted - expected))}</b></div>)}</div></section>}
    </div>
  );
}
