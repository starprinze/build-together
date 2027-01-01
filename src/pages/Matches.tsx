import { useEffect, useState } from "react";
import { Radio, CalendarClock, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/sport/PageHeader";
import { MatchCard, type PublicMatch } from "@/components/sport/MatchCard";
import { EmptyState, LoadingCards } from "@/components/sport/States";

export default function Matches() {
  const [matches, setMatches] = useState<PublicMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    supabase.from("matches").select("id,event_id,round,match_number,status,score_a,score_b,prediction_deadline,team_a:team_a_id(name),team_b:team_b_id(name)").in("status", ["live", "pending", "completed"]).order("created_at", { ascending: false }).limit(36).then(({ data, error: loadError }) => {
      if (cancelled) return;
      setMatches((data as unknown as PublicMatch[]) ?? []);
      setError(!!loadError);
      setLoading(false);
    });
    const channel = supabase.channel("matches-page").on("postgres_changes", { event: "UPDATE", schema: "public", table: "matches" }, (payload) => {
      const match = payload.new as PublicMatch;
      setMatches((current) => current.map((item) => item.id === match.id ? { ...item, ...match } : item));
    }).subscribe();
    return () => { cancelled = true; supabase.removeChannel(channel); };
  }, []);

  const live = matches.filter((match) => match.status === "live");
  const upcoming = matches.filter((match) => match.status === "pending");
  const finished = matches.filter((match) => match.status === "completed");

  return (
    <div className="page-shell">
      <PageHeader eyebrow="Scores as they happen" title="Match centre" description="Live action, upcoming kickoffs and recent results from every published tournament." actions={<div className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"><span className="h-2 w-2 rounded-full bg-primary" /> Real-time updates</div>} />
      {loading ? <LoadingCards /> : error ? <EmptyState icon={Radio} title="Scores unavailable" description="The match centre could not be loaded. Please try again shortly." /> : matches.length === 0 ? <EmptyState icon={CalendarClock} title="No fixtures yet" description="Published fixtures will appear here when tournaments are ready." /> : <div className="space-y-12"><MatchSection title="Live now" eyebrow="On the pitch" icon={Radio} items={live} empty="No matches are live right now." /><MatchSection title="Upcoming" eyebrow="Next up" icon={CalendarClock} items={upcoming} empty="No upcoming fixtures are available." /><MatchSection title="Recent results" eyebrow="Full time" icon={CheckCircle2} items={finished} empty="No finished matches yet." /></div>}
    </div>
  );
}

function MatchSection({ title, eyebrow, icon: Icon, items, empty }: { title: string; eyebrow: string; icon: typeof Radio; items: PublicMatch[]; empty: string }) {
  return <section><div className="mb-5 flex items-end justify-between border-b border-border pb-4"><div><p className="eyebrow mb-1">{eyebrow}</p><h2 className="section-title flex items-center gap-2"><Icon className="h-5 w-5 text-primary" />{title}</h2></div><span className="font-display text-2xl font-semibold text-muted-foreground">{String(items.length).padStart(2, "0")}</span></div>{items.length === 0 ? <p className="rounded-lg border border-dashed border-border px-5 py-6 text-sm text-muted-foreground">{empty}</p> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{items.map((match) => <MatchCard key={match.id} match={match} />)}</div>}</section>;
}
