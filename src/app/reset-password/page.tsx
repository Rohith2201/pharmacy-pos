"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { ArrowLeft, HeartPulse } from "lucide-react";
import { useApp } from "@/components/app-provider";

export default function ResetPasswordPage() {
  const { client } = useApp();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!client) {
      setError(
        "Password recovery is unavailable because Supabase is not configured.",
      );
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setBusy(true);
    const { error: updateError } = await client.auth.updateUser({ password });
    if (updateError) setError(updateError.message);
    else {
      setComplete(true);
      await client.auth.signOut();
    }
    setBusy(false);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7fbfa] px-5 py-12 text-slate-900">
      <div className="w-full max-w-md rounded-[2rem] border border-emerald-100 bg-white p-7 shadow-2xl shadow-emerald-950/10 sm:p-9">
        <Link
          href="/sign-in"
          className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
        >
          <ArrowLeft size={16} /> Back to sign in
        </Link>
        <div className="mb-6 mt-8 grid h-12 w-12 place-items-center rounded-2xl bg-emerald-100 text-emerald-700">
          <HeartPulse size={23} />
        </div>
        {complete ? (
          <>
            <h1 className="text-3xl font-bold tracking-tight">
              Password updated
            </h1>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Your password has been changed. Sign in with your new password.
            </p>
            <Link
              href="/sign-in"
              className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-emerald-700 px-4 py-3.5 font-semibold text-white hover:bg-emerald-800"
            >
              Go to sign in
            </Link>
          </>
        ) : (
          <>
            <p className="text-sm font-semibold text-emerald-700">
              Sree Rama Medicals
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">
              Choose a new password
            </h1>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Use the secure link sent to your email, then set a new password
              below.
            </p>
            <form onSubmit={submit} className="mt-7">
              <label className="block text-sm font-semibold text-slate-700">
                New password
                <input
                  required
                  minLength={8}
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 8 characters"
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                />
              </label>
              <label className="mt-5 block text-sm font-semibold text-slate-700">
                Confirm new password
                <input
                  required
                  minLength={8}
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Re-enter your password"
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                />
              </label>
              {error && (
                <p
                  role="alert"
                  className="mt-4 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700"
                >
                  {error}
                </p>
              )}
              <button
                disabled={busy}
                className="mt-6 w-full rounded-xl bg-emerald-700 px-4 py-3.5 font-semibold text-white shadow-lg shadow-emerald-700/20 transition hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-60"
              >
                {busy ? "Updating password…" : "Update password"}
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
