# Sportlified — Netlify deployment

## Current architecture

Sportlified is a React 18 + Vite 5 single-page application. The existing Lovable Cloud backend provides authentication, the database, row-level security, storage, realtime and edge functions. Netlify hosts only the frontend build; it does not replace or duplicate the backend.

The production frontend is currently served from the prebuilt files in `release/` (release 6ed3056), not built from `src`. No server-side application runs on Netlify.

## Required Netlify settings

The repository root contains `netlify.toml` with these settings:

- **Build command:** none needed; it only prints a message (use `npm run build` to build from source again)
- **Publish directory:** `release` (use `dist` to build from source again)
- **Node version:** 20
- **SPA fallback:** `/*` serves `/index.html` with status 200, without overriding real files

When importing the repository, Netlify reads this file automatically. If settings are entered manually instead, use the same values.

## Required environment variables

Add all three variables in **Netlify → Site configuration → Environment variables**, for the Production context (and Deploy Previews if those should use the same backend):

| Variable | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` | Public URL of the existing Lovable Cloud backend |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Public browser/publishable key for that backend |
| `VITE_SUPABASE_PROJECT_ID` | Existing backend project identifier used by the integration |

Use the values already configured for this project. `.env.example` lists the required names with intentionally blank values. These Vite values are embedded in the browser bundle at build time, so a production deploy is required after changing them.

**Never** put a service-role key, database password, Cloudinary API secret or any other private credential in Netlify `VITE_*` variables, frontend source, or a committed `.env` file.

## Authentication redirects

Keep the existing Lovable Cloud authentication settings and add the Netlify site's allowed redirect URLs:

- `https://<your-netlify-site>/*` for sign-in and OAuth return URLs
- `https://<your-netlify-site>/reset-password` for password recovery
- Add the equivalent custom-domain URLs if a custom domain is connected

The callback path used by the app must remain on the same public origin as the Netlify site. Do not redirect OAuth directly to an organiser or Super Admin page. Test sign-in and password reset on the deployed Netlify URL before inviting users.

## Media configuration

- Gallery uploads use the Cloudinary unsigned upload widget. Configure `cloudinary_cloud_name` and `cloudinary_upload_preset` in **Super Admin → Settings**. These are public upload-widget values, not API secrets.
- Team logos and event photos use the existing public `team-logos` and `event-photos` storage buckets.
- Live streams support manually managed YouTube embeds only; there is no YouTube API integration.

## Local verification before deployment

Run these commands from the repository root:

```sh
npm run build
npx tsc -b --noEmit
npm run lint
npm test
```

In the Lovable workspace, the equivalent TypeScript command is `oj typecheck -b --noEmit`. Do not treat a successful frontend build as proof that signed-in backend workflows were tested.

## Post-deployment checks

On the Netlify URL, verify at minimum:

1. Public tournament discovery and a tournament detail page load while signed out.
2. Refreshing a deep link such as `/events`, `/login` or a tournament URL does not return a Netlify 404.
3. Sign-in, sign-out and password reset work with the configured backend.
4. Organiser and Super Admin routes still enforce their existing access rules.
5. Browser developer tools show no requests to an undefined backend URL.

## Security review status

The latest security scan in this launch pass reported no error- or warning-level findings. Two informational findings remain intentionally accepted: public read/list access for the `event-photos` and `team-logos` buckets, which support public galleries and branding. Both buckets are public by design; do not upload private documents or sensitive media to them. Targeted policy inspection confirmed that writes require the platform admin role.

The individual function-execute linter warnings and their accepted reasons are documented in [SECURITY.md](SECURITY.md).

## Complete source export

The safest export is the complete repository after the final commit, including `src`, `public`, `supabase/functions`, `drizzle/migrations`, configuration files, `netlify.toml`, `.env.example`, `package.json` and the lockfiles. Exclude `.env`, `node_modules`, `dist`, `.git`, editor caches and old generated ZIP archives. Keep the existing backend and its migration history; importing source alone does not create or migrate a backend.

## Verified limitations

Signed-in browser workflows require an existing user session. If no session is available, report those flows as unverified rather than creating test users or claiming success from automated rule tests alone.

## Migrations added in the product-readiness phase

Apply in this order, in the live backend SQL editor (or via your migration tool). Both are additive and idempotent-safe to review first; neither deletes data or relaxes an existing policy.

1. `supabase/migrations/20261228100000_team_logo_storage_for_organisers.sql` – lets organisers upload / replace / delete logos for teams in tournaments they manage (path `team-logos/<team_id>/...`). Existing admin policies and public read are unchanged.
2. `drizzle/migrations/0006_atomic_match_completion.sql` – adds `complete_match`, `reopen_match` and `apply_match_placements` and updates `guard_staff_match_update`. **The updated front end calls these functions, so apply this migration BEFORE deploying the new front end**, otherwise finishing a match will fail with "function not found".

Existing order rule still applies: every `supabase/migrations/*.sql` first, then `drizzle/migrations/*.sql` in numeric order.

## Environment variables (required in Netlify)

`.env` is no longer committed. In Netlify → Site configuration → Environment variables set, for all deploy contexts:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_SUPABASE_PROJECT_ID`

These are the public browser values (same as the previous `.env`). Never add a service-role key or database password. The build will fail to connect without them, so confirm they exist **before merging**.

## Verifying locally

```
npm ci
npx tsc -p tsconfig.app.json --noEmit
npm run lint
npx vitest run
npm run build
# database-level permission/RLS tests against a throwaway LOCAL Postgres (refuses non-local hosts):
PGHOST=/path/to/socket PGPORT=5432 PGUSER=postgres scripts/test/run-db-tests.sh
```
