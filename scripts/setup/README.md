# Tenant setup scripts

Data scripts for specific tenants. They are **not** schema migrations and are never run automatically.
Platform schema lives in `drizzle/migrations`.

## OEISC Season 1 (TEST) – clean mock competition

| File | Purpose |
| --- | --- |
| `oeisc-2027-clean-test.sql` | Idempotent build of four separate TEST events, with schools, squads, captains and group fixtures. |
| `oeisc-2027-audit.sql` | Read-only checks. Run before and after. |

### What it builds

Four draft, unpublished events in the existing **OEISC Organizing Committee**, next to the existing
"Oredo–Egor … Season 1 (TEST)" event, which it does not touch:

| Event | Sport | Entries | Squads | Group fixtures |
| --- | --- | --- | --- | --- |
| OEISC Season 1 (TEST) – Boys' Football | Football | the 10 schools | 16 each, 1 captain per team | Group A + Group B of 5, 20 |
| OEISC Season 1 (TEST) – Girls' Volleyball | Volleyball | the 10 schools | 12 each, 1 captain per team | Group A + Group B of 5, 20 |
| OEISC Season 1 (TEST) – Boys' Table Tennis | Table Tennis | 10 individuals, one per school | 1 | Group A + Group B of 5, 20 |
| OEISC Season 1 (TEST) – Girls' Table Tennis | Table Tennis | 10 individuals, one per school | 1 | Group A + Group B of 5, 20 |

Top 2 from each group qualify. After the group stage, press **Build knockout from groups** on the event's
Fixtures page: the app creates the 2 semifinals and the final itself (23 matches per event in total).
Athletics is not included; it needs a heats-and-finals system that does not exist yet.

### Why separate events

The fixture, scoring and standings engine reads one sport and one format per event and builds the knockout
from every group in that event. Two sports in one event would merge into a single knockout and score under
the wrong sport rules, so one event per sport is the only layout the current engine runs correctly end to end.

### Run order (backend SQL runner, as a privileged role)

1. Run `oeisc-2027-audit.sql`. Block 1 must show one OEISC organisation owned by
   `danielmarvelous050@gmail.com`, block 2 the Super Admin, block 3 exactly one existing Season 1 event.
2. Run `oeisc-2027-clean-test.sql` once. It is a single `DO` block: it completes or changes nothing.
3. Run `oeisc-2027-audit.sql` again and compare with the "expected" comments.

Re-running is safe: it only adds what is missing and reports `New rows - ... 0` when nothing was needed.

### What it never does

Never changes users, roles, ownership, the organisation, the existing Season 1 event or its teams,
players, fixtures and results, or any other event. Never deletes anything except the "team registered"
notifications created for the teams it inserts. Never publishes an event. Never sets scores, winners,
dates or venues. Fixtures are inserted as manual (`generated = false`), so **Generate group stage** cannot
silently replace them. Everything it creates is marked `(TEST)`.

### If it stops

| Message | Meaning |
| --- | --- |
| `Expected exactly one organisation…` / `…championship event…, found N` | The lookup was empty or ambiguous. Nothing was written. |
| `Phase 1 schema … is not applied` | Apply `0005_phase1_tournament_foundation` first. |
| `… Group X has N fixtures …` / `… have no captain` | A consistency check failed and everything was rolled back. |

### Tests

`src/lib/oeiscSetup.test.ts` pins the safety promises above. `src/lib/oeiscMockCompetition.test.ts` runs a
full mock competition (scoring, standings, qualification, semifinals, final) through the real engine on the
rows the script produces (`src/test/fixtures/oeisc-clean-test.json`), and proves the existing 110 fixtures
are untouched.

### Earlier draft

An earlier draft of this setup (commit `7c85a89`) put all sports in the existing event as disciplines. It is
superseded and removed. If it was ever run against the live database, its rows are tagged `(TEST)` inside the
existing event; ask for a reviewed removal script rather than deleting by hand.
