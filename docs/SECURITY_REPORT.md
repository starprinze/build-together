# Security report (pilot readiness)

## 1. Were private credentials ever committed?

**Scope scanned:** all 257 commits reachable from every local and remote ref (`main`, `feature/oeisc-season1-test-setup`, `feature/product-readiness`, and the two `v0/starprinze-*` branches), every historical version of `.env` (3 versions), and the full contents of both archives that were in history (`sportified-fixed.zip`, `sportified-v2.zip`, added 2026-06 and 2026-12), unpacked and searched.

**Patterns searched:** Supabase `service_role` keys and `sb_secret_` keys, any JWT, PEM private keys, AWS key ids, GitHub tokens (`ghp_`), `sk-` API keys, Cloudinary secret, and `postgres://user:password@` connection strings.

**Result: no private credential was found.**
- The only secret-like values ever committed are the three **public browser settings** in `.env` (project URL, project id, and a publishable/anon key). The key's decoded role claim is `anon`, which is designed to be public and is limited by Row Level Security. The archives contain the same kind of `.env`.
- The remaining matches were `GRANT … TO service_role` SQL lines and `Deno.env.get("…")` references in edge functions (variable *names*, no values).

**Limits of this check (be aware):** it is a pattern search, not a guarantee. It cannot see values stored in Supabase, Netlify or Cloudinary dashboards, and a secret in an unusual format could be missed. Separately, one anon key value was printed into this working session's log during the scan; it is the public key and needs no rotation.

**Recommendations**
| Priority | Action |
|---|---|
| Done | `.env` and archives removed from the tree and ignored; `scripts/check-env.mjs` fails on any secret/service-role key in the browser variables. |
| Optional | Rotating the anon key is **not required** (public). Rotate only if you ever pasted a service-role key anywhere; if unsure, rotate in Supabase → Settings → API. |
| Optional | History still contains the old `.env` and ZIPs. They hold nothing private, so rewriting history is not recommended (it would break every clone and open pull request). |
| Soon | Enable GitHub secret scanning / push protection on the repository. |

**Other items checked**
- Hard-coded Super Admin email (`bootstrap_super_admin`): grants the admin role only when that address signs up with a **confirmed** email. Risk is limited to someone controlling that mailbox, or email confirmation being turned off in Auth settings. Kept as-is because you require that account to retain Super Admin. Recommendation: keep email confirmation ON in production; longer term move the address to a one-off SQL grant instead of a trigger.
- No database permission was weakened. The new functions are `SECURITY DEFINER`, check the caller's role first, and are not executable by `anon`; 34 + 13 database checks include cross-organisation refusals.
- Redirect after sign-in now accepts same-site paths only.

## 2. Dependency advisories (npm audit, 28 Dec 2026): 24 total — 3 critical, 3 high, 18 moderate

`react-router-dom` (the one advisory family that reached real users) was fixed by upgrading to v7; `zod` was removed (unused).

**Key finding:** none of the remaining packages is part of the JavaScript delivered to visitors' browsers. They are the build tool, the test tooling and the lint tooling. `npm audit` labels some "production" only because `vite` and `vite-plugin-pwa` are listed under `dependencies` in `package.json`; they run at build time only (the service worker contains workbox *runtime* code, not the vulnerable `workbox-build`/`glob` code).

### A. Production (visitor-facing) risk — none known
Nothing in the shipped bundle has an open advisory.

### B. Build-pipeline risk (Netlify build / developer machine) — low, fix soon
| Package | Severity | What it is | Realistic exposure | Fix |
|---|---|---|---|---|
| `vite` ≤6.4.5 + `esbuild` ≤0.24.2 | critical / moderate | Path traversal and cross-origin requests against the **dev server** | Only when someone runs `npm run dev` / `preview` and visits a hostile page. Not present in the deployed site. | Major upgrade (vite 8). Test build, PWA and Tailwind afterwards. |
| `vite-plugin-pwa` → `workbox-build` → `glob`, `minimatch`, `picomatch`, `sucrase` | high / moderate | Pattern-matching DoS / method injection in build-time file globbing | Needs attacker-controlled build input; none here. | Upgrade `vite-plugin-pwa` (major), re-test PWA install/offline. |
| `@tailwindcss/typography` → `postcss-selector-parser` | moderate | Slow selector parsing (CPU) | Build input is our own CSS. | Bump (major); check the plugin is actually used. |

### C. Development-only risk (tests, lint, migrations tooling) — lowest
| Package | Severity | Exposure | Fix |
|---|---|---|---|
| `vitest`, `@vitest/mocker`, `tinypool` | critical / moderate | Test runner path traversal / prototype pollution; only when running the test server with untrusted input | Upgrade to vitest 5 (major) |
| `jsdom`, `parse5` | high | DoS on malicious HTML in test DOM; we feed it our own markup | jsdom 31 (major) |
| `@typescript-eslint/*`, `typescript-eslint` | moderate | Lint-time only | Upgrade with ESLint config check |
| `drizzle-kit`, `@esbuild-kit/*` | moderate | Only for generating drizzle files; not run in CI/deploy | Upgrade or remove if unused |

### Recommended order (one PR each, after the pilot release is stable)
1. Move `vite`, `vite-plugin-pwa` and other build-only tools to `devDependencies` (no behaviour change; removes false "production" flags).
2. Upgrade `vite` (+ `esbuild`) and `vite-plugin-pwa`; re-test build, install prompt, offline shell, Lighthouse.
3. Upgrade `vitest` + `jsdom`; all 125 unit tests must still pass.
4. ESLint/typescript-eslint and Tailwind typography bumps.
I did not do these now: each is a **major** upgrade to the build chain, which would put the release at risk for no reduction in visitor-facing risk.
