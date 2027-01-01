// Paystack calls this after a payment. The signature is checked, then the payment is confirmed with Paystack again.
import { corsHeaders, finalizePayment, hmacSha512Hex, json, secretKey } from "../_shared/paystack.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const raw = await req.text();
    const sig = req.headers.get("x-paystack-signature") ?? "";
    const expected = await hmacSha512Hex(secretKey(), raw);
    if (!sig || sig !== expected) return json({ error: "Bad signature" }, 401);
    const evt = JSON.parse(raw);
    if (evt?.event === "charge.success" && evt?.data?.reference) await finalizePayment(String(evt.data.reference));
    return json({ ok: true });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
