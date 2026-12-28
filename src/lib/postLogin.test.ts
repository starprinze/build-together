import { describe, it, expect } from "vitest";
import { destinationForAccess as d, safeRedirect } from "./postLogin";

const base = { isSuperAdmin: false, ownsOrganisation: false, memberships: [] as { role: string }[] };
describe("post-login destination", () => {
  it("super admin", () => expect(d({ ...base, isSuperAdmin: true })).toBe("/super-admin"));
  it("owner", () => expect(d({ ...base, ownsOrganisation: true })).toBe("/organizer"));
  for (const r of ["owner", "admin", "manager", "organizer"])
    it(`${r} member`, () => expect(d({ ...base, memberships: [{ role: r }] })).toBe("/organizer"));
  for (const r of ["staff", "scorer", "referee"])
    it(`${r} lands on live control`, () => expect(d({ ...base, memberships: [{ role: r }] })).toBe("/organizer/live"));
  it("manager beats scorer when both", () =>
    expect(d({ ...base, memberships: [{ role: "scorer" }, { role: "manager" }] })).toBe("/organizer"));
  it("fan goes home", () => expect(d(base)).toBe("/"));
  it("media goes home", () => expect(d({ ...base, memberships: [{ role: "media" }] })).toBe("/"));
  it("new organiser at organiser sign-in is sent to onboarding", () =>
    expect(d({ ...base, organiserEntry: true })).toBe("/organizer"));
});

describe("safeRedirect", () => {
  it("accepts same-site paths", () => expect(safeRedirect("/organizer/teams?x=1")).toBe("/organizer/teams?x=1"));
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "/a\tb", "javascript:alert(1)", "", null])
    it(`rejects ${JSON.stringify(bad)}`, () => expect(safeRedirect(bad as string | null)).toBeNull());
});
