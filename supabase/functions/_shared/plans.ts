// Server-side price list. Amounts are in kobo (₦1 = 100 kobo). The browser never sets the amount.
export const PAID_PLANS: Record<string, { amountKobo: number; rank: number }> = {
  pro: { amountKobo: 10000 * 100, rank: 1 },
  premium: { amountKobo: 20000 * 100, rank: 2 },
};
export const PLAN_RANK: Record<string, number> = { free: 0, pro: 1, premium: 2 };
