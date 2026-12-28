import type { Database } from "@/integrations/supabase/types";

export type MatchStatus = Database["public"]["Enums"]["match_status"];
export type FixtureFilter = "all" | "live" | "upcoming" | "finished";

export const FIXTURE_FILTERS: { key: FixtureFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "live", label: "Live" },
  { key: "upcoming", label: "Upcoming" },
  { key: "finished", label: "Finished" },
];

/** Match statuses that belong to each filter. `null` means no status restriction. */
export function statusesFor(filter: FixtureFilter): MatchStatus[] | null {
  switch (filter) {
    case "live": return ["live", "halftime", "break", "extra_time", "penalties"];
    case "upcoming": return ["pending", "ready", "postponed"];
    case "finished": return ["completed", "walkover", "abandoned"];
    default: return null;
  }
}

export const EMPTY_COPY: Record<FixtureFilter, { title: string; description: string }> = {
  all: { title: "No fixtures published", description: "Matches will appear here when organisers publish their schedules." },
  live: { title: "Nothing live right now", description: "Matches that are in play will show here with their running score." },
  upcoming: { title: "No upcoming matches", description: "Scheduled matches will show here once fixtures are published." },
  finished: { title: "No finished matches yet", description: "Results will show here as matches are completed." },
};
