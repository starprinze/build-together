import { useEffect, useState } from "react";
import { Radio, Trash2, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toYouTubeEmbed, type LiveStream, type StreamStatus } from "@/lib/liveStreams";

/** Organiser panel: paste a YouTube link and switch it live manually. */
export function StreamManager({ eventId }: { eventId: string }) {
  const [streams, setStreams] = useState<LiveStream[]>([]);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const { data } = await supabase
      .from("live_streams")
      .select("id,event_id,match_id,title,provider,embed_url,status,sort_order")
      .eq("event_id", eventId)
      .order("sort_order");
    setStreams((data as LiveStream[]) ?? []);
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId]);

  const add = async () => {
    const embed = toYouTubeEmbed(url);
    if (!embed) return toast.error("Paste a valid YouTube link (watch, live or youtu.be)");
    setBusy(true);
    const { error } = await supabase.from("live_streams").insert({
      event_id: eventId,
      title: title.trim() || "Live stream",
      embed_url: embed,
      sort_order: streams.length,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    setTitle("");
    setUrl("");
    toast.success("Stream added — set it to Live when you start broadcasting");
    load();
  };

  const setStatus = async (id: string, status: StreamStatus) => {
    const { error } = await supabase.from("live_streams").update({ status }).eq("id", id);
    if (error) toast.error(error.message);
    else load();
  };

  const remove = async (id: string) => {
    if (!confirm("Remove this stream?")) return;
    const { error } = await supabase.from("live_streams").delete().eq("id", id);
    if (error) toast.error(error.message);
    else load();
  };

  return (
    <Card className="p-4 mb-6 shadow-card">
      <h2 className="text-lg font-display font-semibold flex items-center gap-2 mb-1">
        <Radio className="h-4 w-4" /> Live stream
      </h2>
      <p className="text-xs text-muted-foreground mb-3">
        Paste a YouTube Live link. It appears on the public tournament page only while set to Live.
      </p>
      <div className="grid gap-2 sm:grid-cols-[1fr_2fr_auto] items-end mb-3">
        <div>
          <Label htmlFor="stream-title">Title</Label>
          <Input id="stream-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Final — main pitch" />
        </div>
        <div>
          <Label htmlFor="stream-url">YouTube link</Label>
          <Input id="stream-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://youtube.com/live/…" />
        </div>
        <Button onClick={add} disabled={busy}>
          <Plus className="h-4 w-4 mr-1" /> Add
        </Button>
      </div>
      {streams.length > 0 && (
        <ul className="space-y-2">
          {streams.map((s) => (
            <li key={s.id} className="flex items-center gap-2 rounded-lg border border-border p-2">
              <span className="flex-1 truncate text-sm font-medium">{s.title}</span>
              <Select value={s.status} onValueChange={(v: StreamStatus) => setStatus(s.id, v)}>
                <SelectTrigger className="h-8 w-[120px] text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="scheduled">Scheduled</SelectItem>
                  <SelectItem value="live">Live</SelectItem>
                  <SelectItem value="ended">Ended</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="ghost" size="icon" onClick={() => remove(s.id)} aria-label="Remove stream">
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}