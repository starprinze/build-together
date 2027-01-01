import { describe, it, expect, vi, beforeAll } from "vitest";
import fixture from "@/test/fixtures/oeisc-clean-test.json";
import { createMemoryDb } from "@/test/memorySupabase";

// Runs a complete mock competition – registration → group stage → scoring → standings →
// qualification → semifinals → final – through the REAL fixture engine (bracket.ts,
// groups.ts, standings.ts, sports profiles), starting from the exact rows produced by
// scripts/setup/oeisc-2027-clean-test.sql. Only the network client is replaced.
const holder = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: new Proxy({}, { get: (_t, p) => (holder.client as Record<string | symbol, unknown>)[p] }),
}));

import { finishMatch, ManualFixturesError, generateFixtures } from "@/lib/bracket";
import { groupStandings } from "@/lib/groups";
import { getSportProfile } from "@/lib/sports";

type Row = Record<string, any>;
const LEGACY_EVENT = "legacy-event";
const db = createMemoryDb({
  events: [
    ...(fixture.events as Row[]),
    { id: LEGACY_EVENT, name: "Oredo–Egor Inter-School Sports Championship – Season 1 (TEST)", sport: "Football", format: "round_robin" },
  ],
  teams: [
    ...(fixture.teams as Row[]),
    ...Array.from({ length: 10 }, (_, i) => ({ id: `lt${i}`, event_id: LEGACY_EVENT, name: `Legacy School ${i}`, department: "Senior" })),
  ],
  groups: fixture.groups as Row[],
  matches: [
    ...(fixture.matches as Row[]),
    // the existing 110 fixtures (6 with results) that must never be touched
    ...Array.from({ length: 110 }, (_, k) => ({
      id: `lm${k}`, event_id: LEGACY_EVENT, round: Math.floor(k / 5) + 1, match_number: (k % 5) + 1,
      team_a_id: `lt${k % 10}`, team_b_id: `lt${(k + 3) % 10}`, bracket: "main", generated: true, locked: false,
      status: k < 6 ? "completed" : "pending", score_a: k < 6 ? 2 : null, score_b: k < 6 ? 1 : null,
      winner_id: k < 6 ? `lt${k % 10}` : null, result: k < 6 ? "team_a" : null, group_id: null, label: null,
    })),
  ],
});
holder.client = db.client;

const legacyBefore = JSON.stringify(db.tables.matches.filter((m) => m.event_id === LEGACY_EVENT));
const legacyTeamsBefore = JSON.stringify(db.tables.teams.filter((t) => t.event_id === LEGACY_EVENT));
const events = (fixture.events as Row[]).map((e) => [e.name.replace(/.* – /, ""), e] as const);

