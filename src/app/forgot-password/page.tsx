"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { ArrowLeft, HeartPulse, MailCheck } from "lucide-react";
import { useApp } from "@/components/app-provider";

export default function ForgotPasswordPage() {
  const { client } = useApp();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!client) {
      setError("Password recovery is unavailable because Supabase is not configured.");
      return;
    }

    setBusy(true);
    const { error: requestError } = await client.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (requestError) setError(requestError.message);
    else setSent(true);
    setBusy(false);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7fbfa] px-5 py-12 text-slate-900">
      <div className="w-full max-w-md rounded-[2rem] border border-emerald-100 bg-white p-7 shadow-2xl shadow-emerald-950/10 sm:p-9">
        <Link href="/sign-in" className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 hover:text-emerald-800">
          <ArrowLeft size={16} /> Back to sign in
        </Link>
        <div className="mb-6 mt-8 grid h-12 w-12 place-items-center rounded-2xl bg-emerald-100 text-emerald-700">
          {sent ? <MailCheck size={23} /> : <HeartPulse size={23} />}
        </div>
        {sent ? (
          <>
            <h1 className="text-3xl font-bold tracking-tight">Check your email</h1>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              If an account exists for <span className="font-semibold text-slate-800">{email}</span>, a password reset link is on its way. Follow the link to choose a new password.
            </p>
            <button type="button" onClick={() => setSent(false)} className="mt-6 text-sm font-semibold text-emerald-700 underline decoration-emerald-300 underline-offset-4 hover:text-emerald-800">
              Try another email address
            </button>
          </>
        ) : (
          <>
            <p className="text-sm font-semibold text-emerald-700">Sree Rama Medicals</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">Reset your password</h1>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Enter the email address on your store account and we’ll send you a secure reset link.
            </p>
            <form onSubmit={submit} className="mt-7">
              <label className="block text-sm font-semibold text-slate-700">
                Email address
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                />
              </label>
              {error && <p role="alert" className="mt-4 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
              <button disabled={busy} className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3.5 font-semibold text-white shadow-lg shadow-emerald-700/20 transition hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-60">
                {busy ? "Sending link…" : "Send reset link"}
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
