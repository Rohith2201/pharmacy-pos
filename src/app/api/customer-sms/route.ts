import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization") || "";
  const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const { invoice_id: invoiceId } = await request.json().catch(() => ({}));
  if (!accessToken || typeof invoiceId !== "string") {
    return NextResponse.json({ error: "Sign in and provide an invoice." }, { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return NextResponse.json({ error: "Database is not configured." }, { status: 503 });
  const supabase = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: authError } = await supabase.auth.getUser(accessToken);
  if (authError || !userData.user) return NextResponse.json({ error: "Session expired. Sign in again." }, { status: 401 });
  const { data: invoice, error: invoiceError } = await supabase
    .from("invoices")
    .select("invoice_no,customer_phone,total,store_id,status")
    .eq("id", invoiceId)
    .single();
  if (invoiceError || !invoice || invoice.status !== "active" || !invoice.customer_phone) {
    return NextResponse.json({ error: "Invoice is unavailable or has no customer phone." }, { status: 404 });
  }
  const { data: consent, error: consentError } = await supabase.rpc("has_customer_sms_consent", { phone_input: invoice.customer_phone });
  if (consentError || !consent) return NextResponse.json({ error: "The customer has not consented to SMS." }, { status: 403 });
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  if (!sid || !token || !from) return NextResponse.json({ error: "SMS is not configured. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER." }, { status: 503 });

  const digits = invoice.customer_phone.replace(/\D/g, "");
  const to = digits.length === 10 ? `+91${digits}` : `+${digits}`;
  const { data: settings } = await supabase.from("store_settings").select("store_name").eq("store_id", invoice.store_id).maybeSingle();
  const storeName = settings?.store_name || "Sree Rama Medicals";
  const message = `${storeName}: Invoice ${invoice.invoice_no} for Rs.${Number(invoice.total).toFixed(2)}. Thank you for shopping with us.`;
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ To: to, From: from, Body: message }),
  });
  const result = await response.json().catch(() => ({})) as { sid?: string; message?: string };
  const { error: logError } = await supabase.rpc("log_customer_sms_delivery", {
    phone_input: invoice.customer_phone,
    message_input: message,
    status_input: response.ok ? "sent" : "failed",
    provider_id_input: result.sid || null,
    error_input: response.ok ? null : result.message || `SMS provider returned ${response.status}`,
  });
  if (logError) console.error("Unable to record SMS delivery:", logError.message);
  if (!response.ok) return NextResponse.json({ error: result.message || "SMS provider rejected the message." }, { status: 502 });
  return NextResponse.json({ ok: true });
}
