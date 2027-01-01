import { describe, expect, it } from "vitest";
import { PLANS, asPlan, canExport, formatNaira, teamLimit, teamsLeft, upgradeOptions } from "./plans";

describe("plans", () => {
  it("defaults unknown plans to free", () => {
    expect(asPlan(undefined)).toBe("free");
    expect(asPlan("gold")).toBe("free");
  });
  it("has the agreed prices and limits", () => {
    expect(PLANS.free.priceNaira).toBe(0);
    expect(PLANS.pro.priceNaira).toBe(10000);
    expect(PLANS.premium.priceNaira).toBe(20000);
    expect(teamLimit("free")).toBe(8);
  });
  it("gates exports to paid plans", () => {
    expect(canExport("free")).toBe(false);
    expect(canExport("pro")).toBe(true);
  });
  it("offers only higher plans", () => {
    expect(upgradeOptions("free").map((p) => p.id)).toEqual(["pro", "premium"]);
    expect(upgradeOptions("pro").map((p) => p.id)).toEqual(["premium"]);
    expect(upgradeOptions("premium")).toEqual([]);
  });
  it("counts teams left and formats naira", () => {
    expect(teamsLeft("free", 8)).toBe(0);
    expect(teamsLeft("free", 3)).toBe(5);
    expect(formatNaira(10000)).toBe("₦10,000");
  });
});
