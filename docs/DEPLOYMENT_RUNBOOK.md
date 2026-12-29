# Sportlified deployment runbook (supervised pilot)

Applies to branch `feature/product-readiness`. Nothing here has been run against the live backend; every step below is for you (or a person you authorise) to execute.

## 0. Prerequisites

| Check | How |
|---|---|
| Staging has passed `docs/STAGING_E2E_PLAN.md` | Do not touch production first. |
| Backup exists | Supabase dashboard → Database → Backups (confirm a recent one, or take a manual one). Free-tier projects may have no point-in-time backup: export the key tables first (see "Backup" below). |
| Netlify env vars set and verified | Section 3. |
| Someone who can open the Supabase SQL editor and Netlify is available for the whole window | Pick a quiet time (no live matches). |

### Backup (if no managed backup)
In the SQL editor run `select * from matches` etc. and export CSV for: `matches`, `teams`, `events`, `organizations`, `organization_members`, `user_roles`. The migrations below do not modify these tables' data, so this is a safety net only.

## 1. Migration execution order

The new migrations are **additive**: they create functions/policies and replace one trigger function. They delete no data and change no table. Existing policies are not edited.

| Step | File | What it does | Needs |
|---|---|---|---|
| 1 | `supabase/migrations/20261228100000_team_logo_storage_for_organisers.sql` | Adds 3 storage policies + helper so organisers can manage logos of **their own** teams | `can_manage_event()` and the `team-logos` bucket (both already exist) |
| 2 | `drizzle/migrations/0006_atomic_match_completion.sql` | Adds `complete_match`, `reopen_match`, `apply_match_placements`; replaces `guard_staff_match_update` | All earlier Supabase **and** drizzle migrations 0000–0005 already applied |

Rules:
- Run step 1 then step 2, each as one script in the SQL editor, and wait for "Success".
- **Run both BEFORE deploying the new front end.** The currently-live site keeps working with both applied: it does direct updates, which the replaced guard still allows exactly as before (only an extra transaction-local bypass was added).
- Do not run 0006 before drizzle 0000–0005: 0000 redefines the same guard function and would overwrite it.

### Verify after each step (read-only queries)
```sql
-- step 1
select policyname from pg_policies where schemaname='storage' and policyname like 'Organisers % team logos';  -- expect 3 rows
-- step 2
select proname from pg_proc where proname in ('complete_match','reopen_match','apply_match_placements') order by 1; -- expect 3 rows
select prosrc like '%match_engine%' from pg_proc where proname='guard_staff_match_update';                      -- expect true
select has_function_privilege('anon','public.complete_match(uuid,integer,integer,text,uuid,jsonb)','execute');    -- expect false
```

## 2. Rollback

| Situation | Action |
|---|---|
| Front end misbehaves after deploy | Netlify → Deploys → previous deploy → **Publish deploy**. Database can stay as is (old front end works with both migrations applied). |
| Step 2 must be undone | First roll the front end back (above), then run `scripts/rollback/rollback-0006-atomic-match-completion.sql`. |
| Step 1 must be undone | Run `scripts/rollback/rollback-0007-team-logo-storage.sql` any time. Uploaded logos stay. |
| Roll back both | 0006 rollback first (after front-end rollback), then the logo rollback. |

Both rollbacks and a rollback→re-apply round trip were executed against a local scratch Postgres: functions/policies disappear, the original guard returns, the trigger stays attached, and re-applying works. Rollbacks never alter match results or team placements already saved.

Not rollback-able: anything a user did through the new features (e.g. logos uploaded, matches completed). That data is ordinary rows and remains valid under the old schema.

## 3. Netlify environment variables

Set in Netlify → Site configuration → Environment variables (scope: all contexts for production; use **different** values for the staging site):

| Variable | Value | Secret? |
|---|---|---|
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` | No (public, ships in the browser bundle) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | the project's publishable / anon key | No (public by design; protected by RLS) |
| `VITE_SUPABASE_PROJECT_ID` | `<project-ref>` | No |

Never set: a service-role / secret key, a database password, or a Cloudinary API secret. `.env` is no longer committed, so these must exist in Netlify before the build.

Production project ref (from the previously committed config): `aqhkiooqeocjdjyravjd`. Confirm in Supabase → Project settings → General → Reference ID.

### How to verify they point at the right project
1. **Before building** (any machine with the same values): 
   `VITE_SUPABASE_URL=… VITE_SUPABASE_PROJECT_ID=… VITE_SUPABASE_PUBLISHABLE_KEY=… npm run check:env -- --expect aqhkiooqeocjdjyravjd`
   It prints PASS/FAIL lines (never the values) and checks: all three set, URL is `https://<ref>.supabase.co`, URL ref equals project id, the key is a publishable/anon key (fails on any secret or `service_role` key) and, for JWT-style keys, belongs to the same project.
2. **After deploy**: open the live site → browser DevTools → Network → filter `supabase.co`. Every request host must start with the production ref. Staging builds must show the staging ref and never the production one.
3. **Behaviour check**: staging must not show OEISC/production tournaments, and production must not show `STG …` organisations.
4. Netlify → Deploys → deploy log: confirm the build used the context you expect (production vs deploy preview).

## 4. Release sequence (after staging passes and you approve)

1. Confirm backup and env check (above).
2. Run migration step 1, verify. Run migration step 2, verify.
3. Merge the approved PR into `main` (nothing is merged without your explicit approval). Netlify builds from `main`.
4. Smoke test on production with **your own** account (no destructive actions): home page loads with new branding; `/admin/login` signs in; open a tournament; complete **one** match in a throwaway DRAFT tournament (e.g. the OEISC TEST events) and confirm the winner appears in the next fixture; upload a team logo for a TEST team.
5. If anything fails, follow section 2.

## 5. Known limits at release
- Live E2E has been run only on a local scratch database, not on staging or production.
- Adding scorers/referees is not self-service (see `docs/MEMBER_MANAGEMENT.md`).
- Remaining dependency advisories are build/test tooling (see `docs/SECURITY_REPORT.md`).

## 6. Production status (recorded 29 Dec 2026)

Both migrations were applied to the production Lovable Cloud database (project "Build Together", ref `aqhkiooqeocjdjyravjd`) through the Lovable database tool, with the exact SQL of both files, and verified: 5 functions present, anon cannot execute any, guard trigger enabled, 3 logo policies present, row counts before/after identical (organisations 3, members 4, events 2, teams 18, matches 49, user_roles 2).

Lovable warns these changes are not recorded in its own migration history. Both repo files are written to be safe to run again (CREATE OR REPLACE / DROP POLICY IF EXISTS), so a re-run after merge is harmless. If a later Lovable migration still fails with "already exists", contact Lovable support.
