import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Camera, Images } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/sport/PageHeader";
import { EmptyState, LoadingCards } from "@/components/sport/States";

interface EventRow { id: string; name: string; start_date: string | null; photo_count?: number }

export default function Gallery() {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("events").select("id, name, start_date").eq("is_published", true).neq("status", "archived").order("start_date", { ascending: false });
      const list = (data as EventRow[]) ?? [];
      const withCounts = await Promise.all(list.map(async (event) => { const { count } = await supabase.from("event_photos").select("id", { count: "exact", head: true }).eq("event_id", event.id); return { ...event, photo_count: count ?? 0 }; }));
      setEvents(withCounts.filter((event) => (event.photo_count ?? 0) > 0));
      setLoading(false);
    })();
  }, []);

  return <div className="page-shell"><PageHeader eyebrow="The moments between scores" title="Gallery" description="Photos and highlights from tournament communities, organised by event." />{loading ? <LoadingCards /> : events.length === 0 ? <EmptyState icon={Images} title="No highlights yet" description="Event photos and videos will appear here after organisers share them." /> : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{events.map((event) => <Link key={event.id} to={`/events/${event.id}`} className="group"><Card className="relative min-h-56 overflow-hidden p-6 transition-colors hover:border-primary/50"><Camera className="h-8 w-8 text-primary" /><div className="mt-10"><p className="eyebrow">{event.photo_count} {event.photo_count === 1 ? "highlight" : "highlights"}</p><h2 className="mt-2 font-display text-3xl font-semibold uppercase leading-none">{event.name}</h2>{event.start_date && <p className="mt-3 text-sm text-muted-foreground">{new Date(event.start_date).toLocaleDateString()}</p>}</div><ArrowUpRight className="absolute right-5 top-5 h-5 w-5 text-muted-foreground transition-transform group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:text-primary" /></Card></Link>)}</div>}</div>;
}
