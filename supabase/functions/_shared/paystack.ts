// Shared helpers for the Paystack functions. PAYSTACK_SECRET_KEY is a function secret and is never sent to the browser.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { PLAN_RANK } from "./plans.ts";

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

export function serviceClient() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
}

export function secretKey(): string {
  const k = Deno.env.get("PAYSTACK_SECRET_KEY");
  if (!k) throw new Error("Payments are not configured yet.");
  return k;
}

export async function hmacSha512Hex(key: string, body: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-512" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(body));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Confirm a payment with Paystack itself, check it matches our record, then unlock the plan.
// Safe to call more than once for the same reference.
export async function finalizePayment(reference: string): Promise<{ status: string; plan?: string; eventId?: string }> {
  const db = serviceClient();
  const { data: pay } = await db.from("event_payments").select("*").eq("reference", reference).maybeSingle();
  if (!pay) return { status: "unknown" };
  if (pay.status === "paid") return { status: "paid", plan: pay.plan, eventId: pay.event_id };

  const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${secretKey()}` },
  });
  const body = await res.json().catch(() => ({}));
  const tx = body?.data;
  if (!res.ok || !tx) return { status: "pending" };
  if (tx.status !== "success") {
    if (tx.status === "failed" || tx.status === "abandoned") await db.from("event_payments").update({ status: "failed" }).eq("reference", reference).eq("status", "pending");
    return { status: tx.status === "failed" ? "failed" : "pending" };
  }
  if (tx.amount !== pay.amount_kobo || String(tx.currency).toUpperCase() !== pay.currency) {
    await db.from("event_payments").update({ status: "failed" }).eq("reference", reference).eq("status", "pending");
    return { status: "failed" };
  }
  const { data: ev } = await db.from("events").select("plan").eq("id", pay.event_id).single();
  if ((PLAN_RANK[pay.plan] ?? 0) > (PLAN_RANK[ev?.plan ?? "free"] ?? 0)) {
    const { error } = await db.from("events").update({ plan: pay.plan }).eq("id", pay.event_id);
    if (error) throw error;
  }
  await db.from("event_payments").update({ status: "paid", paid_at: new Date().toISOString(), provider_transaction_id: String(tx.id) }).eq("reference", reference);
  return { status: "paid", plan: pay.plan, eventId: pay.event_id };
}
