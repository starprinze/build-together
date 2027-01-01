import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CalendarClock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/sport/PageHeader";
import { MatchCard, type PublicMatch } from "@/components/sport/MatchCard";
import { EmptyState, LoadingCards } from "@/components/sport/States";
import { Button } from "@/components/ui/button";
import { EMPTY_COPY, FIXTURE_FILTERS, statusesFor, type FixtureFilter } from "@/lib/fixtureFilters";
import { cn } from "@/lib/utils";

const SELECT = "id,event_id,round,match_number,status,score_a,score_b,prediction_deadline,team_a:team_a_id(name),team_b:team_b_id(name)";

export default function Fixtures() {
  const [filter, setFilter] = useState<FixtureFilter>("all");
  const [fixtures, setFixtures] = useState<PublicMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async (which: FixtureFilter) => {
    setLoading(true);
    setFailed(false);
    let query = supabase.from("matches").select(SELECT);
    const statuses = statusesFor(which);
    if (statuses) query = query.in("status", statuses);
    const { data, error } = await query
      .order("prediction_deadline", { ascending: which !== "finished", nullsFirst: false })
      .limit(48);
    if (error) {
      setFailed(true);
      setFixtures([]);
    } else {
      setFixtures((data as unknown as PublicMatch[]) ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(filter); }, [filter, load]);

  const empty = EMPTY_COPY[filter];

  return (
    <div className="page-shell">
      <PageHeader eyebrow="The road ahead" title="Fixtures" description="See what’s coming up and open each tournament for live scores, standings and match detail." />
      <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Filter fixtures by status">
        {FIXTURE_FILTERS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
            className={cn(
              "rounded-full border px-4 py-1.5 font-display text-sm font-semibold uppercase tracking-wide transition-colors",
              filter === key ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {loading ? (
        <LoadingCards />
      ) : failed ? (
        <EmptyState
          icon={AlertTriangle}
          title="Fixtures could not be loaded"
          description="Check your connection and try again."
          action={<Button variant="outline" onClick={() => void load(filter)}>Try again</Button>}
        />
      ) : fixtures.length === 0 ? (
        <EmptyState icon={CalendarClock} title={empty.title} description={empty.description} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {fixtures.map((fixture) => <MatchCard key={fixture.id} match={fixture} />)}
        </div>
      )}
    </div>
  );
}
