# Sportlified supervised-pilot release report

Status: **READY FOR STAGING TEST. NOT approved for merge or deploy.** Merge and deploy wait for the staging evidence and your explicit approval.

## 1. Branches and how they relate (nothing is lost)

```
main (6bf0525) ── 7c85a89 ── bbfe719 ── … 6 commits … ── feature/product-readiness
                  └────────── feature/oeisc-season1-test-setup ┘
```
- `feature/oeisc-season1-test-setup` = 2 commits on top of `main`: OEISC TEST seed/audit SQL, runbook and mock-competition tests. **No application code.** 7 files, additive.
- `feature/product-readiness` is **stacked on top of it** (verified: the OEISC branch is an ancestor). It contains every OEISC commit plus 6 release commits. Merging `product-readiness` alone therefore includes the OEISC work; nothing from either branch can be overwritten.
- Recommended merge order (you open/approve the PRs; my GitHub token is invalid so I cannot):
  1. PR `feature/oeisc-season1-test-setup` → `main`. Safe to merge early; it changes no app behaviour. Use **"Create a merge commit"**, not squash or rebase, so the second PR does not show duplicate commits.
  2. PR `feature/product-readiness` → `main` after staging passes and the migrations are applied. Its diff shrinks to the 6 release commits.
  Compare links: `…/compare/main...feature/oeisc-season1-test-setup` and `…/compare/main...feature/product-readiness`.
- Running the OEISC seed on production is separate and still yours to do (`scripts/setup/oeisc-2027-clean-test.sql`, idempotent).
- Remote branches `v0/starprinze-*` were left untouched.

## 2. What is complete (with evidence)

| Item | Status | Evidence |
|---|---|---|
| Organiser sign-in, role landing, guards | COMPLETED (local) | 25 unit/component tests (landing per role, redirect safety, guard cases) |
| Atomic result + knockout advance, reopen, error display | COMPLETED (local) | 34 database checks on a scratch Postgres incl. every role, org isolation, rollback on refusal; engine tests: single elim, double elim, **group → knockout**, reopen, draw refusal |
| Team logo storage for organisers | COMPLETED (local) | 13 database checks incl. other-org, media, anon refusals |
| Fixtures status filter, loading/empty/error | COMPLETED | 4 component tests incl. retry after error |
| League/round-robin presentation | COMPLETED | component test: matchdays, no knockout labels |
| Rebrand, palette, homepage, metadata, icons | COMPLETED | built; rendered desktop/mobile, light/dark (visual check on sample data) |
| Security hygiene | COMPLETED | `docs/SECURITY_REPORT.md`; history scan: no private credentials |
| Deployment runbook, rollback scripts | COMPLETED | rollback → re-apply round trip executed locally |
| Staging seed script, env checker | COMPLETED | seed run locally: guard refusal, success, idempotent; env checker pass/fail cases |
| Scorer role offered in Super Admin → Users | COMPLETED | one-line UI addition |
| Member management for organisation owners | PROPOSED, not built | `docs/MEMBER_MANAGEMENT.md` — awaiting approval |

Test totals at the release commit: type-check clean, lint clean, **125 unit/component tests (18 files) pass**, production build succeeds, **47 database checks pass (34 + 13)**, all on local scratch Postgres, not live.

## 3. Migration status
| Migration | Local | Staging | Production |
|---|---|---|---|
| `supabase/migrations/20261228100000_team_logo_storage_for_organisers.sql` | applied + tested | NOT APPLIED | NOT APPLIED |
| `drizzle/migrations/0006_atomic_match_completion.sql` | applied + tested | NOT APPLIED | NOT APPLIED |
Order, verification queries and rollback: `docs/DEPLOYMENT_RUNBOOK.md`.

## 4. Outstanding blockers
1. **Staging E2E not yet run** — needs a staging backend, Netlify staging site and test accounts (`docs/STAGING_E2E_PLAN.md`, `scripts/staging/seed-staging.sql`). I have no network path to any Supabase/Netlify host from the build sandbox. This is the gate for merge.
2. **Netlify env vars** must be confirmed present before the first build without `.env` (`npm run check:env`).
3. **Scorers/referees are added by a Super Admin only** (app or SQL). Acceptable for a supervised pilot; the owner-facing Members page is the proposed fix.
4. PRs for both branches still need to be opened by you.

## 5. Known limitations (honest list)
- Scoring is a single score per side; set-by-set (volleyball/table tennis) is not available.
- Team/player self-registration, fan notifications and athletics are not available and are not advertised.
- Live badge stays red by decision.
- Homepage screenshots are of a sample tournament with invented house names (labelled).
- Dependency advisories remain in build/test tooling only (`docs/SECURITY_REPORT.md`).
- TypeScript strict mode is still off; React Query unused; notification bell not mounted.
- Some earlier visual checks used the sandbox's fallback rendering; confirm fonts on a real device in staging.

## 6. Exact release commit
See the commit recorded in the hand-off message and `git log -1` on `feature/product-readiness`. This report is part of that commit's tree, so it cites the commit by branch; the hash is stated in the reply and must be the one Netlify builds and staging tests.

## 7. Approval requested (not before staging passes)
1. Run staging E2E and return the evidence file.
2. Approve migration order for production.
3. Approve merging the two PRs in the order above.
4. Approve deployment of the exact release commit.
