# Tenant setup scripts

Data scripts for specific tenants. They are **not** schema migrations and are never run automatically.
Platform schema lives in `drizzle/migrations`.

## OEISC Season 1 (TEST)

| File | Purpose |
| --- | --- |
| `oeisc-2027-audit.sql` | Read-only checks. Run before and after seeding. |
| `oeisc-2027-season1-test.sql` | Idempotent seed of disciplines, school teams, athletes, captains and fixtures. |

### Run order

1. Run `oeisc-2027-audit.sql` block by block. Confirm one OEISC organisation owned by
   `danielmarvelous050@gmail.com`, one Oredo–Egor event, Super Admin present, and **no rows in block 5**.
2. Run `oeisc-2027-season1-test.sql` once, as a privileged role, in the backend SQL runner.
   It is a single `DO` block, so it either completes or changes nothing.
3. Run `oeisc-2027-audit.sql` again and compare with the "expected" numbers in its comments.

Re-running is safe: it only adds what is missing and prints `New rows - ... 0` when nothing was needed.

### If it stops

| Message | Meaning | What to do |
| --- | --- | --- |
| `Expected exactly one organisation…` / `…event…, found N` | The lookup was ambiguous or empty. | Fix the name in the dashboard, or tell Claude what the real name is. Nothing was written. |
| `School teams already exist in this event outside the seeded disciplines` | Duplicate risk. | Review audit block 5. Remove or reassign them yourself, or run `SET oeisc.allow_existing_teams = 'on';` first. |
| `Phase 1 schema … is not applied` | `0005_phase1_tournament_foundation` is missing. | Apply it first. |

### What it does not do

Never changes users, roles, ownership, organisations, other events, or existing teams/players/matches.
Never sets scores, winners, dates or venues. Never publishes or changes the lifecycle of the event.
Everything it creates is marked `(TEST)` / `test_data` / `TEST fixture`.

### Removing the TEST data later

Every seeded row is tied to the event's seeded disciplines (`tournament_disciplines.config->>'test_data' = 'true'`).
Deleting those disciplines' teams, groups and matches removes it. Ask Claude for a reviewed removal script rather
than deleting by hand.
