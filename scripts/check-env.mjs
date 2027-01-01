#!/usr/bin/env node
// Verifies the three public Supabase variables are consistent and safe, WITHOUT printing them.
//   node scripts/check-env.mjs                       -> reads process.env, then .env if present
//   node scripts/check-env.mjs --expect <project-ref> -> also requires that exact project
import { readFileSync, existsSync } from "node:fs";

const args = process.argv.slice(2);
const expect = args.includes("--expect") ? args[args.indexOf("--expect") + 1] : null;

const env = { ...process.env };
if (existsSync(".env")) {
  for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"#]*)"?\s*$/);
    if (m && env[m[1]] === undefined) env[m[1]] = m[2].trim();
  }
}
const url = env.VITE_SUPABASE_URL, key = env.VITE_SUPABASE_PUBLISHABLE_KEY, id = env.VITE_SUPABASE_PROJECT_ID;
const problems = [], ok = [];
const check = (cond, good, bad) => (cond ? ok.push(good) : problems.push(bad));

check(!!url && !!key && !!id, "all three variables are set", "VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY and VITE_SUPABASE_PROJECT_ID must all be set");
let ref = null;
if (url) {
  const m = url.match(/^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/);
  check(!!m, "URL has the form https://<project-ref>.supabase.co", "VITE_SUPABASE_URL is not https://<20-char-ref>.supabase.co");
  ref = m?.[1] ?? null;
}
if (ref && id) check(ref === id, "URL project ref matches VITE_SUPABASE_PROJECT_ID", "URL project ref and VITE_SUPABASE_PROJECT_ID differ");
if (expect && ref) check(ref === expect, `project ref is the expected one (${expect})`, `project ref is NOT the expected one (expected ${expect}, got ${ref})`);
if (key) {
  if (key.startsWith("sb_secret_")) problems.push("the key is a SECRET key. Never use it in the browser");
  else if (key.startsWith("sb_publishable_")) ok.push("key is a publishable key");
  else if (key.split(".").length === 3) {
    try {
      const p = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString());
      check(p.role === "anon", "key is the public anon key", `the key has role "${p.role}", expected "anon". Never use a service_role key`);
      if (p.ref && ref) check(p.ref === ref, "key belongs to the same project as the URL", "the key belongs to a DIFFERENT project than the URL");
    } catch { problems.push("the key looks like a JWT but cannot be decoded"); }
  } else problems.push("the key has an unrecognised format");
}
for (const s of ok) console.log("  ok    " + s);
for (const s of problems) console.log("  FAIL  " + s);
console.log(ref ? `project ref: ${ref}` : "project ref: unknown");
process.exit(problems.length ? 1 : 0);
