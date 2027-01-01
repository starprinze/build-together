// Per-tournament plans. Keep these numbers in step with public.plan_team_limit() in
// supabase/migrations/20270101120000_event_plans_and_payments.sql and with
// supabase/functions/_shared/plans.ts. The server is what enforces them.
export type PlanId = "free" | "pro" | "premium";

export interface PlanInfo {
  id: PlanId;
  name: string;
  priceNaira: number; // per tournament
  teamLimit: number;
  exports: boolean;
  blurb: string;
}

export const PLANS: Record<PlanId, PlanInfo> = {
  free: { id: "free", name: "Free", priceNaira: 0, teamLimit: 8, exports: false, blurb: "One active tournament, up to 8 teams." },
  pro: { id: "pro", name: "Pro", priceNaira: 10000, teamLimit: 16, exports: true, blurb: "Up to 16 teams and PDF / Excel exports." },
  premium: { id: "premium", name: "Premium", priceNaira: 20000, teamLimit: 64, exports: true, blurb: "Up to 64 teams and PDF / Excel exports." },
};

const ORDER: PlanId[] = ["free", "pro", "premium"];

export function asPlan(v: unknown): PlanId {
  return v === "pro" || v === "premium" ? v : "free";
}
export function teamLimit(plan: unknown): number {
  return PLANS[asPlan(plan)].teamLimit;
}
export function canExport(plan: unknown): boolean {
  return PLANS[asPlan(plan)].exports;
}
export function upgradeOptions(plan: unknown): PlanInfo[] {
  const i = ORDER.indexOf(asPlan(plan));
  return ORDER.slice(i + 1).map((p) => PLANS[p]);
}
export function formatNaira(n: number): string {
  return `₦${n.toLocaleString("en-NG")}`;
}
export function teamsLeft(plan: unknown, teamCount: number): number {
  return Math.max(0, teamLimit(plan) - teamCount);
}
