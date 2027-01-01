import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Target, Trophy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/sport/PageHeader";
import { EmptyState, LoadingCards } from "@/components/sport/States";

interface EventRow { id: string; name: string; sport: string; status: string }

export default function Predictions() {
  const { user } = useAuth();
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.from("events").select("id,name,sport,status").eq("is_published", true).neq("status", "archived").order("start_date", { ascending: false }).then(({ data }) => { setEvents((data as EventRow[]) ?? []); setLoading(false); });
  }, []);

  return (
    <div className="page-shell">
      <PageHeader eyebrow="Your call. Your ranking." title="Predictions" description="Choose a tournament, call its matches before kick-off and climb that tournament’s own leaderboard. Every correct winner earns 10 points." />
      {!user && <Card className="mb-8 overflow-hidden border-primary/30 bg-accent/35 p-5 sm:p-7"><div className="flex flex-col gap-5 sm:flex-row sm:items-center"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground"><Target className="h-6 w-6" /></span><div className="flex-1"><h2 className="font-display text-2xl font-semibold uppercase">Get in the game</h2><p className="mt-1 text-sm text-muted-foreground">Sign in to save your picks, edit them before the deadline and track your ranking.</p></div><div className="flex flex-col gap-2 sm:flex-row"><Button asChild variant="outline"><Link to="/login?redirect=/predictions">Sign in</Link></Button><Button asChild><Link to="/login?mode=signup&redirect=/predictions">Create account</Link></Button></div></div></Card>}
      {loading ? <LoadingCards /> : events.length === 0 ? <EmptyState icon={Trophy} title="No prediction arenas" description="Published tournaments with fixtures will appear here." /> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{events.map((event, index) => <Card key={event.id} className="group flex min-h-56 flex-col p-5 transition-colors hover:border-primary/50 sm:p-6"><div className="flex items-center justify-between"><span className="font-display text-4xl font-semibold text-muted-foreground/20">{String(index + 1).padStart(2, "0")}</span><Badge variant="outline">{event.status}</Badge></div><div className="my-auto py-5"><p className="eyebrow">{event.sport}</p><h2 className="mt-2 font-display text-3xl font-semibold uppercase leading-none">{event.name}</h2></div><Button asChild variant="outline" className="w-full justify-between"><Link to={`/events/${event.id}/predictions`}>Predict matches <ArrowRight /></Link></Button></Card>)}</div>}
    </div>
  );
}
