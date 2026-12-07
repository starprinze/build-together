import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

// Guards the server-side rule: predictions only on published, non-archived tournaments, before kickoff/deadline.
const sql = readFileSync("drizzle/migrations/0004_predictions_require_published_event.sql", "utf8");

describe("can_predict server rule", () => {
  it("requires a published, non-archived tournament", () => {
    expect(sql).toMatch(/e\.is_published = true/);
    expect(sql).toMatch(/e\.archived_at IS NULL/);
  });
  it("still locks at match start and deadline", () => {
    expect(sql).toMatch(/m\.scheduled_at > now\(\)/);
    expect(sql).toMatch(/m\.prediction_deadline > now\(\)/);
  });
});
