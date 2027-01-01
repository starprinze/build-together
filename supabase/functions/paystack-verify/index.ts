// Called by the app when the organiser returns from Paystack, so the plan unlocks without waiting for the webhook.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, finalizePayment, json, serviceClient } from "../_shared/paystack.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Not authenticated" }, 401);
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: u } = await userClient.auth.getUser();
    if (!u?.user) return json({ error: "Not authenticated" }, 401);
    const { reference } = await req.json();
    const { data: pay } = await serviceClient().from("event_payments").select("user_id,event_id").eq("reference", String(reference)).maybeSingle();
    if (!pay) return json({ status: "unknown" });
    const { data: can } = await userClient.rpc("can_manage_event", { _event_id: pay.event_id });
    if (pay.user_id !== u.user.id && !can) return json({ error: "Not your payment." }, 403);
    return json(await finalizePayment(String(reference)));
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
