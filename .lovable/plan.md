# Phase 1 — Multi-discipline tournament foundation, organisation setup, lifecycle

Scope: schema + RLS + minimal organiser create/edit/lifecycle UI. Out of scope: school registration, athletes, sport-specific scoring, dashboards, public redesign.

## Confirmed current state (read this turn)
- 4 events: 3 `upcoming`+published, 1 `completed`+published. 3 of 4 have no `organization_id` (only Super Admin can manage them today).
- 2 organisations exist (FACULTY OF EDUCATION, Sportified). No OEISC organisation yet.
- Event policies: public read = `is_published AND status <> 'archived'`, or managers/staff of the org; insert/update via `can_manage_org`; Super Admin via `has_role(admin)`.
- Migrations: 27 legacy files in `supabase/migrations` (historical, already applied) and 5 in `drizzle/migrations` (0000–0004, journal-tracked). `drizzle/schema.ts` blank by design.

## Migration source of truth
- Authoritative from now on: `drizzle/migrations`, written only through the migration tool, appended as 0005, 0006, ...
- `supabase/migrations` is frozen history: never edited, never re-applied, no new files.
- `drizzle/schema.ts` stays blank; no ORM models. Recorded as a rule in AGENTS.md.
- Every migration is additive: no DROP, TRUNCATE, RENAME, type change, or required column without default.

## Schema changes

### 0005_org_profile_fields — `organizations` (all nullable)
- `org_type text` (validated by trigger against: school, university, club, academy, church, community, company, association, sports_organization, independent, other)
- `city text`, `state_region text`, `country text`

### 0006_tournament_lifecycle — `events`
- New enum `tournament_lifecycle`: draft, registration_open, registration_closed, upcoming, active, completed, cancelled.
- `lifecycle tournament_lifecycle` nullable, backfilled then defaulted to `draft`.
- `season_label text`, `season_year integer`, `city text`, `state_region text`, `country text`
- `registration_capacity integer` (trigger: null or > 0)
- `registration_fee_minor bigint` (kobo/cents; trigger: null or >= 0), `currency char(3)` (trigger: ISO-like uppercase 3 letters)
- `registration_opens_at`, `registration_closes_at timestamptz` (trigger: opens < closes)
- `slug text`, unique per org: unique index `(organization_id, slug)` where slug is not null.
- Indexes: `(organization_id, lifecycle)`, `(lifecycle)` partial where published.
- `is_published` and legacy `status` are kept unchanged and still enforced by RLS.

Backfill mapping (legacy → lifecycle), also used by the compatibility trigger:
```text
upcoming  -> upcoming
ongoing   -> active
completed -> completed
archived  -> completed   (archived stays a separate flag via status/archived_at)
```
Compatibility trigger (BEFORE INSERT/UPDATE): when only `status` changes, derive `lifecycle`; when `lifecycle` changes, derive `status` (draft/registration_*/upcoming → upcoming, active → ongoing, completed/cancelled → completed). Archive remains its own action and is orthogonal to lifecycle. Existing pages that read `status` keep working.

### 0007_tournament_disciplines — new table `tournament_disciplines`
- `id uuid pk`, `event_id uuid not null fk events on delete cascade`, `sport text not null`, `name text not null` (e.g. "Football – Boys U17"), `category text` (gender/age/division, free text), `format fixture_format not null default 'single_elim'`, `registration_capacity integer`, `sort_order int default 0`, `is_default boolean default false`, `config jsonb not null default '{}'`, `created_at`, `updated_at`.
- Unique `(event_id, name)`; partial unique `(event_id) where is_default` (one default per event); index `(event_id, sort_order)`.
- Backfill: one default discipline per existing event from `events.sport` + `events.format` (idempotent `ON CONFLICT DO NOTHING`).
- Legacy link columns (nullable) for later phases: `discipline_id uuid fk` on `teams`, `groups`, `matches`; backfilled to the event's default discipline; indexed. Nothing in Phase 1 requires them; existing queries ignore them.
- Insert trigger on `events`: auto-create the default discipline from `sport`/`format` so legacy create flows remain single-sport-compatible.

### 0008_tenant_rls — policies
- `tournament_disciplines`: SELECT `TO anon` where `event_is_public(event_id)`; SELECT `TO authenticated` where public OR `can_manage_event(event_id)` OR staff role; INSERT/UPDATE/DELETE `TO authenticated` with `can_manage_event(event_id)`. Super Admin inherits through `can_manage_org`.
- `events` SELECT tightened additively: public visibility also requires `lifecycle <> 'draft'` (draft is never public even if `is_published` was set). Replaces the existing SELECT policy with an equivalent plus this condition; no other rule loosened.
- New `event_lifecycle_guard` trigger: only org managers/Super Admin may change `lifecycle`; validates transitions; writes `audit_log` (`event.lifecycle_changed`, from/to).
- Org-less legacy events: unchanged (Super Admin only). See decision D1.

