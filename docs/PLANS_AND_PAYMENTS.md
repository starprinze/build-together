# Plans and Paystack payments

Each tournament has a plan. Organisers pay once per tournament.

| Plan | Price | Teams | Exports |
| --- | --- | --- | --- |
| Free | ₦0 | 8 | No |
| Pro | ₦10,000 | 16 | PDF, Excel, CSV, Word |
| Premium | ₦20,000 | 64 | PDF, Excel, CSV, Word |

Free allows one active (upcoming or ongoing) tournament per organisation. Tournaments that existed
before this release are set to Premium so nothing already running changes.

Limits are enforced in the database (`enforce_team_limit`, `enforce_event_plan`) and in `export-event`.
The browser only shows messages. A signed-in user cannot change a plan: it changes only through a
confirmed Paystack payment, written by the payment functions with the service role.

## Going live (in this order)
1. Apply `supabase/migrations/20270101120000_event_plans_and_payments.sql` to the database.
2. Add function secrets in the Lovable / Supabase dashboard (never paste them in chat or commit them):
   - `PAYSTACK_SECRET_KEY` (use the test key first)
   - `SITE_URL` (for example `https://sportlified.netlify.app`, no trailing slash)
3. Deploy the functions `paystack-checkout`, `paystack-webhook` (no JWT check, set in `supabase/config.toml`),
   `paystack-verify` and the updated `export-event`.
4. In the Paystack dashboard set the webhook URL to
   `https://<project-ref>.supabase.co/functions/v1/paystack-webhook`.
5. Pay with a Paystack test card on a test tournament, then confirm the plan changed and the team cap moved.
6. Swap in the live secret key only after the test passes.

## Changing prices or limits
Edit `src/lib/plans.ts`, `supabase/functions/_shared/plans.ts` and `plan_team_limit()` in a new migration.
