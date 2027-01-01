// Start a Paystack payment to upgrade one tournament. The price comes from the server, not the browser.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json, secretKey, serviceClient } from "../_shared/paystack.ts";
import { PAID_PLANS, PLAN_RANK } from "../_shared/plans.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Not authenticated" }, 401);
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: u } = await userClient.auth.getUser();
    const user = u?.user;
    if (!user?.email) return json({ error: "Not authenticated" }, 401);

    const { eventId, plan, returnUrl } = await req.json();
    const target = PAID_PLANS[String(plan)];
    if (!eventId || !target) return json({ error: "Choose a plan to upgrade to." }, 400);

    const { data: can } = await userClient.rpc("can_manage_event", { _event_id: eventId });
    if (!can) return json({ error: "You cannot manage this tournament." }, 403);

    const db = serviceClient();
    const { data: ev } = await db.from("events").select("id,name,plan").eq("id", eventId).single();
    if (!ev) return json({ error: "Tournament not found." }, 404);
    if ((PLAN_RANK[String(plan)] ?? 0) <= (PLAN_RANK[ev.plan] ?? 0)) return json({ error: "This tournament is already on that plan or higher." }, 400);

    const reference = `spl_${crypto.randomUUID().replace(/-/g, "")}`;
    const site = Deno.env.get("SITE_URL") ?? "";
    const callback = typeof returnUrl === "string" && site && returnUrl.startsWith(site) ? returnUrl : site ? `${site}/organizer/events` : undefined;

    const res = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: { Authorization: `Bearer ${secretKey()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: user.email, amount: target.amountKobo, currency: "NGN", reference,
        callback_url: callback, metadata: { event_id: eventId, plan, user_id: user.id },
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body?.data?.authorization_url) return json({ error: "Could not start the payment. Try again." }, 502);

    const { error } = await db.from("event_payments").insert({
      event_id: eventId, user_id: user.id, plan, amount_kobo: target.amountKobo, currency: "NGN", reference,
    });
    if (error) throw error;
    return json({ url: body.data.authorization_url, reference });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
