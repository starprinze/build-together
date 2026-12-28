import { describe, it, expect, vi } from "vitest";
import { createMemoryDb } from "@/test/memorySupabase";

const holder = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: new Proxy({}, { get: (_t, p) => (holder.client as Record<string | symbol, unknown>)[p] }),
}));

import { finishMatch, reopenMatch, generateFixtures } from "@/lib/bracket";

type Row = Record<string, any>;

function setup(format: string, n: number) {
  const teams = Array.from({ length: n }, (_, i) => ({ id: `t${i + 1}`, event_id: "e1", name: `T${i + 1}` }));
  const db = createMemoryDb({ events: [{ id: "e1", format }], teams, groups: [], matches: [] });
  holder.client = db.client;
  return { db, ids: teams.map((t) => t.id) };
}
const ms = (db: ReturnType<typeof createMemoryDb>) => db.tables.matches as Row[];

describe("knockout progression (atomic path)", () => {
  it("single elimination: winners reach the final, reopening retracts them", async () => {
    const { db, ids } = setup("single_elim", 4);
    await generateFixtures("e1", ids, "single_elim");
    const r1 = ms(db).filter((m) => m.round === 1);
    expect(r1).toHaveLength(2);
    await finishMatch(r1[0].id, 2, 0);
    await finishMatch(r1[1].id, 0, 1);
    const final = ms(db).find((m) => m.round === 2)!;
    expect(final.team_a_id).toBe(r1[0].team_a_id);
    expect(final.team_b_id).toBe(r1[1].team_b_id);

    await reopenMatch(r1[0].id);
    const after = ms(db).find((m) => m.id === final.id)!;
    expect(after.team_a_id).toBeNull();
    expect(after.team_b_id).toBe(r1[1].team_b_id);
    expect(ms(db).find((m) => m.id === r1[0].id)!.status).toBe("live");

    await finishMatch(r1[0].id, 0, 3);
    expect(ms(db).find((m) => m.id === final.id)!.team_a_id).toBe(r1[0].team_b_id);
  });

  it("refuses to reopen when the next fixture has already started", async () => {
    const { db, ids } = setup("single_elim", 4);
    await generateFixtures("e1", ids, "single_elim");
    const r1 = ms(db).filter((m) => m.round === 1);
    await finishMatch(r1[0].id, 1, 0);
    await finishMatch(r1[1].id, 1, 0);
    const final = ms(db).find((m) => m.round === 2)!;
    final.status = "live";
    await expect(reopenMatch(r1[0].id)).rejects.toThrow(/already started/);
    expect(ms(db).find((m) => m.id === r1[0].id)!.status).toBe("completed");
    expect(ms(db).find((m) => m.id === final.id)!.team_a_id).toBe(r1[0].team_a_id);
  });

  it("double elimination: losers drop to the losers bracket", async () => {
    const { db, ids } = setup("double_elim", 4);
    await generateFixtures("e1", ids, "double_elim");
    const w1 = ms(db).filter((m) => m.bracket === "winners" && m.round === 1);
    expect(w1.length).toBe(2);
    await finishMatch(w1[0].id, 3, 1);
    const loser = w1[0].team_b_id;
    const placed = ms(db).some((m) => m.bracket === "losers" && (m.team_a_id === loser || m.team_b_id === loser));
    expect(placed).toBe(true);
  });

  it("surfaces database refusals instead of swallowing them", async () => {
    const { db, ids } = setup("single_elim", 4);
    await generateFixtures("e1", ids, "single_elim");
    const [a, b] = ms(db).filter((m) => m.round === 1);
    const final = ms(db).find((m) => m.round === 2)!;
    final.team_a_id = "someone-else"; // slot already holds a different team
    await expect(finishMatch(a.id, 1, 0)).rejects.toThrow(/different team/);
    expect(ms(db).find((m) => m.id === a.id)!.status).toBe("pending");
    expect(b).toBeTruthy();
  });

  it("group stage -> knockout: qualifiers are seeded, winners advance, reopen retracts, refusals are shown", async () => {
    const { db, ids } = setup("group_knockout", 6);
    await generateFixtures("e1", ids, "group_knockout"); // creates Group A/B and the group fixtures
    const groupMs = () => ms(db).filter((m) => m.bracket === "group");
    expect(groupMs().length).toBe(6); // two groups of three, single round robin
    // Lower team number is stronger, so each group finishes 1st/2nd/3rd = lowest numbers.
    const rank = (id: string) => Number(id.slice(1));
    for (const m of groupMs()) {
      const aWins = rank(m.team_a_id) < rank(m.team_b_id);
      await finishMatch(m.id, aWins ? 2 : 0, aWins ? 0 : 2);
    }
    await generateFixtures("e1", ids, "group_knockout"); // organiser builds the knockout from the finished groups
    const ko = ms(db).filter((m) => m.bracket === "knockout");
    expect(ko).toHaveLength(3); // SF 1, SF 2, Final
    const sf1 = ko.find((m) => m.round === 1 && m.match_number === 1)!;
    const sf2 = ko.find((m) => m.round === 1 && m.match_number === 2)!;
    const final = () => ms(db).find((m) => m.id === ko.find((k) => k.round === 2)!.id)!;
    expect(sf1.team_a_id && sf1.team_b_id && sf2.team_a_id && sf2.team_b_id).toBeTruthy();
    // each semifinal is a cross-over: its two teams come from different groups
    const groupOf = (t: string) => ms(db).find((m) => m.bracket === "group" && (m.team_a_id === t || m.team_b_id === t))!.group_id;
    expect(groupOf(sf1.team_a_id)).not.toBe(groupOf(sf1.team_b_id));
    expect(groupOf(sf2.team_a_id)).not.toBe(groupOf(sf2.team_b_id));

    await finishMatch(sf1.id, 1, 0);
    expect(final().team_a_id).toBe(sf1.team_a_id);
    await finishMatch(sf2.id, 0, 1);
    expect(final().team_b_id).toBe(sf2.team_b_id);

    // reopening a semifinal takes the finalist back out; group fixtures are untouched
    const groupsBefore = JSON.stringify(groupMs());
    await reopenMatch(sf1.id);
    expect(final().team_a_id).toBeNull();
    expect(final().team_b_id).toBe(sf2.team_b_id);
    expect(JSON.stringify(groupMs())).toBe(groupsBefore);

    // a draw cannot decide a knockout match, and the refusal leaves the match untouched
    await expect(finishMatch(sf1.id, 1, 1)).rejects.toThrow(/draw/i);
    expect(ms(db).find((m) => m.id === sf1.id)!.status).toBe("live");

    await finishMatch(sf1.id, 0, 2);
    expect(final().team_a_id).toBe(sf1.team_b_id);
    await finishMatch(final().id, 3, 1);
    expect(final().status).toBe("completed");
    expect(final().winner_id).toBe(final().team_a_id);
  });
});
