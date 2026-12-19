import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

// Guards the OEISC Season 1 (TEST) setup scripts. They are tenant data, run by hand against the
// live backend, so these checks pin the safety promises made in their headers.
const strip = (sql: string) => sql.replace(/--[^\n]*/g, "");
const seedRaw = readFileSync("scripts/setup/oeisc-2027-clean-test.sql", "utf8");
const auditRaw = readFileSync("scripts/setup/oeisc-2027-audit.sql", "utf8");
const seed = strip(seedRaw);
const audit = strip(auditRaw);

describe("OEISC seed script – safety", () => {
  it("is additive: no schema changes, drops or truncates", () => {
    expect(seed).not.toMatch(/\b(DROP|TRUNCATE|ALTER|CREATE\s+(TABLE|TYPE|FUNCTION|TRIGGER|POLICY))\b/i);
  });

  it("never writes to accounts, roles, organisations, memberships or profiles", () => {
    expect(seed).not.toMatch(
      /\b(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+(public\.)?(user_roles|organization_members|organizations|profiles|app_config)\b/i,
    );
    expect(seed).not.toMatch(/\b(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+auth\./i);
  });

  it("only repairs a missing captain flag; no other UPDATE anywhere", () => {
    const updates = [...seed.matchAll(/\bUPDATE\s+(public\.)?(\w+)/gi)].map((m) => m[2]);
    expect(updates).toEqual(["players"]);
    expect(seed).toMatch(/SET is_captain = true WHERE team_id = v_team AND name = v_lead/);
  });

  it("never deletes teams, players, fixtures or events; only its own new-team notifications", () => {
    const deletes = [...seed.matchAll(/\bDELETE\s+FROM\s+(public\.)?(\w+)/gi)].map((m) => m[2]);
    expect(deletes).toEqual(["notifications"]);
    expect(seed).toMatch(/type = 'team_registered' AND team_id = ANY \(v_new_teams\)/);
  });

  it("is idempotent: every insert is guarded by a lookup or NOT EXISTS", () => {
    expect((seed.match(/WHERE NOT EXISTS/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(seed).toMatch(/IF v_ev IS NULL THEN/);
    expect(seed).toMatch(/IF v_team IS NULL THEN/);
    expect(seed).toMatch(/IF v_gid IS NULL THEN/);
  });

  it("looks up the organisation and existing event, never creates or edits them", () => {
    expect(seed).not.toMatch(/INSERT\s+INTO\s+public\.organizations\b/i);
    expect(seed).not.toMatch(/\bUPDATE\s+(public\.)?(events|organizations)\b/i);
    expect(seed).toMatch(/Expected exactly one organisation/);
    expect(seed).toMatch(/Expected exactly one Oredo/);
  });

  it("creates only unpublished draft test events, one per sport, in group + knockout format", () => {
    expect(seed).toMatch(/'group_knockout', p_start, p_end, v_org_id, 'Season 1', 2027,\s+'draft', false/);
    expect((seed.match(/OEISC Season 1 \(TEST\) –/g) ?? []).length).toBeGreaterThanOrEqual(4);
  });

  it("inserts fixtures as pending, manual (protected from regeneration), in the group bracket", () => {
    expect(seed).toMatch(/'pending', 'group', false, 1, 'TEST fixture'/);
    expect(seed).not.toMatch(/\b(score_a|score_b|winner_id|result)\s*=\s*[^=]/);
    expect(seed).toMatch(/expected 10 for a group of 5/);
  });

  it("contains no secrets", () => {
    expect(seedRaw).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}|service_role|api[_-]?key|password|secret/i);
  });
});

describe("OEISC seed script – content", () => {
  it("lists exactly the ten participating schools, unsplit", () => {
    const block = seed.slice(seed.indexOf("v_schools text[]"), seed.indexOf("v_boys text[]"));
    const schools = [...block.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(schools).toEqual([
      "Baptist High School",
      "Chinel Universal Academy",
      "Columbia Academy",
      "Franej International High School",
      "Faithlans Secondary School",
      "Evanna Schools",
      "Norman Edwards Educational Centre",
      "Evidence Spur Academy",
      "Word of Faith Group of Schools",
      "Precious Group of Schools",
    ]);
    expect(seed).not.toMatch(/\b(Oredo|Egor)\s+(group|zone|pool)/i);
  });

  it("covers football, volleyball and table tennis; athletics is deliberately absent", () => {
    for (const sport of ["Football", "Volleyball", "Table Tennis"]) expect(seed).toContain(`'${sport}'`);
    expect(seed).not.toMatch(/Athletics/i);
  });

  it("marks every record as TEST", () => {
    expect(seed).toMatch(/TEST\/DEMO mock competition/);
    expect(seed).toMatch(/\(TEST\)/);
    expect(seed).toMatch(/'TEST fixture'/);
  });

  it("only reads, never changes, ownership and Super Admin", () => {
    expect(seed).toContain("danielmarvelous050@gmail.com");
    expect(seed).toContain("uwemmarvelous6@gmail.com");
    expect(seed).toMatch(/SELECT id INTO v_owner_id FROM auth\.users/);
  });

  it("name pools are large enough that (g mod 40, g mod 45) never repeats within a gender", () => {
    const pool = (name: string) => {
      const start = seed.indexOf(`${name} text[]`);
      const body = seed.slice(start, seed.indexOf("];", start));
      return [...body.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    };
    const boys = pool("v_boys");
    const girls = pool("v_girls");
    const last = pool("v_last");
    expect(boys).toHaveLength(40);
    expect(girls).toHaveLength(40);
    expect(last).toHaveLength(45);
    expect(new Set(boys).size).toBe(40);
    expect(new Set(girls).size).toBe(40);
    expect(new Set(last).size).toBe(45);
    expect(boys.filter((n) => girls.includes(n))).toEqual([]);
    // largest index used per gender: boys 0..209, girls 0..169 (< lcm 360)
    const seen = new Set<string>();
    for (let g = 0; g < 210; g++) seen.add(`${g % 40}|${g % 45}`);
    expect(seen.size).toBe(210);
  });
});

describe("OEISC audit script", () => {
  it("is strictly read-only", () => {
    expect(audit).not.toMatch(/\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE)\b/i);
    expect(audit).toMatch(/\bSELECT\b/);
  });
});
