# Sportified — setup & deployment

## Backend
Runs on Lovable Cloud (database, auth, storage, realtime, functions). The browser only uses the public URL and publishable key in `.env`; data is protected by row-level security.

## Auth redirect URLs
Add your site URL and `<site>/reset-password` as allowed redirect URLs (preview, published and any custom domain).

## First Super Admin
`uwemmarvelous6@gmail.com` is granted Super Admin automatically once that account's email is confirmed. There is no public "claim admin" button. Further admins are granted from Super Admin → Roles & Permissions.

## Media
- Gallery: Cloudinary unsigned upload widget. Set `cloudinary_cloud_name` and `cloudinary_upload_preset` in Super Admin → Settings. Both are public values; never put the Cloudinary API secret in the app.
- Team logos / event photos: storage buckets `team-logos`, `event-photos`.
- Live streams: YouTube links embedded only (manual Scheduled / Live / Ended). No YouTube API.

## Netlify
Build command `npm run build`, publish directory `dist`, SPA redirect `/* /index.html 200`, env vars `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`.

## Verification checklist
- Signed out: only published tournaments visible; predicting asks to sign in.
- Viewer: can predict until kick-off; cannot see others' picks until the match closes.
- Scorer: can update scores and match events in their organisation only.
- Organiser: can create/publish/archive tournaments in their organisation only.
- Super Admin: full access everywhere.
- Updating a score never finishes a match; Finish awards +10 once per correct pick.
