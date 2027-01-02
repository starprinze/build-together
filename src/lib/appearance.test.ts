import { describe, expect, it } from "vitest";
import { buildAppearanceCss, DEFAULT_APPEARANCE, hexToHsl, sanitizeAppearance } from "./appearance";

describe("appearance", () => {
  it("converts hex to hsl", () => {
    expect(hexToHsl("#ff0000")).toEqual({ h: 0, s: 100, l: 50 });
    expect(hexToHsl("#ffffff")).toEqual({ h: 0, s: 0, l: 100 });
    expect(hexToHsl("#000000").l).toBe(0);
  });
  it("falls back to defaults on bad input", () => {
    expect(sanitizeAppearance(null)).toEqual(DEFAULT_APPEARANCE);
    expect(sanitizeAppearance({ primary: "red;}body{display:none", headingFont: "Evil'; x", radius: "abc" })).toEqual(DEFAULT_APPEARANCE);
  });
  it("clamps radius and keeps valid values", () => {
    const s = sanitizeAppearance({ radius: 9, headingWeight: 700, primary: "#00AA55" });
    expect(s.radius).toBe(1.5);
    expect(s.headingWeight).toBe(700);
    expect(s.primary).toBe("#00aa55");
  });
  it("never injects unsafe text into css", () => {
    const css = buildAppearanceCss(sanitizeAppearance({ primary: "#123456;}", headingFont: "x</style>" }));
    expect(css).not.toContain("</style>");
    expect(css).toContain("'Saira'");
  });
  it("uses dark text on very light primary", () => {
    expect(buildAppearanceCss({ ...DEFAULT_APPEARANCE, primary: "#ffee00" })).toContain("--primary-foreground:245 35% 8%");
  });
});
