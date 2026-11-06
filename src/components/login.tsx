 "use client";

import { FormEvent, useState } from "react";
import { Sparkles } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";

export
function Login({ onLogin }: { onLogin: () => void }) {
  const client = createSupabaseBrowserClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    if (!client) {
      onLogin();
      return;
    }
    const { error: authError } = await client.auth.signInWithPassword({
      email,
      password,
    });
    if (authError) setError(authError.message);
    else onLogin();
    setBusy(false);
  }
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-5 dark:bg-slate-950">
      <form
        onSubmit={submit}
        className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mb-8 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-blue-600 text-white">
            <Sparkles size={22} />
          </div>
          <div>
            <h1 className="font-bold">Med & More</h1>
            <p className="text-sm text-slate-500">Billing workspace</p>
          </div>
        </div>
        <h2 className="text-2xl font-bold">Welcome back</h2>
        <p className="mt-1 text-sm text-slate-500">
          Sign in to continue to your store.
        </p>
        <label className="mt-6 block text-sm font-medium">
          Email
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
          />
        </label>
        <label className="mt-4 block text-sm font-medium">
          Password
          <input
            required
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800"
          />
        </label>
        {error && (
          <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}{" "}
        {!client && (
          <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
            Supabase is not configured. Demo mode is active.
          </p>
        )}
        <button
          disabled={busy}
          className="mt-6 w-full rounded-xl bg-blue-600 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </main>
  );
}
