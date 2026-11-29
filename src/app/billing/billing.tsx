"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  FileText,
  PackageCheck,
  Search,
  ShoppingCart,
  X,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { CartLine, Product, inr } from "@/components/shared";
import { useApp } from "@/components/app-provider";

type BarcodeDetectorLike = {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
};
type BarcodeDetectorConstructor = new (options?: {
  formats?: string[];
}) => BarcodeDetectorLike;
type BarcodeWindow = Window & { BarcodeDetector?: BarcodeDetectorConstructor };
type StoreCreditHistoryEntry = {
  credit_note_no: string;
  issued_amount: number;
  remaining_amount: number;
  issued_at: string;
  expires_at: string | null;
};

export function Billing({
  products,
  onSaved,
}: {
  products: Product[];
  onSaved: () => void;
}) {
  const { notify, updateNotification } = useApp();
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discount, setDiscount] = useState("0");
  const [mode, setMode] = useState<"Cash" | "UPI" | "Card">("UPI");
  const [customer, setCustomer] = useState("");
  const [phone, setPhone] = useState("");
  const [smsOptIn, setSmsOptIn] = useState(false);
  const [creditBalance, setCreditBalance] = useState<number | null>(null);
  const [creditHistory, setCreditHistory] = useState<StoreCreditHistoryEntry[]>([]);
  const [creditNameMatches, setCreditNameMatches] = useState<string[]>([]);
  const [creditToApply, setCreditToApply] = useState("0");
  const [checkingCredit, setCheckingCredit] = useState(false);
  const [prescribedBy, setPrescribedBy] = useState("");
  const [address, setAddress] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const matches = products
    .filter(
      (p) =>
        p.active &&
        (p.name.toLowerCase().includes(query.toLowerCase()) ||
          p.barcode.includes(query)),
    )
    .slice(0, 8);
  const exactBarcodeMatch = products.find(
    (product) => product.active && product.barcode === query.trim(),
  );
  const add = useCallback((p: Product) => {
    if (p.stock < 1) return setMessage(`${p.name} is out of stock.`);
    setCart((c) =>
      c.some((x) => x.id === p.id)
        ? c.map((x) =>
            x.id === p.id
              ? { ...x, quantity: Math.min(x.stock, x.quantity + 1) }
              : x,
          )
        : [...c, { ...p, quantity: 1 }],
    );
    setQuery("");
  }, []);

  useEffect(() => {
    if (!cameraOpen) return;
    let cancelled = false;
    let frameId = 0;
    const startCamera = async () => {
      setCameraError("");
      const BarcodeDetector = (window as BarcodeWindow).BarcodeDetector;
      if (!BarcodeDetector) {
        setCameraError(
          "Camera barcode scanning is not supported in this browser. Use barcode search instead.",
        );
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Camera access is not available in this browser.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled || !videoRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        cameraStreamRef.current = stream;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        const detector = new BarcodeDetector({
          formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "qr_code"],
        });
        const scan = async () => {
          if (cancelled || !videoRef.current) return;
          try {
            const detected = await detector.detect(videoRef.current);
            const value = detected[0]?.rawValue?.trim();
            if (value) {
              const product = products.find(
                (item) => item.active && item.barcode === value,
              );
              if (product) {
                add(product);
                setMessage(`${product.name} added from barcode.`);
                setCameraOpen(false);
                return;
              }
              setCameraError(`No product found for barcode ${value}.`);
            }
          } catch {
            setCameraError(
              "Unable to read the barcode. Keep it inside the frame.",
            );
          }
          frameId = window.requestAnimationFrame(() => void scan());
        };
        frameId = window.requestAnimationFrame(() => void scan());
      } catch (error) {
        setCameraError(
          error instanceof DOMException && error.name === "NotAllowedError"
            ? "Camera permission was denied. Allow camera access and try again."
            : "Unable to start the camera.",
        );
      }
    };
    void startCamera();
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frameId);
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    };
  }, [add, cameraOpen, products]);
  const subtotal = cart.reduce((s, p) => s + p.price * p.quantity, 0);
  const discountValue = Math.min(100, Math.max(0, Number(discount) || 0));
  const total = Math.round(subtotal * (1 - discountValue / 100));
  const creditAmount = Math.min(
    total,
    Math.max(0, Number(creditToApply) || 0),
    creditBalance ?? 0,
  );
  const remainingTotal = Math.max(0, total - creditAmount);
  const lookupStoreCredit = useCallback(async () => {
    if (!client || !phone.trim()) {
      setMessage("Enter the customer phone number to look up store credit.");
      return;
    }
    setCheckingCredit(true);
    setMessage("");
    const [balanceResult, historyResult, namesResult] = await Promise.all([
      client.rpc("get_store_credit_balance", { phone_input: phone }),
      client.rpc("get_store_credit_history", { phone_input: phone }),
      client.rpc("get_store_credit_customer_names", { phone_input: phone }),
    ]);
    if (balanceResult.error || historyResult.error || namesResult.error) {
      setCreditBalance(null);
      setCreditHistory([]);
      setCreditNameMatches([]);
      setCreditToApply("0");
      setMessage(balanceResult.error?.message || historyResult.error?.message || namesResult.error?.message || "Unable to look up store credit.");
    } else {
      const balance = Number(balanceResult.data ?? 0);
      setCreditBalance(balance);
      setCreditHistory((historyResult.data || []) as StoreCreditHistoryEntry[]);
      const knownNames = ((namesResult.data || []) as Array<string | null>)
        .filter((name): name is string => Boolean(name?.trim()));
      setCreditNameMatches(knownNames);
      setCreditToApply(String(balance));
      setMessage(balance > 0 ? `Available store credit: ${inr(balance)}` : "No store credit found for this phone number.");
    }
    setCheckingCredit(false);
  }, [client, phone, total]);
  const save = useCallback(async () => {
    if (!cart.length) return setMessage("Add at least one product.");
    if (!client) return setMessage("Connect Supabase to save invoices.");
    if (creditAmount > 0) {
      const knownNames = creditNameMatches.filter((name) =>
        name.trim().toLowerCase() !== customer.trim().toLowerCase(),
      );
      const identityWarning = knownNames.length
        ? `\n\nThis phone has credits under: ${knownNames.join(", ")}. Confirm this is the same customer?`
        : "";
      const confirmation = [
        `Customer: ${customer || "Customer"}`,
        `Phone: ${phone}`,
        `Store credit applied: ${inr(creditAmount)}`,
        `Remaining store credit: ${inr(Math.max(0, (creditBalance || 0) - creditAmount))}`,
        `Amount due: ${inr(remainingTotal)}`,
      ].join("\n");
      if (!window.confirm(`Confirm store credit redemption?\n\n${confirmation}${identityWarning}`)) return;
    }
    setSaving(true);
    setMessage("");
    const notificationId = notify({ type: "loading", title: "Saving invoice", message: "Updating stock and creating the invoice…" });
    try {
      const { data: invoice, error } = await client.rpc("create_invoice_with_store_credit", {
        line_items: cart.map((p) => ({
          product_id: p.id,
          quantity: p.quantity,
        })),
        customer_name_input: customer,
        customer_phone_input: phone,
        prescribed_by_input: prescribedBy,
        address_input: address,
        credit_amount_input: creditAmount,
        payment_mode_input: mode,
        discount_percent_input: discountValue,
      });
      if (error) {
        setMessage(error.message);
        updateNotification(notificationId, { type: "error", title: "Invoice not saved", message: error.message });
      } else {
        let smsStatus = "";
        if (smsOptIn && phone.trim()) {
          const { error: consentError } = await client.rpc("save_customer_sms_consent", {
            phone_input: phone,
            consent_input: true,
          });
          if (consentError) {
            smsStatus = ` SMS not sent: ${consentError.message}`;
          } else {
            try {
              const { data: sessionData } = await client.auth.getSession();
              const smsResponse = await fetch("/api/customer-sms", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${sessionData.session?.access_token || ""}`,
                },
                body: JSON.stringify({ invoice_id: invoice?.id }),
              });
              const smsResult = await smsResponse.json().catch(() => ({}));
              smsStatus = smsResponse.ok
                ? "SMS receipt sent."
                : `SMS not sent: ${smsResult.error || "Unable to send receipt."}`;
            } catch {
              smsStatus = "SMS not sent: Unable to reach the SMS service.";
            }
          }
        }
        setMessage("");
        updateNotification(notificationId, {
          type: smsStatus.startsWith("SMS not sent") ? "info" : "success",
          title: smsStatus.startsWith("SMS not sent") ? "Invoice saved; SMS not sent" : "Invoice saved",
          message: smsStatus || "Stock and payment were recorded.",
        });
        setCart([]);
        setCustomer("");
        setPhone("");
        setSmsOptIn(false);
        setCreditBalance(null);
        setCreditHistory([]);
        setCreditNameMatches([]);
        setCreditToApply("0");
        setPrescribedBy("");
        setAddress("");
        setDiscount("0");
        onSaved();
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Unexpected error while saving the invoice.";
      setMessage(detail);
      updateNotification(notificationId, { type: "error", title: "Invoice not saved", message: detail });
    } finally {
      setSaving(false);
    }
  }, [
    address,
    cart,
    client,
    creditAmount,
    creditBalance,
    creditNameMatches,
    customer,
    discountValue,
    mode,
    onSaved,
    phone,
    prescribedBy,
    smsOptIn,
    notify,
    updateNotification,
  ]);
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === "Enter") void save();
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [save]);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">Fast checkout</p>
          <h1 className="text-2xl font-bold">Billing counter</h1>
        </div>
        {cameraOpen && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/70 p-4">
            <div className="w-full max-w-md rounded-2xl bg-white p-4 shadow-2xl dark:bg-slate-900">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="font-semibold">Scan product barcode</h2>
                  <p className="text-xs text-slate-500">
                    Center the barcode in the camera
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCameraOpen(false)}
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Close camera scanner"
                >
                  <X size={18} />
                </button>
              </div>
              <video
                ref={videoRef}
                className="aspect-video w-full rounded-xl bg-black object-cover"
                muted
                playsInline
              />
              {cameraError && (
                <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  {cameraError}
                </p>
              )}
            </div>
          </div>
        )}
        <div className="flex gap-2 text-xs">
          <span className="rounded-full bg-blue-50 px-3 py-1.5 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
            {products.length} products
          </span>
          <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
            {cart.length} in cart
          </span>
        </div>
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(360px,0.9fr)]">
        <div className="space-y-4">
          <div className="relative">
            <Search
              className="absolute left-4 top-3.5 text-slate-400"
              size={20}
            />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                const product = exactBarcodeMatch || matches[0];
                if (product) add(product);
              }}
              placeholder="Scan barcode or search products..."
              className="h-12 w-full rounded-xl border border-blue-300 bg-white pl-12 pr-14 outline-none ring-4 ring-blue-50 dark:border-blue-700 dark:bg-slate-900 dark:ring-blue-950/30"
            />
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-lg text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40"
              aria-label="Scan barcode with camera"
              title="Scan barcode with camera"
            >
              <Camera size={18} />
            </button>
            {query && (
              <div className="absolute top-14 z-10 w-full rounded-xl border bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
                {matches.length ? (
                  matches.map((p) => (
                    <button
                      type="button"
                      key={p.id}
                      onClick={() => add(p)}
                      className="flex w-full justify-between border-b p-3 text-left text-sm last:border-0 hover:bg-slate-50 dark:border-slate-800"
                    >
                      <span>
                        <b>{p.name}</b>
                        <small className="ml-2 text-slate-500">
                          {p.company || p.barcode}
                        </small>
                      </span>
                      <b>{inr(p.price)}</b>
                    </button>
                  ))
                ) : (
                  <p className="p-4 text-sm text-slate-500">
                    No matching products found.
                  </p>
                )}
              </div>
            )}
          </div>
          <div className="overflow-hidden rounded-2xl border bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b px-4 py-3 dark:border-slate-800">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <ShoppingCart size={17} /> Current cart
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs text-red-600"
                >
                  Clear all
                </button>
              )}
            </div>
            {cart.length ? (
              cart.map((p) => (
                <div
                  key={p.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-2 border-b p-4 last:border-0 dark:border-slate-800"
                >
                  <div className="min-w-0 flex-1">
                    <b className="block truncate text-sm">{p.name}</b>
                    <span className="text-xs text-slate-500">
                      {inr(p.price)} · {p.stock} in stock · {p.gst_rate}% GST
                    </span>
                  </div>
                  <div className="flex items-center rounded-lg border dark:border-slate-700">
                    <button
                      type="button"
                      aria-label={`Decrease ${p.name} quantity`}
                      onClick={() =>
                        setCart((c) =>
                          c.map((x) =>
                            x.id === p.id
                              ? { ...x, quantity: Math.max(1, x.quantity - 1) }
                              : x,
                          ),
                        )
                      }
                      className="px-2 py-1 text-lg leading-none text-slate-500 hover:text-blue-600"
                    >
                      -
                    </button>
                    <span className="min-w-8 text-center text-sm font-semibold">
                      {p.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase ${p.name} quantity`}
                      disabled={p.quantity >= p.stock}
                      onClick={() =>
                        setCart((c) =>
                          c.map((x) =>
                            x.id === p.id
                              ? {
                                  ...x,
                                  quantity: Math.min(x.stock, x.quantity + 1),
                                }
                              : x,
                          ),
                        )
                      }
                      className="px-2 py-1 text-lg leading-none text-slate-500 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                  <b className="w-20 text-right text-sm tabular-nums">
                    {inr(p.price * p.quantity)}
                  </b>
                  <button
                    type="button"
                    aria-label={`Remove ${p.name}`}
                    onClick={() =>
                      setCart((c) => c.filter((x) => x.id !== p.id))
                    }
                  >
                    <X size={16} className="text-slate-400" />
                  </button>
                </div>
              ))
            ) : (
              <p className="p-12 text-center text-sm text-slate-500">
                <PackageCheck
                  className="mx-auto mb-2 text-slate-300"
                  size={28}
                />
                Scan a barcode or search for a product.
              </p>
            )}
          </div>
        </div>
        <div className="h-fit rounded-2xl border bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 xl:sticky xl:top-20">
          <div className="border-b pb-4 dark:border-slate-800">
            <h2 className="font-semibold">Invoice summary</h2>
            <p className="mt-1 text-xs text-slate-500">
              Customer and payment details
            </p>
          </div>
          <div className="mt-4 space-y-5">
            <section>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Customer details
              </p>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
                <input
                  value={customer}
                  onChange={(e) => setCustomer(e.target.value)}
                  placeholder="Customer name (optional)"
                  className="w-full rounded-lg border px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setCreditBalance(null);
                    setCreditHistory([]);
                    setCreditNameMatches([]);
                    setCreditToApply("0");
                  }}
                  placeholder="Customer phone (optional)"
                  className="w-full rounded-lg border px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
                <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 sm:col-span-2 xl:col-span-1">
                  <input
                    type="checkbox"
                    checked={smsOptIn}
                    disabled={!phone.trim()}
                    onChange={(event) => setSmsOptIn(event.target.checked)}
                    className="mt-0.5 accent-blue-600"
                  />
                  Customer agrees to receive this invoice by SMS.
                </label>
                <div className="sm:col-span-2 xl:col-span-1">
                  <button
                    type="button"
                    onClick={() => void lookupStoreCredit()}
                    disabled={checkingCredit || !phone.trim()}
                    className="rounded-lg border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-700 disabled:opacity-50 dark:border-emerald-900 dark:text-emerald-300"
                  >
                    {checkingCredit ? "Checking…" : "Check store credit"}
                  </button>
                  {creditBalance !== null && creditBalance > 0 && (
                    <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-300">
                      Available: {inr(creditBalance)}
                    </p>
                  )}
                  {creditNameMatches.some((name) => name.trim().toLowerCase() !== customer.trim().toLowerCase()) && customer.trim() && (
                    <p className="mt-2 rounded-lg bg-amber-100 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                      This phone has store credit under another customer name: {creditNameMatches.filter((name) => name.trim().toLowerCase() !== customer.trim().toLowerCase()).join(", ")}. Confirm the customer before applying credit.
                    </p>
                  )}
                  {creditHistory.length > 0 && (
                    <div className="mt-3 space-y-1.5">
                      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Credit history</p>
                      {creditHistory.map((entry) => (
                        <div key={entry.credit_note_no} className="flex justify-between gap-3 text-xs text-slate-500">
                          <span>{entry.credit_note_no} · issued {inr(Number(entry.issued_amount))}{entry.expires_at ? ` · expires ${new Date(entry.expires_at).toLocaleDateString("en-IN")}` : ""}</span>
                          <span>{entry.expires_at && new Date(entry.expires_at) <= new Date() ? "Expired" : `${inr(Number(entry.remaining_amount))} left`}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <input
                  value={prescribedBy}
                  onChange={(e) => setPrescribedBy(e.target.value)}
                  placeholder="Prescribed by (optional)"
                  className="w-full rounded-lg border px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800 sm:col-span-2 xl:col-span-1"
                />
                <textarea
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Address (optional)"
                  rows={2}
                  className="w-full resize-none rounded-lg border px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800 sm:col-span-2 xl:col-span-1"
                />
              </div>
            </section>
            <section className="border-t pt-4 dark:border-slate-800">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Amount
              </p>
              <div className="flex items-center justify-between text-sm">
                <span>Discount %</span>
                <input
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  type="number"
                  min="0"
                  max="100"
                  className="w-20 rounded-lg border px-2 py-2 text-right dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="mt-3 flex justify-between text-sm text-slate-500">
                <span>Subtotal</span>
                <span className="tabular-nums">{inr(subtotal)}</span>
              </div>
              <div className="mt-3 flex justify-between border-t pt-3 text-lg font-bold dark:border-slate-700">
                <span>Total</span>
                <span className="tabular-nums">{inr(total)}</span>
              </div>
              {creditBalance !== null && creditBalance > 0 && (
                <>
                  <label className="mt-3 flex items-center justify-between gap-3 text-sm">
                    <span>Apply store credit</span>
                    <input
                      type="number"
                      min="0"
                      max={Math.min(total, creditBalance)}
                      step="0.01"
                      value={creditToApply}
                      onChange={(event) => setCreditToApply(event.target.value)}
                      className="w-28 rounded-lg border px-2 py-2 text-right dark:border-slate-700 dark:bg-slate-800"
                    />
                  </label>
                  <div className="mt-2 flex justify-between text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                    <span>Amount due after credit</span>
                    <span>{inr(remainingTotal)}</span>
                  </div>
                </>
              )}
            </section>
            <section className="border-t pt-4 dark:border-slate-800">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Payment method
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(["Cash", "UPI", "Card"] as const).map((item) => (
                  <button
                    type="button"
                    key={item}
                    onClick={() => setMode(item)}
                    className={`rounded-lg border p-2 text-xs ${mode === item ? "border-blue-500 bg-blue-50 text-blue-700" : "dark:border-slate-700"}`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </section>
            {message && (
              <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800">
                {message}
              </p>
            )}
            <button
              disabled={saving || !cart.length}
              onClick={() => void save()}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileText size={18} />{" "}
              {saving ? "Saving invoice..." : "Generate invoice"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
