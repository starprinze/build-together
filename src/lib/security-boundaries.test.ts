import { describe, expect, it } from "vitest";
import { escapeCsvCell } from "../../supabase/functions/_shared/csv";
import { safePaystackCallback } from "../../supabase/functions/_shared/return-url";
import { getEventPhotoStoragePaths } from "@/lib/eventPhotoStorage";

describe("safe CSV cells", () => {
  it("neutralizes formula prefixes, including leading control characters", () => {
    expect(escapeCsvCell("=1+1")).toBe("'=1+1");
    expect(escapeCsvCell("\t@SUM(A1:A2)")).toBe("'\t@SUM(A1:A2)");
    expect(escapeCsvCell("  -cmd")).toBe("'  -cmd");
  });

  it("preserves CSV quoting and numeric values", () => {
    expect(escapeCsvCell('Team "A", B')).toBe('"Team ""A"", B"');
    expect(escapeCsvCell(-1)).toBe("-1");
  });
});

describe("same-origin payment callbacks", () => {
  const site = "https://sportified.example";

  it("accepts a callback on the configured origin", () => {
    expect(safePaystackCallback(site, `${site}/organizer/events?paid=1`)).toBe(
      `${site}/organizer/events?paid=1`,
    );
  });

  it("rejects lookalike and credential-bearing external URLs", () => {
    expect(safePaystackCallback(site, "https://sportified.example.attacker.test/return")).toBe(
      `${site}/organizer/events`,
    );
    expect(safePaystackCallback(site, "https://user@sportified.example/return")).toBe(
      `${site}/organizer/events`,
    );
  });
});

describe("event gallery deletion paths", () => {
  it("returns only unique storage objects in the selected event folder", () => {
    const eventId = "event-1";
    expect(
      getEventPhotoStoragePaths(eventId, [
        { thumbnail_url: `${eventId}/photo.jpg`, url: `https://cdn.test/storage/v1/object/public/event-photos/${eventId}/photo.jpg` },
        { thumbnail_url: null, url: "https://cloudinary.test/external.jpg" },
        { thumbnail_url: "other-event/keep.jpg", url: null },
        { thumbnail_url: `${eventId}/../keep.jpg`, url: null },
      ]),
    ).toEqual([`${eventId}/photo.jpg`]);
  });
});