## Lifecycle transition rules
```text
draft -> registration_open | upcoming | cancelled
registration_open -> registration_closed | cancelled
registration_closed -> registration_open | upcoming | cancelled
upcoming -> active | cancelled | registration_open
active -> completed | cancelled
completed -> (terminal; Super Admin may reopen to active, audited)
cancelled -> draft (Super Admin only, audited)
```
- Publishing (`is_published = true`) is refused while lifecycle = draft.
- registration_open requires capacity set; fee/currency optional (free tournaments allowed).
- Same rules live in `src/lib/tournamentLifecycle.ts` (UI hints + tests) and the DB trigger (enforcement).

## Seed strategy (OEISC)
Not a migration and not automatic. Delivered as an idempotent SQL setup function `public.setup_oeisc_season1()` is NOT used either, because it would hardcode a tenant into platform schema. Instead:
- A versioned script `scripts/setup/oeisc-2027.sql` (keyed on org slug `oeisc` and event slug `oredo-egor-inter-school-2027`), using `INSERT ... ON CONFLICT DO NOTHING` / `WHERE NOT EXISTS`, run once after D2/D3 are answered.
- Creates: org "OEISC Organizing Committee", type sports_organization, Benin City, Edo State, Nigeria; event "Oredo–Egor Inter-School Sports Championship", Season 1, 2027, lifecycle draft, unpublished, capacity 16, fee 3000000 kobo, NGN.
- Disciplines created only once the user lists them (D4).
- Values live only in that script, never in app logic.

## Frontend changes (minimal)
- `src/lib/tournamentLifecycle.ts` (new): states, labels, allowed transitions, legacy mapping, money formatting from minor units.
- `src/lib/disciplines.ts` (new): load/save disciplines for an event.
- `src/pages/admin/AdminOrganizations.tsx`: org type + city/state/country fields.
- `src/pages/admin/AdminEvents.tsx`: season, location, registration capacity/fee/currency/dates, lifecycle control showing only allowed next states, discipline list editor (add/rename/reorder/remove; format per discipline).
- Public lists (`Events.tsx`, `Index.tsx`, `TournamentCard.tsx`): label text only from lifecycle when present; no layout change.

## Tests (vitest)
- `tournamentLifecycle.test.ts`: every allowed/denied transition; publish blocked in draft; legacy status → lifecycle mapping.
- `disciplines.test.ts`: legacy event yields exactly one default discipline; multiple disciplines with distinct sport/format; one-default rule.
- `phase1Migrations.test.ts`: migrations contain no DROP/TRUNCATE/RENAME; draft excluded from public policy; discipline policies use `can_manage_event`.
- `oeiscSetup.test.ts`: script is guarded by ON CONFLICT/NOT EXISTS and contains no platform-logic coupling.
- Read-only live checks after migration: anon sees no draft events/disciplines; backfill row counts match event count.
- Authenticated tenant isolation remains unverified end to end without an existing session (stated honestly).

## Risks
- Two status fields can drift; mitigated by the single sync trigger and tests.
- Tightening public SELECT could hide an event if any published row is backfilled to draft — backfill never yields draft, so the 4 current events stay visible.
- `discipline_id` columns unused this phase; harmless but must be wired in Phase 2.

## Rollback
- Each migration is additive; rollback = a new forward migration that drops the new triggers, restores the previous events SELECT policy text (saved verbatim in the migration comment), and marks new columns/table DEPRECATED. No data loss; legacy `status`/`is_published` keep working throughout.

## Decisions needed from you
- D1: The 3 tournaments without an organisation — leave Super Admin-only, or assign them to an organisation (which)?
- D2: Who owns the OEISC organisation — `uwemmarvelous6@gmail.com` or another existing account (email)?
- D3: Run the OEISC setup now (draft, unpublished) or wait until disciplines are confirmed?
- D4: OEISC discipline list (sport, name, category e.g. Boys/Girls U15, format, per-discipline capacity if different from 16).
- D5: Is the ₦30,000 fee per school for the whole championship, or per discipline entry?
- D6: Should completed tournaments be reopenable by Super Admin (proposed yes, audited)?
