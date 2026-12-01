import { useEffect, useState } from "react";
import { CalendarClock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/sport/PageHeader";
import { MatchCard, type PublicMatch } from "@/components/sport/MatchCard";
import { EmptyState, LoadingCards } from "@/components/sport/States";

export default function Fixtures() {
  const [fixtures, setFixtures] = useState<PublicMatch[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.from("matches").select("id,event_id,round,match_number,status,score_a,score_b,prediction_deadline,team_a:team_a_id(name),team_b:team_b_id(name)").order("prediction_deadline", { ascending: true, nullsFirst: false }).limit(24).then(({ data }) => { setFixtures((data as unknown as PublicMatch[]) ?? []); setLoading(false); });
  }, []);

  return <div className="page-shell"><PageHeader eyebrow="The road ahead" title="Fixtures" description="See what’s coming up and open each tournament for live scores, standings and match detail." />{loading ? <LoadingCards /> : fixtures.length === 0 ? <EmptyState icon={CalendarClock} title="No fixtures published" description="Upcoming matches will appear here when organisers publish their schedules." /> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{fixtures.map((fixture) => <MatchCard key={fixture.id} match={fixture} />)}</div>}</div>;
}
