# Sportified roadmap

## Done
- [x] Restore access-rule helpers broken by last security change
- [x] Remove public "claim first admin"; secure owner-email bootstrap
- [x] Draft/publish, archive/restore audit trail, public pages show published only
- [x] Staff roles (owner/admin/manager/organizer; staff/scorer/referee; media; volunteer) enforced in the database
- [x] Multi-organisation membership + organisation switcher
- [x] YouTube Live embed (manual status, no API)
- [x] Server-side prediction cutoff at kick-off; draws refused where impossible
- [x] Per-tournament leaderboard with accuracy; homepage leaderboard scoped to one tournament
- [x] Group stage → seeded knockout using the event's sport; Swiss "pair next round" button
- [x] Rule tests (results, Swiss, seeding, byes, YouTube links)

## Open
- [ ] SPORTIFIED visual system: tokens, type, controls, cards, states, responsive tables/dialogs
- [ ] Public redesign: shell, home, discovery, matches, event centre, engagement pages
- [ ] Organiser redesign: shell, dashboard, tournament operations and mobile controls
- [ ] Super Admin redesign: distinct platform shell, dashboard and management pages
- [ ] Verify redesigned routes on desktop/mobile; run typecheck, tests, ESLint and build
- [ ] Guided "new tournament" wizard (event → sport → format → teams → groups → fixtures → publish)
- [ ] Sport-specific score forms (sets for volleyball/tennis, times for athletics)
- [ ] Super-admin moderation queue (photos, reactions, usernames)
- [ ] Double-elimination losers-bracket layout on the public page
- [ ] Signed-in browser walk-through to champion with TEST data
- [ ] Clear 84 pre-existing lint errors (mostly loose `any` types)
- [ ] Cloudinary: enter cloud name + unsigned upload preset in Super Admin → Settings
