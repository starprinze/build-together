import { describe, it, expect } from "vitest";
import { SPORT_PROFILES, isSportAvailable, determineWinner } from "./index";

describe("sport availability", () => {
  it("only offers sports whose result model is complete", () => {
    const on = Object.values(SPORT_PROFILES).filter(isSportAvailable).map((p) => p.id).sort();
    expect(on).toEqual(["badminton", "basketball", "football", "handball", "table_tennis", "tennis", "volleyball"]);
  });
  it("refuses a draw in sports that cannot draw", () => {
    expect(determineWinner(SPORT_PROFILES.basketball, 80, 80)).toBeNull();
    expect(determineWinner(SPORT_PROFILES.football, 1, 1)).toBe("draw");
  });
});
