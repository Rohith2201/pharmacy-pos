"use client";

import { FormEvent, useState } from "react";
import { ArrowRight, HeartPulse, ShieldCheck, Sparkles } from "lucide-react";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase";

export function Login({ onLogin }: { onLogin: () => void }) {
  const client = createSupabaseBrowserClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    if (!client) {
      onLogin();
      setBusy(false);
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
    <main className="min-h-screen overflow-hidden bg-[#f7fbfa] text-slate-900">
      <div className="relative isolate min-h-screen">
        <div className="absolute -left-24 -top-32 -z-10 h-80 w-80 rounded-full bg-emerald-200/50 blur-3xl" />
        <div className="absolute -right-24 top-20 -z-10 h-96 w-96 rounded-full bg-amber-100/70 blur-3xl" />

        <nav className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6 lg:px-10">
          <Link
            href="/"
            aria-label="Sree Rama Medicals and Fancy Stores home"
            className="group flex items-center gap-3 rounded-xl"
          >
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-600 text-white shadow-lg shadow-emerald-600/20 transition group-hover:bg-emerald-700">
              <HeartPulse size={23} />
            </div>
            <div>
              <p className="font-bold tracking-tight text-slate-900">
                Sree Rama Medicals
              </p>
              <p className="text-xs font-medium text-emerald-700">
                and Fancy Stores
              </p>
            </div>
          </Link>
          <span className="hidden items-center gap-2 rounded-full border border-emerald-100 bg-white/70 px-4 py-2 text-xs font-semibold text-emerald-800 sm:inline-flex">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> Store team
            portal
          </span>
        </nav>

        <section className="mx-auto grid max-w-7xl items-center gap-12 px-6 pb-12 pt-8 sm:pt-12 lg:grid-cols-[1.05fr_.95fr] lg:px-10 lg:pb-20 lg:pt-14">
          <div className="order-2 max-w-2xl lg:order-1">
            <p className="mb-6 inline-flex items-center gap-2 rounded-full bg-emerald-100 px-4 py-2 text-sm font-semibold text-emerald-800">
              <Sparkles size={16} /> Welcome to your workspace
            </p>
            <h1 className="text-4xl font-bold leading-[1.08] tracking-tight text-slate-950 sm:text-5xl lg:text-6xl">
              Your store, running{" "}
              <span className="text-emerald-600">smoothly.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
              Sign in to manage billing, inventory, and branch activity in one
              secure workspace.
            </p>

            <div className="relative mt-10 max-w-xl">
              <div className="rounded-[2rem] bg-emerald-900 p-2.5 shadow-2xl shadow-emerald-900/15">
                <div className="relative min-h-56 overflow-hidden rounded-[1.55rem] bg-gradient-to-br from-emerald-500 to-teal-800 p-7 text-white sm:min-h-64 sm:p-8">
                  <div className="flex items-start justify-between">
                    <HeartPulse size={36} strokeWidth={1.5} />
                    <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-emerald-50">
                      Sree Rama · Velvadam
                    </span>
                  </div>
                  <div className="absolute -bottom-12 -right-6 text-white/10">
                    <HeartPulse size={200} strokeWidth={0.7} />
                  </div>
                  <div className="relative mt-16 sm:mt-20">
                    <p className="text-sm font-medium text-emerald-100">
                      Care close to home
                    </p>
                    <p className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                      Here for your everyday.
                    </p>
                  </div>
                </div>
              </div>
              <div className="absolute -bottom-5 right-3 flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-xl shadow-slate-900/10 sm:-right-4">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-amber-100 text-amber-700">
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <p className="text-sm font-bold">Secure team access</p>
                  <p className="text-xs text-slate-500">Your store workspace</p>
                </div>
              </div>
            </div>
          </div>

          <div className="order-1 mx-auto w-full max-w-md lg:order-2 lg:ml-auto">
            <form
              onSubmit={submit}
              className="rounded-[2.25rem] border border-emerald-100 bg-white/95 p-7 shadow-2xl shadow-emerald-950/10 backdrop-blur sm:p-9"
            >
              <div className="mb-8">
                <div className="mb-6 grid h-12 w-12 place-items-center rounded-2xl bg-emerald-100 text-emerald-700">
                  <HeartPulse size={23} />
                </div>
                <p className="text-sm font-semibold text-emerald-700">
                  Sree Rama Medicals
                </p>
                <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
                  Welcome back
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Sign in with your store account to continue.
                </p>
              </div>

              <label className="block text-sm font-semibold text-slate-700">
                Email address
                <input
                  required
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900 transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                />
              </label>
              <div className="mt-5">
                <div className="flex items-center justify-between text-sm font-semibold">
                  <label htmlFor="sign-in-password" className="text-slate-700">
                    Password
                  </label>
                  <Link
                    href="/forgot-password"
                    className="text-emerald-700 underline decoration-emerald-300 underline-offset-4 hover:text-emerald-800"
                  >
                    Forgot password?
                  </Link>
                </div>
                <input
                  id="sign-in-password"
                  required
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-900 transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                />
              </div>

              {error && (
                <p
                  role="alert"
                  className="mt-5 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700"
                >
                  {error}
                </p>
              )}
              {!client && (
                <p className="mt-5 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                  Supabase is not configured. Demo mode is active.
                </p>
              )}

              <button
                disabled={busy}
                className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3.5 font-semibold text-white shadow-lg shadow-emerald-700/20 transition hover:-translate-y-0.5 hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-60"
              >
                {busy ? "Signing in…" : "Sign in to your store"}
                {!busy && <ArrowRight size={17} />}
              </button>
              <p className="mt-5 text-center text-xs leading-5 text-slate-400">
                Authorized Sree Rama Medicals team members only
              </p>
            </form>

            <div className="mt-5 rounded-2xl border border-emerald-100 bg-white/75 p-4 text-center text-sm text-slate-600 shadow-sm">
              Want this for your store? Contact the developer,{" "}
              <a
                href="https://rohith.xyz"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-emerald-700 underline decoration-emerald-300 underline-offset-4 hover:text-emerald-800"
              >
                Rohith Juluru
              </a>
              .
            </div>
          </div>
        </section>

        <footer className="mx-auto max-w-7xl px-6 pb-6 text-center text-xs text-slate-400 lg:px-10">
          Sree Rama Medicals and Fancy Stores · Velvadam
          {/* <p className="mt-2 text-sm text-slate-500">
            Want this for your store? Contact the developer,{" "}
            <a href="https://rohith.xyz" target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 underline decoration-emerald-300 underline-offset-4 hover:text-emerald-800">Rohith Juluru</a>.
          </p> */}
        </footer>
      </div>
    </main>
  );
}
