# Sportified upgrade: gap analysis and phased plan

No project named "Build Together" turned up in the workspace search, so this analysis covers the project open here (Sportified). Its code was read in this session. The code still points at the old backend.

## 1. Existing and working (keep)
- Public pages: home, events, event page (bracket, groups, predictions, leaderboard tabs), matches, fixtures, gallery, team profile, about, profile, login/forgot/reset password.
- Three separate areas: public viewer, organiser (`/organizer`), super-admin (`/super-admin`), with lazy-loaded routes and guards. The floating dashboard button shows only to managers.
- Sport profiles for 10 sports: draws, points, tie-breakers, winner direction, timeline event types.
- Standings engine, round robin / league, single elimination with byes, fixture lock, manual fixture create/edit/swap/delete.
- Match lifecycle with manual statuses (live, half-time, completed, walkover, postponed, etc.). Score updates do not finish a match.
- Event-specific leaderboard view, prediction UI with edit/undo before deadline, reactions, match timeline, notifications, squads/players, Cloudinary gallery uploads.
- Role/access management screen, audit log, admin-users and export-event functions, AI match summaries.
- Dark/light theme and the current visual identity.

## 2. Partially implemented
- Group stage + knockout: group generation and seeding code was added last session. It has not been tested, and it uses the football profile instead of the event's sport.
- Double elimination: losers-bracket routing was added but not verified. The losers bracket layout is still simplified.
- Swiss: round 1 plus a pairing helper. No organiser button triggers later rounds.
- Live Control now calls the shared finish logic (not tested).
- Organisation roles (organizer/staff/viewer/referee/media/volunteer) exist, but owner/admin/manager are not separate and staff permissions are not granular.
- One user resolves to only one managed organisation in the app, so multi-organisation switching is missing.
- Branding cleanup: copy is fixed, but some audience wording ("department") remains.

## 3. Missing
- YouTube Live embed (no stream URL / live toggle exists in this code).
- An organisation switcher and an organisation/event picker that clearly scopes every organiser screen.
- A guided event setup flow for non-technical organisers (event, sport, format, teams, groups, fixtures, publish).
- An event publish / draft flag controlling public visibility.
- Moderation tools for super admin (photos, reactions, usernames).
- Automated test coverage for permissions, scoring, brackets and prediction points.

## 4. Outdated architecture / assumptions
- 24 migrations target the deleted backend. The schema evolved by patching, so it has drift and leftovers (legacy columns like `teams.department`/`roster`, mixed bracket names `main`/`knockout`).
- The login screen's "claim first admin" path and the team page call database checks directly from the browser; last session's security fix revoked those, so they break.
- Many queries use `select("*")` despite the performance goal.
- Admin pages live under `src/pages/admin` but are mounted in both shells, which is confusing.
- `user_roles` only distinguishes `admin` vs `user`; organisation roles are a separate enum, which is fine but must be documented.

## 5. Regression / migration risks
- A fresh backend means zero users: the first super admin must be created deliberately (no open "claim admin" in production).
- Recreating triggers twice previously caused double points; the new schema must define each trigger once.
- Realtime subscriptions without filters could leak or cost money; RLS must cover every realtime table.
- Changing bracket naming can break existing bracket/group views and tests.
- Cloudinary uploads depend on unsigned presets; the keys must be re-entered for the new setup.

## Phased plan

### Phase 0: Stabilise (small, safe)
- Fix the login first-admin flow and team page check via a small permission function exposed safely (`can_manage_event` re-granted to signed-in users only, `admin_exists`/claim replaced by a one-time bootstrap through the admin function).
- Run type check, lint, tests, build; fix failures.

### Phase 1: Fresh backend schema (one consolidated baseline migration)
Tables: organizations, organization_members, profiles, user_roles, events (with sport, format, status, is_published, stream_url, stream_live), groups, teams, players, matches, match_events, predictions, points, notifications, event_photos, match_reactions, audit_log, app_config.
- Every table gets its access grants plus RLS.
- Helper checks: is_super_admin, org_role_at_least(org, role), can_manage_event, can_staff_event.
- Triggers: result derivation, award points (unique per user/match/reason), notifications, updated_at, profile on signup.
- Views: event_leaderboard (scoped per event).
- Realtime on matches, match_events, reactions, notifications with filtered subscriptions.

### Phase 2: Roles and permissions
- Platform: super_admin (inherits everything).
- Organisation: owner > admin > manager > staff (scorer/media/volunteer limited); viewer = public.
- RLS rules: public reads only published events; managers write only within their org; staff limited to scores/status/timeline/media; predictions own-only until revealed.
- Last-super-admin and self-demotion guards stay in the admin function.

### Phase 3: Frontend integration
- Regenerate types, remove `as any`/`select("*")` where touched.
- Auth context supports multiple organisations plus an org switcher; all organiser screens scope to the selected org/event.
- Role-based landing: super admin → `/super-admin`, org roles → `/organizer`, others → public.

### Phase 4: Tournament workflows
- Guided setup wizard reusing existing forms.
- Finish group + knockout (event sport profile, qualification, cross-seeding), double elimination routing, Swiss "pair next round" button.
- Manual fixtures and locks always preserved; regeneration only on explicit confirm.

### Phase 5: Public experience and live
- Event page: stream embed shown when organiser toggles live (YouTube embed URL only, no API).
- Published-only discovery, per-event predictions/leaderboard/gallery.

### Phase 6: Media
- Keep Cloudinary (already integrated) for gallery; use Storage for team logos (bucket already used). No migration of providers.

### Phase 7: Super-admin operations
- Org/event/user/role management (exists), plus a moderation queue and audit log filters.

### Phase 8: Testing and deployment readiness
- Unit tests: outcome resolution, standings tie-breakers, bracket/round counts, final = 1 match, Swiss no-rematch, seeding.
- Database tests: signed-out vs user vs other user vs organiser vs super admin access checks; points awarded once.
- Clearly labelled TEST dataset (1 org, 2 groups × 4 teams, knockout, predictions) and one browser walk-through to champion.
- Type check, lint, build, security scan clean; then publish and GitHub sync.

## Technical notes
- Do one baseline migration rather than replaying 24 old ones.
- Keep realtime filtered per event; keep predictions free (no money fields).
- Questions to settle during Phase 1: separate owner/admin/manager permissions, and whether staff may upload media.
