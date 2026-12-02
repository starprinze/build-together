import { useEffect, useState } from "react";
import { Radio } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { LiveStream } from "@/lib/liveStreams";

const COLUMNS = "id,event_id,match_id,title,provider,embed_url,status,sort_order";

// eslint-disable-next-line react-refresh/only-export-components -- hook lives beside its view
export function useEventStreams(eventId: string | undefined) {
  const [streams, setStreams] = useState<LiveStream[]>([]);
  useEffect(() => {
    if (!eventId) return;
    let cancelled = false;
    const load = async () => {
      const { data } = await supabase
        .from("live_streams")
        .select(COLUMNS)
        .eq("event_id", eventId)
        .order("sort_order");
      if (!cancelled) setStreams((data as LiveStream[]) ?? []);
    };
    load();
    const channel = supabase
      .channel(`streams-${eventId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "live_streams", filter: `event_id=eq.${eventId}` },
        load,
      )
      .subscribe();
    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [eventId]);
  return { streams, reload: () => setStreams((s) => [...s]) };
}

/** Public embed of the tournament's live stream(s). Only "live" streams play. */
export function LiveStreamEmbeds({ eventId }: { eventId: string }) {
  const { streams } = useEventStreams(eventId);
  const live = streams.filter((s) => s.status === "live");
  if (live.length === 0) return null;
  return (
    <section className="mb-8 space-y-4" aria-label="Live streams">
      {live.map((s) => (
        <Card key={s.id} className="overflow-hidden shadow-card">
          <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
            <Badge className="bg-destructive text-destructive-foreground border-0 gap-1">
              <Radio className="h-3 w-3 animate-pulse" /> LIVE
            </Badge>
            <span className="font-display font-semibold truncate">{s.title}</span>
          </div>
          <div className="aspect-video bg-muted">
            <iframe
              src={s.embed_url}
              title={s.title}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture"
              allowFullScreen
              loading="lazy"
            />
          </div>
        </Card>
      ))}
    </section>
  );
}