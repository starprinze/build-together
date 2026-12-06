# Sportified launch checklist

## Verified foundations
- [x] Existing backend, accounts, tournaments and storage preserved
- [x] Secure owner-email Super Admin bootstrap; no public admin claim
- [x] Draft/publish and archive/restore rules; public pages show published tournaments only
- [x] Organisation-scoped staff roles and multi-organisation switcher
- [x] Event-specific prediction cutoff, scoring and leaderboard rules
- [x] Group-to-knockout seeding, Swiss pairing and double-elimination bracket sections
- [x] Sportified visual system and redesigned primary public/dashboard routes

## Current launch pass
- [ ] Re-run production build, TypeScript, ESLint, tests and security scan
- [ ] Fix public organisation exposure; review remaining security findings
- [ ] Verify public discovery/details, reactions and gallery while signed out
- [ ] Verify sign-in, intended Super Admin access and mobile navigation
- [ ] Verify organisation isolation/switching and organiser setup with isolated TEST data
- [ ] Verify teams/fixtures, manual live lifecycle and archive/restore/delete permissions
- [ ] Verify prediction cutoff, +10/0 scoring, idempotency and event leaderboards
- [ ] Add Netlify build, SPA fallback, environment and auth-redirect documentation
- [ ] Re-run every check after fixes, commit and report unresolved limitations

## Explicit non-launch scope
- [ ] Guided new-tournament wizard
- [ ] Set-by-set scoring and athletics/chess/esports support (unavailable in new-tournament picker)
- [ ] Super-admin moderation queue
- [ ] Cloudinary values must be configured in Super Admin → Settings before gallery uploads
