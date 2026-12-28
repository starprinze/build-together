import { describe, it, expect } from "vitest";
import { metaForPath } from "./routeMeta";
describe("route meta", () => {
  it("home", () => expect(metaForPath("/").title).toMatch(/^Sportlified — /));
  it("organiser login before login", () => expect(metaForPath("/admin/login").title).toBe("Organiser sign in · Sportlified"));
  it("leaderboard before event", () => expect(metaForPath("/events/abc/leaderboard").title).toBe("Tournament leaderboard · Sportlified"));
  it("unknown", () => expect(metaForPath("/nope").title).toMatch(/not found/));
});
