import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Medal, Trophy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/sport/PageHeader";
import { EmptyState, LoadingCards } from "@/components/sport/States";

interface EventRow { id: string; name: string; sport: string; status: string }

export default function Leaderboard() {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => { supabase.from("events").select("id,name,sport,status").eq("is_published", true).neq("status", "archived").order("start_date", { ascending: false }).then(({ data }) => { setEvents((data as EventRow[]) ?? []); setLoading(false); }); }, []);

  return <div className="page-shell"><PageHeader eyebrow="Tournament by tournament" title="Leaderboards" description="Every competition has its own rankings. Choose a tournament to see its predictors, points and accuracy." />{loading ? <LoadingCards /> : events.length === 0 ? <EmptyState icon={Trophy} title="No leaderboards yet" description="Rankings appear when published tournaments begin scoring predictions." /> : <div className="grid gap-4 md:grid-cols-2">{events.map((event, index) => <Link key={event.id} to={`/events/${event.id}/leaderboard`} className="group"><Card className="flex items-center gap-4 p-5 transition-colors hover:border-primary/50 sm:p-6"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-secondary font-display text-2xl font-semibold text-primary">{String(index + 1).padStart(2, "0")}</span><div className="min-w-0 flex-1"><p className="eyebrow">{event.sport}</p><h2 className="mt-1 truncate font-display text-2xl font-semibold uppercase">{event.name}</h2><Badge variant="outline" className="mt-2">{event.status}</Badge></div><ArrowRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-primary" /></Card></Link>)}</div>}<div className="mt-8 flex items-start gap-3 rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground"><Medal className="mt-0.5 h-5 w-5 shrink-0 text-primary" /><p>Points never mix between tournaments. Your ranking in one event does not affect another.</p></div></div>;
}
