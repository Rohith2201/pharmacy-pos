import Link from "next/link";
import {
  ArrowRight,
  Camera,
  Clock3,
  Gift,
  HeartPulse,
  MapPin,
  Pill,
  ShieldCheck,
  Sparkles,
  Store,
} from "lucide-react";
import { SpeedInsights } from "@vercel/speed-insights/next";

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#f7fbfa] text-slate-900">
      <div className="relative isolate">
        <div className="absolute -left-24 -top-32 -z-10 h-80 w-80 rounded-full bg-emerald-200/50 blur-3xl" />
        <div className="absolute -right-24 top-20 -z-10 h-96 w-96 rounded-full bg-amber-100/70 blur-3xl" />

        <nav className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6 lg:px-10">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-600 text-white shadow-lg shadow-emerald-600/20">
              <HeartPulse size={23} />
            </div>
            <div>
              <p className="font-bold tracking-tight">Sree Rama Medicals</p>
              <p className="text-xs font-medium text-emerald-700">
                and Fancy Stores
              </p>
            </div>
          </div>
        </nav>
        <SpeedInsights />

        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <div className="flex flex-col items-center justify-between gap-3 rounded-2xl bg-emerald-900 px-5 py-3 text-center text-sm text-white shadow-lg shadow-emerald-900/10 sm:flex-row sm:text-left">
            <p>
              <span className="font-semibold text-emerald-200">
                Store update:
              </span>{" "}
              Now serving the Velvadam community every day.
            </p>
            <a
              href="https://www.instagram.com/pullar_shop_velvadam/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 font-semibold text-emerald-200 transition hover:text-white"
            >
              Follow us on Instagram <ArrowRight size={15} />
            </a>
          </div>
        </div>

        <section className="mx-auto grid max-w-7xl items-center gap-14 px-6 pb-24 pt-16 lg:grid-cols-[1.05fr_.95fr] lg:px-10 lg:pb-32 lg:pt-24">
          <div>
            <p className="mb-6 inline-flex items-center gap-2 rounded-full bg-emerald-100 px-4 py-2 text-sm font-semibold text-emerald-800">
              <Sparkles size={16} /> Trusted by families in Velvadam
            </p>
            <h1 className="max-w-3xl text-5xl font-bold leading-[1.05] tracking-tight text-slate-950 sm:text-6xl lg:text-7xl">
              Care for your health,{" "}
              <span className="text-emerald-600">close to home.</span>
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-slate-600">
              Your neighborhood pharmacy for dependable medicines, everyday
              wellness essentials, and delightful fancy finds - all under one
              roof in Velvadam.
            </p>
            {/* <Link
              href="/sign-in"
              className="mt-9 inline-flex items-center gap-3 rounded-full bg-emerald-600 px-7 py-4 font-semibold text-white shadow-xl shadow-emerald-600/25 transition hover:-translate-y-0.5 hover:bg-emerald-700"
            >
              Enter store portal <ArrowRight size={18} />
            </Link> */}
          </div>

          <div className="relative mx-auto w-full max-w-md">
            <div className="rounded-[2.5rem] bg-emerald-900 p-3 shadow-2xl shadow-emerald-900/20">
              <div className="rounded-[2rem] bg-gradient-to-br from-emerald-500 to-teal-700 p-8 text-white">
                <div className="flex items-start justify-between">
                  <HeartPulse size={42} strokeWidth={1.5} />
                  <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
                    Since 1998
                  </span>
                </div>
                <div className="pb-8 pt-28">
                  <p className="text-sm font-medium text-emerald-100">
                    Sree Rama Medicals
                  </p>
                  <p className="mt-2 text-3xl font-bold tracking-tight">
                    Your wellness partner
                  </p>
                </div>
              </div>
            </div>
            <div className="absolute -bottom-6 -left-5 flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-xl shadow-slate-900/10">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-amber-100 text-amber-700">
                <ShieldCheck size={20} />
              </div>
              <div>
                <p className="text-sm font-bold">Care you can trust</p>
                <p className="text-xs text-slate-500">Always here for you</p>
              </div>
            </div>
          </div>
        </section>
      </div>

      <section className="border-y border-emerald-100 bg-gradient-to-br from-emerald-50 via-white to-teal-50 px-6 py-20 lg:px-10">
        <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[.8fr_1.2fr] lg:items-center">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-emerald-600">
              Find us
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
              Your local store in Velvadam
            </h2>
            <p className="mt-5 leading-7 text-slate-600">
              Stop by Sree Rama Medicals and Fancy Stores for everyday
              healthcare needs, personal care products, and useful fancy
              essentials for the whole family.
            </p>
            <div className="mt-8 space-y-5">
              <div className="flex items-start gap-4">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
                  <MapPin size={20} />
                </div>
                <div>
                  <p className="font-semibold text-slate-900">Address</p>
                  <p className="mt-1 text-sm text-slate-600">
                    Velvadam, Andhra Pradesh
                  </p>
                  <a
                    href="https://www.google.com/maps/search/?api=1&query=Sree+Rama+Medicals+and+Fancy+Stores%2C+Velvadam"
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-block text-sm font-semibold text-emerald-700 underline decoration-emerald-300 underline-offset-4 hover:text-emerald-800"
                  >
                    Open directions in Google Maps
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700">
                  <Clock3 size={20} />
                </div>
                <div>
                  <p className="font-semibold text-slate-900">Opening hours</p>
                  <div className="mt-2 space-y-1 text-sm text-slate-600">
                    <p>
                      <span className="inline-block w-20 font-medium text-slate-800">
                        Morning
                      </span>
                      7:15 AM - 1:45 PM
                    </p>
                    <p>
                      <span className="inline-block w-20 font-medium text-slate-800">
                        Evening
                      </span>
                      4:00 PM - 10:30 PM
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="overflow-hidden rounded-[2rem] border-8 border-white bg-slate-100 shadow-xl shadow-emerald-900/10 ring-1 ring-emerald-100">
            <iframe
              title="Map showing Sree Rama Medicals and Fancy Stores in Velvadam"
              src="https://www.google.com/maps?q=Sree+Rama+Medicals+and+Fancy+Stores%2C+Velvadam&output=embed"
              className="h-[360px] w-full rounded-[1.4rem] border-0 sm:h-[420px]"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
        </div>
      </section>

      <section className="bg-white px-6 py-20 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-emerald-600">
              Inside Sree Rama
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
              Everything your family needs
            </h2>
            <p className="mt-4 leading-7 text-slate-600">
              A welcoming neighborhood store for health, wellness, and everyday
              essentials.
            </p>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-3">
            <div className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 to-teal-800 p-7 text-white sm:col-span-2">
              <div className="relative z-10">
                <Store size={30} className="text-emerald-200" />
                <h3 className="mt-16 text-2xl font-bold">
                  Your neighborhood pharmacy
                </h3>
                <p className="mt-2 max-w-md text-sm leading-6 text-emerald-100/80">
                  Friendly service and dependable healthcare essentials, close
                  to home in Velvadam.
                </p>
              </div>
              <Store
                size={190}
                strokeWidth={0.5}
                className="absolute -bottom-12 -right-8 text-white/10 transition-transform group-hover:scale-105"
              />
            </div>
            <div className="relative overflow-hidden rounded-3xl bg-amber-100 p-7 text-amber-950">
              <Pill size={30} className="text-amber-700" />
              <h3 className="mt-16 text-2xl font-bold">Health essentials</h3>
              <p className="mt-2 text-sm leading-6 text-amber-900/70">
                Medicines, wellness products, and personal care for every
                family.
              </p>
              <Pill
                size={130}
                strokeWidth={0.6}
                className="absolute -bottom-8 -right-7 rotate-45 text-amber-900/10"
              />
            </div>
            <div className="relative overflow-hidden rounded-3xl bg-slate-100 p-7 text-slate-900 sm:col-span-3 sm:flex sm:items-center sm:justify-between">
              <div>
                <Gift size={30} className="text-emerald-700" />
                <h3 className="mt-5 text-2xl font-bold">
                  Fancy finds for every occasion
                </h3>
                <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600">
                  Discover practical, thoughtful, and delightful extras
                  alongside your pharmacy needs.
                </p>
              </div>
              <div className="mt-6 hidden h-24 w-48 rounded-2xl bg-gradient-to-r from-emerald-200 via-teal-100 to-amber-100 sm:block" />
            </div>
          </div>
        </div>
      </section>

      <section className="bg-gradient-to-br from-emerald-50 via-white to-amber-50 px-6 py-20 lg:px-10">
        <div className="mx-auto grid max-w-7xl items-center gap-10 rounded-[2rem] border border-emerald-100 bg-white/70 p-8 shadow-sm sm:p-12 lg:grid-cols-[1fr_auto]">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.2em] text-emerald-600">
              Store gallery
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-950">
              See what is happening at our store
            </h2>
            <p className="mt-4 max-w-2xl leading-7 text-slate-600">
              Explore store photos on Google Maps and follow our Instagram page
              for the latest updates and product highlights.
            </p>
          </div>
          <a
            href="https://www.instagram.com/pullar_shop_velvadam/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-3 rounded-full bg-gradient-to-r from-fuchsia-600 via-pink-600 to-amber-500 px-6 py-3.5 font-semibold text-white shadow-lg shadow-pink-500/20 transition hover:-translate-y-0.5"
          >
            <Camera size={19} /> View Instagram
          </a>
          <div className="grid gap-4 sm:grid-cols-3 lg:col-span-2">
            {[
              [
                "Storefront",
                "See the store on Google Maps",
                "from-emerald-600 to-teal-800",
                Store,
              ],
              [
                "Inside the store",
                "Browse available photos",
                "from-slate-700 to-slate-950",
                Pill,
              ],
              [
                "Latest updates",
                "See more on Instagram",
                "from-fuchsia-600 to-amber-500",
                Camera,
              ],
            ].map(([label, description, colors, Icon]) => (
              <a
                key={label as string}
                href={
                  (label as string) === "Latest updates"
                    ? "https://www.instagram.com/pullar_shop_velvadam/"
                    : "https://www.google.com/maps/search/?api=1&query=Sree+Rama+Medicals+and+Fancy+Stores%2C+Velvadam"
                }
                target="_blank"
                rel="noreferrer"
                className={`group relative min-h-40 overflow-hidden rounded-2xl bg-gradient-to-br ${colors as string} p-5 text-white`}
              >
                <Icon size={28} className="relative z-10 text-white/85" />
                <p className="relative z-10 mt-10 font-bold">
                  {label as string}
                </p>
                <p className="relative z-10 mt-1 text-xs text-white/75">
                  {description as string}
                </p>
                <Icon
                  size={130}
                  strokeWidth={0.6}
                  className="absolute -bottom-9 -right-7 text-white/10 transition-transform group-hover:scale-110"
                />
              </a>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-emerald-950 px-6 py-16 text-white lg:px-10">
        <div className="mx-auto grid max-w-7xl gap-8 sm:grid-cols-3">
          <div>
            <ShieldCheck className="text-emerald-300" size={25} />
            <h3 className="mt-4 font-bold">Reliable care</h3>
            <p className="mt-2 text-sm leading-6 text-emerald-100/75">
              A dependable neighborhood destination for your everyday needs.
            </p>
          </div>
          <div>
            <HeartPulse className="text-emerald-300" size={25} />
            <h3 className="mt-4 font-bold">Health essentials</h3>
            <p className="mt-2 text-sm leading-6 text-emerald-100/75">
              Medicines, wellness products, and personal care for every family.
            </p>
          </div>
          <div>
            <Sparkles className="text-emerald-300" size={25} />
            <h3 className="mt-4 font-bold">Fancy finds</h3>
            <p className="mt-2 text-sm leading-6 text-emerald-100/75">
              Discover practical and delightful extras alongside your pharmacy
              needs.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-emerald-100 bg-white/70 px-6 py-6 text-sm text-slate-500">
        <div className="mx-auto grid max-w-7xl gap-4 text-center md:grid-cols-3 md:items-center">
          <p>Serving the Velvadam community with care. </p>
          <p>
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
          </p>
          <p>
            Follow us on{" "}
            <a
              href="https://www.instagram.com/pullar_shop_velvadam/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-pink-600 hover:text-pink-700"
            >
              <Camera size={14} /> Instagram
            </a>
          </p>
        </div>
      </footer>
    </main>
  );
}
