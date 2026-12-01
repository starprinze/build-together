import { useEffect, useMemo, useState } from "react";
import { Search, Trophy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/sport/PageHeader";
import { TournamentCard, type TournamentSummary } from "@/components/sport/TournamentCard";
import { EmptyState, LoadingCards } from "@/components/sport/States";

const filters = ["all", "ongoing", "upcoming", "completed"] as const;
type Filter = (typeof filters)[number];

export default function Events() {
  const [events, setEvents] = useState<TournamentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    supabase.from("events").select("id,name,sport,start_date,end_date,status").eq("is_published", true).neq("status", "archived").order("start_date", { ascending: false }).then(({ data, error: loadError }) => {
      if (cancelled) return;
      setEvents((data as TournamentSummary[]) ?? []);
      setError(!!loadError);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((event) => (filter === "all" || event.status === filter) && (!q || event.name.toLowerCase().includes(q) || event.sport.toLowerCase().includes(q)));
  }, [events, filter, query]);

  return (
    <div className="page-shell">
      <PageHeader eyebrow="The competition hub" title="Tournaments" description="Discover live competitions, upcoming events and completed tournaments. Every result stays inside its own tournament centre." />
      <div className="mb-7 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-sm"><Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by tournament or sport" className="pl-10" aria-label="Search tournaments" /></div>
        <div className="mobile-scroll flex gap-2 pb-1" role="group" aria-label="Filter tournaments">{filters.map((item) => <button key={item} onClick={() => setFilter(item)} aria-pressed={filter === item} className={cn("min-h-10 whitespace-nowrap rounded-md border px-4 font-display text-sm font-semibold uppercase tracking-[0.07em] transition-colors", filter === item ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground")}>{item}</button>)}</div>
      </div>
      <div className="mb-5 flex items-center justify-between text-xs uppercase tracking-[0.12em] text-muted-foreground"><span>{visible.length} {visible.length === 1 ? "tournament" : "tournaments"}</span><span>{filter === "all" ? "All seasons" : filter}</span></div>
      {loading ? <LoadingCards /> : visible.length === 0 ? <EmptyState icon={Trophy} title={error ? "Could not load tournaments" : "No tournaments found"} description={error ? "Please check your connection and try again." : "Try another search or status filter."} /> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{visible.map((event, index) => <TournamentCard key={event.id} event={event} index={index} />)}</div>}
    </div>
  );
}
