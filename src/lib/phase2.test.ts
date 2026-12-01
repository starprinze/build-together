import { describe, it, expect } from "vitest";
import { planRegeneration, bracketsForFormat, swissPairings, buildDoubleElim } from "@/lib/bracket";
import { seedQualifiedTeams, knockoutRows, type GroupRow } from "@/lib/groups";

const fx = (id: string, bracket: string, locked: boolean, generated: boolean) => ({ id, bracket, locked, generated });

describe("fixture regeneration preserves manual fixtures", () => {
  const existing = [
    fx("gen", "main", false, true),
    fx("manual", "main", false, false),
    fx("locked", "main", true, true),
    fx("group", "group", false, true),
  ];
  it("deletes only generated unlocked fixtures in the format's brackets and reports manual ones", () => {
    const p = planRegeneration(existing, bracketsForFormat("single_elim"));
    expect(p.deleteIds).toEqual(["gen"]);
    expect(p.manualConflicts).toEqual(["manual"]);
  });
  it("replaces manual fixtures only when explicitly confirmed, never locked ones", () => {
    const p = planRegeneration(existing, ["main"], true);
    expect(p.deleteIds.sort()).toEqual(["gen", "manual"]);
  });
  it("group regeneration never touches main or knockout fixtures", () => {
    expect(planRegeneration(existing, ["group"]).deleteIds).toEqual(["group"]);
  });
  it("double elimination builds winners, losers and grand-final brackets", () => {
    const rows = buildDoubleElim("e", ["a", "b", "c", "d"]);
    expect(rows.filter((r) => r.bracket === "winners")).toHaveLength(3);
    expect(rows.filter((r) => r.bracket === "losers")).toHaveLength(2);
    expect(rows.filter((r) => r.bracket === "grand_final")).toHaveLength(1);
  });
});

const g = (id: string, sort: number, q: number): GroupRow => ({ id, name: id, sort_order: sort, qualify_count: q } as GroupRow);
const st = (ids: string[]) => ids.map((teamId) => ({ teamId }) as never);
function check(groups: GroupRow[], standings: Record<string, string[]>) {
  const s = Object.fromEntries(Object.entries(standings).map(([k, v]) => [k, st(v)]));
  const seeded = seedQualifiedTeams(groups, s);
  const expected = groups.flatMap((gr) => standings[gr.id].slice(0, gr.qualify_count));
  expect([...seeded].sort()).toEqual([...expected].sort());
  const r1 = knockoutRows("e", seeded).filter((r) => r.round === 1);
  const inR1 = r1.flatMap((r) => [r.team_a_id, r.team_b_id]).filter(Boolean);
  expect([...inR1].sort()).toEqual([...expected].sort());
  expect(r1.some((r) => !r.team_a_id && !r.team_b_id)).toBe(false);
  return { seeded, r1 };
}

describe("group qualification seeding", () => {
  it("2 groups x 2: winners meet other group's runner-up", () => {
    const { r1 } = check([g("A", 0, 2), g("B", 1, 2)], { A: ["a1", "a2", "a3"], B: ["b1", "b2", "b3"] });
    expect(r1.map((r) => [r.team_a_id, r.team_b_id])).toEqual([["a1", "b2"], ["b1", "a2"]]);
  });
  it("3 groups x 2 (6 teams) fills an 8-slot bracket with byes and no empty match", () => {
    const { r1 } = check([g("A", 0, 2), g("B", 1, 2), g("C", 2, 2)], { A: ["a1", "a2"], B: ["b1", "b2"], C: ["c1", "c2"] });
    expect(r1).toHaveLength(4);
    expect(r1.filter((r) => r.status === "bye")).toHaveLength(2);
  });
  it("4 groups x 2: no round-1 match pairs teams from the same group", () => {
    const { r1 } = check([g("A", 0, 2), g("B", 1, 2), g("C", 2, 2), g("D", 3, 2)],
      { A: ["a1", "a2"], B: ["b1", "b2"], C: ["c1", "c2"], D: ["d1", "d2"] });
    r1.forEach((r) => expect(r.team_a_id![0]).not.toBe(r.team_b_id![0]));
  });
  it("uneven qualification counts (1 and 3) include every qualifier exactly once", () => {
    check([g("A", 0, 1), g("B", 1, 3)], { A: ["a1", "a2"], B: ["b1", "b2", "b3"] });
  });
});

describe("Swiss pairing", () => {
  it("avoids rematches when a valid pairing exists", () => {
    const pairs = swissPairings(["a", "b", "c", "d"], [["a", "b"], ["c", "d"]]);
    pairs.forEach(([x, y]) => expect([x, y].sort().join()).not.toMatch(/^a,b$|^c,d$/));
  });
  it("gives the bye to the lowest-ranked team with an odd field", () => {
    const pairs = swissPairings(["a", "b", "c", "d", "e"], []);
    expect(pairs.find(([, y]) => y === null)?.[0]).toBe("e");
  });
});
