import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { RoundFixtures } from "./RoundFixtures";
import type { MatchRow } from "./BracketView";

const m = (id: string, round: number, n: number, a: string, b: string, status = "pending", sa: number | null = null, sb: number | null = null) =>
  ({ id, round, match_number: n, team_a_id: a, team_b_id: b, score_a: sa, score_b: sb, winner_id: null, status, team_a: { id: a, name: a }, team_b: { id: b, name: b }, winner: null } as unknown as MatchRow);

describe("RoundFixtures", () => {
  it("shows matchdays and never knockout labels", () => {
    render(<RoundFixtures matches={[m("1", 1, 1, "Aces", "Bolts", "completed", 2, 1), m("2", 3, 1, "Aces", "Cobras"), m("3", 2, 1, "Bolts", "Cobras")]} />);
    expect(screen.getByText("Matchday 1")).toBeInTheDocument();
    expect(screen.getByText("Matchday 3")).toBeInTheDocument();
    expect(screen.queryByText(/final|semifinal|quarterfinal/i)).toBeNull();
    expect(screen.getByText("2 : 1")).toBeInTheDocument();
  });
});