describe.each(events)("mock competition – %s", (_label, ev) => {
  const eventId = ev.id as string;
  const profile = getSportProfile(ev.sport);
  const teams = () => db.tables.teams.filter((t) => t.event_id === eventId);
  const matches = (bracket?: string) => db.tables.matches.filter((m) => m.event_id === eventId && (!bracket || m.bracket === bracket));
  const groups = () => db.tables.groups.filter((g) => g.event_id === eventId).sort((a, b) => a.sort_order - b.sort_order);
  const teamName = (id: string) => db.tables.teams.find((t) => t.id === id)!.name as string;
  // deterministic strength: alphabetical order of the entries' names
  const rank = new Map<string, number>();
  const strength = (id: string) => rank.get(id)!;
  const groupTeamIds = (gid: string) => [...new Set(matches("group").filter((m) => m.group_id === gid).flatMap((m) => [m.team_a_id, m.team_b_id]))] as string[];

  beforeAll(() => {
    teams().sort((a, b) => (a.name < b.name ? -1 : 1)).forEach((t, i) => rank.set(t.id, i));
  });

  it("registration: 10 entries, Group A and B of five, 20 pending fixtures, no knockout yet", () => {
    expect(teams()).toHaveLength(10);
    expect(groups().map((g) => [g.name, g.qualify_count])).toEqual([["Group A", 2], ["Group B", 2]]);
    groups().forEach((g) => expect(groupTeamIds(g.id)).toHaveLength(5));
    expect(matches("group")).toHaveLength(20);
    expect(matches("group").every((m) => m.status === "pending" && m.score_a === null && m.winner_id === null)).toBe(true);
    expect(matches("knockout")).toHaveLength(0);
  });

  it("seeded fixtures are protected: 'Generate' cannot replace them", async () => {
    const before = JSON.stringify(matches());
    await expect(generateFixtures(eventId, teams().map((t) => t.id), "group_knockout")).rejects.toBeInstanceOf(ManualFixturesError);
    expect(JSON.stringify(matches())).toBe(before);
  });

  it("draws follow the sport's rules and a rejected result changes nothing", async () => {
    const m = matches("group")[0];
    if (profile.allowsDraw) return; // football accepts draws; exercised in the scoring test
    await expect(finishMatch(m.id, 1, 1)).rejects.toThrow(/does not allow draws/);
    expect(db.tables.matches.find((x) => x.id === m.id)!.status).toBe("pending");
  });

  it("scoring + standings: results update correctly and every team has played 4", async () => {
    const aTeams = groupTeamIds(groups()[0].id).sort((x, y) => strength(y) - strength(x));
    const drawPair = profile.allowsDraw ? [aTeams[2], aTeams[3]] : null; // football: one draw between 3rd and 4th
    for (const m of matches("group")) {
      const stronger = strength(m.team_a_id) > strength(m.team_b_id) ? "a" : "b";
      const isDraw = drawPair && drawPair.includes(m.team_a_id) && drawPair.includes(m.team_b_id);
      if (isDraw) await finishMatch(m.id, 1, 1);
      else if (stronger === "a") await finishMatch(m.id, 3, 1);
      else await finishMatch(m.id, 1, 3);
    }
    expect(matches("group").every((m) => m.status === "completed")).toBe(true);

    for (const g of groups()) {
      const rows = groupStandings(
        db.tables.matches.filter((m) => m.group_id === g.id).map((m) => ({
          ...m, team_a: db.tables.teams.find((t) => t.id === m.team_a_id), team_b: db.tables.teams.find((t) => t.id === m.team_b_id),
        })) as never,
        profile,
      );
      expect(rows).toHaveLength(5);
      expect(rows.every((r) => r.played === 4)).toBe(true);
      const order = groupTeamIds(g.id).sort((x, y) => strength(y) - strength(x));
      expect(rows[0].teamId).toBe(order[0]);
      expect(rows[1].teamId).toBe(order[1]);
      expect(rows[0].points).toBe(profile.standingsPoints.win * 4);
      if (g === groups()[0] && drawPair) {
        const third = rows.find((r) => r.teamId === order[2])!;
        expect(third.draws).toBe(1);
        // 3rd place beats only the 5th-placed team (1 win) and draws with 4th
        expect(third.wins).toBe(1);
        expect(third.points).toBe(profile.standingsPoints.win + profile.standingsPoints.draw);
      }
    }
  });

  it("qualification: top 2 per group seed a cross-over semifinal pair and a final", async () => {
    await generateFixtures(eventId, teams().map((t) => t.id), "group_knockout");
    const ko = matches("knockout");
    expect(ko.map((m) => [m.round, m.match_number, m.label]).sort()).toEqual([[1, 1, "SF 1"], [1, 2, "SF 2"], [2, 1, "Final"]]);
    expect(matches("group")).toHaveLength(20); // group stage untouched by the build
    const [gA, gB] = groups().map((g) => groupTeamIds(g.id).sort((x, y) => strength(y) - strength(x)));
    const sf = (n: number) => ko.find((m) => m.round === 1 && m.match_number === n)!;
    expect([sf(1).team_a_id, sf(1).team_b_id]).toEqual([gA[0], gB[1]]); // A1 v B2
    expect([sf(2).team_a_id, sf(2).team_b_id]).toEqual([gB[0], gA[1]]); // B1 v A2
    const final = ko.find((m) => m.round === 2)!;
    expect(final.team_a_id).toBeNull();
    expect(final.team_b_id).toBeNull();
    // idempotent: pressing the button again adds nothing
    await generateFixtures(eventId, teams().map((t) => t.id), "group_knockout");
    expect(matches("knockout")).toHaveLength(3);
    expect(matches()).toHaveLength(23);
  });

  it("knockout progression: no draws, winners advance into the final, champion is decided", async () => {
    const sf1 = matches("knockout").find((m) => m.round === 1 && m.match_number === 1)!;
    const sf2 = matches("knockout").find((m) => m.round === 1 && m.match_number === 2)!;
    await expect(finishMatch(sf1.id, 2, 2)).rejects.toThrow(/cannot end in a draw/);
    expect(db.tables.matches.find((x) => x.id === sf1.id)!.status).toBe("pending");

    const play = async (m: Row) => {
      const cur = db.tables.matches.find((x) => x.id === m.id)!;
      const aWins = strength(cur.team_a_id) > strength(cur.team_b_id);
      await finishMatch(cur.id, aWins ? 3 : 1, aWins ? 1 : 3);
      return aWins ? cur.team_a_id : cur.team_b_id;
    };
    const w1 = await play(sf1);
    let final = matches("knockout").find((m) => m.round === 2)!;
    expect(final.team_a_id).toBe(w1); // SF 1 winner takes the first slot
    expect(final.team_b_id).toBeNull();
    const w2 = await play(sf2);
    final = matches("knockout").find((m) => m.round === 2)!;
    expect(final.team_b_id).toBe(w2); // SF 2 winner takes the second slot

    const champion = await play(final);
    const done = matches("knockout").find((m) => m.round === 2)!;
    expect(done.status).toBe("completed");
    expect(done.winner_id).toBe(champion);
    expect(strength(champion)).toBe(Math.max(strength(w1), strength(w2)));
    expect(teamName(champion)).toBeTruthy();
    expect(matches().every((m) => m.status === "completed")).toBe(true); // 20 group + 2 SF + 1 final
    expect(matches()).toHaveLength(23);
  });
});

