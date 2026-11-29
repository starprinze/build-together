import { describe, it, expect, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { resolveOutcome, swissPairings } from "@/lib/bracket";
import { knockoutRows, seedQualifiedTeams, type GroupRow } from "@/lib/groups";
import { getSportProfile } from "@/lib/sports";
import { toYouTubeEmbed } from "@/lib/liveStreams";
import type { StandingRow } from "@/lib/standings";

const row = (teamId: string): StandingRow => ({
  teamId, name: teamId, played: 3, wins: 0, draws: 0, losses: 0,
  pointsFor: 0, pointsAgainst: 0, diff: 0, points: 0,
});

describe("match result rules", () => {
  it("football league match can end in a draw", () => {
    const p = getSportProfile("Football");
    expect(resolveOutcome(1, 1, { allowsDraw: p.allowsDraw, knockout: false })).toBe("draw");
  });
  it("basketball can never end in a draw", () => {
    const p = getSportProfile("Basketball");
    expect(() => resolveOutcome(80, 80, { allowsDraw: p.allowsDraw, knockout: false })).toThrow();
  });
  it("knockout matches need a winner even in football", () => {
    expect(() => resolveOutcome(2, 2, { allowsDraw: true, knockout: true })).toThrow();
  });
  it("athletics: the lower time wins", () => {
    const p = getSportProfile("Athletics");
    expect(resolveOutcome(10.2, 10.5, { allowsDraw: false, knockout: false, winnerBy: p.winnerBy })).toBe("team_a");
  });
});

describe("Swiss pairing", () => {
  it("avoids a rematch when another pairing exists", () => {
    const pairs = swissPairings(["a", "b", "c", "d"], [["a", "b"], ["c", "d"]]);
    const keys = pairs.map((p) => [...p].sort().join("|"));
    expect(keys).not.toContain("a|b");
    expect(keys).not.toContain("c|d");
    expect(pairs).toHaveLength(2);
  });
  it("gives the lowest-ranked team the bye with an odd field", () => {
    const pairs = swissPairings(["a", "b", "c"], []);
    expect(pairs).toContainEqual(["c", null]);
  });
});

describe("group stage to knockout", () => {
  const groups: GroupRow[] = [
    { id: "A", event_id: "e", name: "Group A", sort_order: 0, qualify_count: 2 },
    { id: "B", event_id: "e", name: "Group B", sort_order: 1, qualify_count: 2 },
  ];
  const standings = { A: ["a1", "a2", "a3"].map(row), B: ["b1", "b2", "b3"].map(row) };

  it("cross-seeds winners against the other group's runner-up", () => {
    expect(seedQualifiedTeams(groups, standings)).toEqual(["a1", "b2", "b1", "a2"]);
  });
  it("4 qualifiers produce 2 semifinals and exactly one final", () => {
    const rows = knockoutRows("e", seedQualifiedTeams(groups, standings));
    expect(rows.filter((r) => r.round === 1)).toHaveLength(2);
    expect(rows.filter((r) => r.round === 2)).toHaveLength(1);
    expect(rows.find((r) => r.round === 2)?.label).toBe("Final");
  });
  it("8 qualifiers go quarterfinals → semifinals → final", () => {
    const rows = knockoutRows("e", ["1", "2", "3", "4", "5", "6", "7", "8"]);
    expect([1, 2, 3].map((r) => rows.filter((x) => x.round === r).length)).toEqual([4, 2, 1]);
  });
  it("an uneven field gets byes but never a bye-vs-bye fixture", () => {
    const rows = knockoutRows("e", ["1", "2", "3", "4", "5", "6"]).filter((r) => r.round === 1);
    expect(rows).toHaveLength(4);
    expect(rows.every((r) => r.team_a_id || r.team_b_id)).toBe(true);
    expect(rows.filter((r) => r.status === "bye")).toHaveLength(2);
  });
});

describe("YouTube Live embed links", () => {
  it("converts watch, live and short links", () => {
    expect(toYouTubeEmbed("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(toYouTubeEmbed("https://youtube.com/live/dQw4w9WgXcQ?feature=share")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(toYouTubeEmbed("youtu.be/dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  });
  it("rejects non-YouTube links", () => {
    expect(toYouTubeEmbed("https://evil.example.com/watch?v=dQw4w9WgXcQ")).toBeNull();
  });
});