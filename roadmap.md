# Sportlified launch checklist

## Verified foundations
- [x] Existing backend, accounts, tournaments and storage preserved
- [x] Secure owner-email Super Admin bootstrap; no public admin claim
- [x] Draft/publish and archive/restore rules; public pages show published tournaments only
- [x] Organisation-scoped staff roles and multi-organisation switcher
- [x] Event-specific prediction cutoff, scoring and leaderboard rules
- [x] Group-to-knockout seeding, Swiss pairing and double-elimination bracket sections
- [x] Sportlified visual system and redesigned primary public/dashboard routes

## Current launch pass
- [x] Re-run production build, TypeScript, ESLint, tests and security scan
- [x] Fix public organisation exposure; review remaining security findings
- [x] Verify public discovery/details, reactions and gallery while signed out
- [x] Verify public mobile navigation; signed-in flows remain unverified without an existing session
- [x] Use read-only policy checks and existing automated tests for organisation, lifecycle and prediction rules
- [x] No test users, TEST data or approval requests created
- [x] Add Netlify build, SPA fallback, environment and auth-redirect documentation
- [x] Re-run every check after fixes; final commit and unresolved limitations included in launch report

## Explicit non-launch scope
- [ ] Guided new-tournament wizard
- [ ] Set-by-set scoring and athletics/chess/esports support (unavailable in new-tournament picker)
- [ ] Super-admin moderation queue
- [ ] Cloudinary values must be configured in Super Admin → Settings before gallery uploads