describe("existing tournaments are not affected", () => {
  it("the existing event keeps all 10 schools and its 110 fixtures, results included, byte for byte", () => {
    const m = db.tables.matches.filter((x) => x.event_id === LEGACY_EVENT);
    expect(m).toHaveLength(110);
    expect(m.filter((x) => x.status === "completed")).toHaveLength(6);
    expect(JSON.stringify(m)).toBe(legacyBefore);
    expect(JSON.stringify(db.tables.teams.filter((t) => t.event_id === LEGACY_EVENT))).toBe(legacyTeamsBefore);
  });

  it("no match anywhere points at a team from a different event", () => {
    const eventOf = new Map(db.tables.teams.map((t) => [t.id, t.event_id]));
    for (const m of db.tables.matches) {
      for (const id of [m.team_a_id, m.team_b_id, m.winner_id]) {
        if (id) expect(eventOf.get(id)).toBe(m.event_id);
      }
    }
  });
});

describe("squads and captains (from the script's own output)", () => {
  it("football and volleyball: 10 captains each; table tennis: no captains", () => {
    const s = (fixture.players_summary as Row[]).map((p) => {
      const e = (fixture.events as Row[]).find((x) => x.id === p.event_id)!;
      return [e.name.replace(/.* – /, ""), p.players, p.captains];
    });
    expect(Object.fromEntries(s.map(([n, p, c]) => [n, [p, c]]))).toEqual({
      "Boys' Football": [160, 10],
      "Girls' Volleyball": [120, 10],
      "Boys' Table Tennis": [10, 0],
      "Girls' Table Tennis": [10, 0],
    });
  });
});
