# Staging end-to-end test plan (two organisations, every role)

Goal: prove, on a **separate staging backend**, the behaviour that has so far only been verified locally. No production accounts or data are used.

## A. What you need to provide / set up (one-off)

1. **A second Supabase / Lovable Cloud project** for staging (empty). Note its project ref (it must differ from `aqhkiooqeocjdjyravjd`).
2. **Apply all migrations to staging**, in order: every `supabase/migrations/*.sql` (oldest first), then every `drizzle/migrations/*.sql` (0000 → 0006). The two new ones are included.
3. **Deploy edge functions** to staging (`supabase/functions/admin-users`, `export-event`, `match-summary`) if you want to test the Super Admin Users page. Auth setting: confirm email ON (matches production) or use "auto confirm" for the test accounts.
4. **A staging Netlify site / branch deploy** of `feature/product-readiness` with its *own* env vars (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID` = staging values). Verify with `npm run check:env -- --expect <staging-ref>` and the Network-tab check in the runbook.
5. **Nine test accounts** on staging (plus-addresses of one inbox you control are fine): super admin, owner A, manager A, scorer A, referee A, media A, owner B, scorer B, plain fan.
6. **Run `scripts/staging/seed-staging.sql`** in the staging SQL editor after editing the emails. It creates *STG Alpha Academy* and *STG Beta College*, memberships for each role, one draft tournament and 4 teams per organisation. It refuses to run if the database contains any non-staging organisation, and is safe to re-run.

What I cannot do from the build sandbox: reach any Supabase/Netlify host, so steps 1–6 and the test run itself need you, or a session where I am given staging access (staging URL + test-account credentials shared by you directly, never in the repo).

## B. Test matrix

Legend: ✅ must succeed, ⛔ must be refused (error shown, nothing changes).

### B1. Sign-in and landing
| Account | Action | Expected |
|---|---|---|
| Owner A, Manager A | sign in at `/admin/login` | ✅ lands on `/organizer`, sees only Alpha |
| Scorer A, Referee A | sign in at `/admin/login` | ✅ lands on `/organizer/live` |
| Media A | sign in at `/admin/login` | lands on `/` (no organiser tools) |
| Fan | `/admin/login` | lands on `/organizer` onboarding ("create your organisation"); cannot open `/organizer/teams` (redirected back) |
| Signed out | open `/organizer/teams` | ✅ redirected to `/admin/login?redirect=…`, returns there after sign-in |
| any | Sign out; forgot-password email; reset link; sign in with new password | ✅ each step works |

### B2. Organisation isolation (the most important block)
| Actor | Action | Expected |
|---|---|---|
| Owner B / Scorer B | open Alpha's tournament, teams, matches (by direct URL or API) while Alpha is **unpublished** | ⛔ nothing visible |
| Owner A | edit, delete or add teams/matches in Beta's tournament | ⛔ |
| Scorer B | complete a match in Alpha's tournament | ⛔ "You do not have permission to score this match" |
| Fan / signed out | list Alpha's draft tournament | ⛔; after Owner A publishes it ✅ visible read-only |
| Owner B | upload a logo for an Alpha team | ⛔ |

### B3. Tournament workflow (Owner A)
1. Create a tournament (or use STG Alpha Cup), confirm 4 teams, upload/replace/remove a team logo ✅ displays on public page.
2. Generate fixtures (single elimination) ✅; publish ✅; fan view shows bracket.
3. Repeat once with **double elimination (8 teams)** and once with **group stage → knockout (6 teams)**, generating the knockout after groups finish.
4. League / round-robin event shows "Matchday" lists, no Semifinal/Final labels, no champion banner.

### B4. Scoring and permissions (Alpha)
| Actor | Action | Expected |
|---|---|---|
| Scorer A | open live control, set score, complete SF1 | ✅ winner appears in the Final slot immediately |
| Referee A | complete SF2 | ✅ second finalist appears |
| Scorer A | try to edit teams/rounds/bracket (API or UI) | ⛔ "Only organisers can change fixture structure" |
| Scorer A | complete a **draw** in a knockout match | ⛔ error is **shown** in the UI |
| Owner A | reopen SF1 | ✅ finalist removed from Final |
| Owner A | start the Final, then reopen SF1 | ⛔ "next fixture has already started" |
| Scorer A | reopen then re-complete with new winner | ✅ Final updated |
| Media A | complete a match | ⛔ |
| Kill the network mid-completion (DevTools offline) | complete a match | ⛔ shown error; match and next fixture both unchanged |
| Manager A | manually place a team in a fixture | ✅ |

### B5. Public and fan experience
Standings update after results; predictions: fan predicts before kickoff, earns points after completion, leaderboard shows; Fixtures page filters All/Live/Upcoming/Finished and shows loading, empty and error states (test error by going offline then pressing Try again); home page, event page and matches page on a 390 px phone and desktop in both themes; install prompt/PWA icon shows the Sportlified icon.

### B6. Storage
Owner A uploads PNG, JPG; replaces; deletes logo. Owner B and Fan attempts to write ⛔. Public read without login ✅.

## C. Evidence to capture
For every row: pass/fail, tester, date, build commit, screenshot of the UI or the error. For ⛔ rows also record the exact message. Save as `docs/evidence/staging-<date>.md` (no passwords, tokens or real emails).

## D. Exit criteria for pilot
- Every B2 and B4 ⛔/✅ row passes exactly as written.
- B3 passes for single elimination, double elimination and group → knockout.
- No P0/P1 defects open; any P2 listed with an owner.
- Build commit under test equals the release commit.
