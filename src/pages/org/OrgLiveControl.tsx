import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MatchTimeline } from "@/components/MatchTimeline";
import { Radio, RefreshCw, RotateCcw, Play, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  LIVE_PHASES,
  ADMIN_OUTCOMES,
  statusMeta,
  type MatchStatus,
} from "@/lib/matchLifecycle";
import { finishMatch as finalizeMatch, reopenMatch as reopenFinishedMatch } from "@/lib/bracket";
import { PageHeader } from "@/components/sport/PageHeader";

interface TeamRef {
  id: string;
  name: string;
}
interface LiveMatch {
  id: string;
  round: number;
  match_number: number;
  status: string;
  score_a: number | null;
  score_b: number | null;
  team_a: TeamRef | null;
  team_b: TeamRef | null;
}

export default function OrgLiveControl() {
  const { isSuperAdmin, managedOrgId, loading } = useAuth();
  const [events, setEvents] = useState<{ id: string; name: string; sport?: string | null }[]>([]);
  const [eventId, setEventId] = useState("");
  const [matches, setMatches] = useState<LiveMatch[]>([]);
  const [fetching, setFetching] = useState(false);
  const [active, setActive] = useState<LiveMatch | null>(null);
  const [scoreA, setScoreA] = useState("");
  const [scoreB, setScoreB] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (loading) return;
    let q = supabase
      .from("events")
      .select("id,name,sport")
      .neq("status", "archived")
      .order("created_at", { ascending: false });
    if (!isSuperAdmin && managedOrgId) q = q.eq("organization_id", managedOrgId);
    else if (!isSuperAdmin && !managedOrgId) return;
    q.then(({ data }) => {
      const list = data ?? [];
      setEvents(list);
      if (list.length) setEventId(list[0].id);
    });
  }, [isSuperAdmin, managedOrgId, loading]);

  const load = useCallback(async () => {
    if (!eventId) return;
    setFetching(true);
    const { data } = await supabase
      .from("matches")
      .select(
        "id,round,match_number,status,score_a,score_b,team_a:team_a_id(id,name),team_b:team_b_id(id,name)"
      )
      .eq("event_id", eventId)
      .order("round")
      .order("match_number");
    setMatches((data as unknown as LiveMatch[]) ?? []);
    setFetching(false);
  }, [eventId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!eventId) return;
    const ch = supabase
      .channel(`live-control-${eventId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "matches", filter: `event_id=eq.${eventId}` },
        load
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [eventId, load]);

  const openMatch = (m: LiveMatch) => {
    setActive(m);
    setScoreA(m.score_a != null ? String(m.score_a) : "");
    setScoreB(m.score_b != null ? String(m.score_b) : "");
  };

  const setStatus = async (m: LiveMatch, status: MatchStatus) => {
    setSaving(true);
    const { error } = await supabase.from("matches").update({ status }).eq("id", m.id);
    if (error) toast.error(error.message);
    else toast.success(`Match ${status}`);
    setSaving(false);
    load();
  };

  const saveScore = async () => {
    if (!active) return;
    setSaving(true);
    const a = scoreA !== "" ? Number(scoreA) : null;
    const b = scoreB !== "" ? Number(scoreB) : null;
    const payload: {
      score_a: number | null;
      score_b: number | null;
      winner_id?: string | null;
    } = { score_a: a, score_b: b };
    if (active.status === "completed") {
      payload.winner_id =
        a != null && b != null
          ? a > b
            ? active.team_a?.id
            : b > a
              ? active.team_b?.id
              : null
          : null;
    }
    const { error } = await supabase.from("matches").update(payload).eq("id", active.id);
    if (error) toast.error(error.message);
    else {
      toast.success("Score updated");
      setActive((current) => current?.id === active.id
        ? { ...current, score_a: a, score_b: b }
        : current);
      load();
    }
    setSaving(false);
  };

  const finishMatch = async (m: LiveMatch) => {
    try {
      await finalizeMatch(m.id, m.score_a ?? undefined, m.score_b ?? undefined);
      toast.success("Match finished");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not finish match");
    }
    load();
  };

  const reopenMatch = async (m: LiveMatch) => {
    setSaving(true);
    try {
      await reopenFinishedMatch(m.id);
      setActive({ ...m, status: "live" });
      toast.success("Match reopened for correction");
      load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not reopen match");
    } finally {
      setSaving(false);
    }
  };

  const live = matches.filter((m) => statusMeta(m.status).tone === "live");
  const ready = matches.filter(
    (m) => (m.status === "pending" || m.status === "ready") && m.team_a && m.team_b,
  );
  const finished = matches.filter(
    (m) => m.status === "completed" || statusMeta(m.status).tone === "warn",
  );

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Real-time match desk" title="Live control" description="Start fixtures, update scores and finish matches. Scores stay editable until you explicitly finish the match." actions={<Button variant="outline" size="sm" onClick={load} disabled={fetching}><RefreshCw className={cn(fetching && "animate-spin")} /> Refresh</Button>} />

      <Select value={eventId} onValueChange={setEventId}>
        <SelectTrigger className="w-full max-w-xs">
          <SelectValue placeholder="Select event…" />
        </SelectTrigger>
        <SelectContent>
          {events.map((e) => (
            <SelectItem key={e.id} value={e.id}>
              {e.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {live.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-destructive flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-destructive animate-pulse" /> Live now ({live.length})
          </h2>
          {live.map((m) => (
            <MatchRow
              key={m.id}
              match={m}
              onOpen={openMatch}
              onFinish={finishMatch}
              onStatus={setStatus}
              saving={saving}
            />
          ))}
        </section>
      )}

      {ready.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Ready to start ({ready.length})
          </h2>
          {ready.map((m) => (
            <MatchRow
              key={m.id}
              match={m}
              onOpen={openMatch}
              onFinish={finishMatch}
              onStatus={setStatus}
              saving={saving}
            />
          ))}
        </section>
      )}

      {finished.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Finished ({finished.length})
          </h2>
          {finished.map((m) => (
            <MatchRow
              key={m.id}
              match={m}
              onOpen={openMatch}
              onFinish={finishMatch}
              onStatus={setStatus}
              saving={saving}
            />
          ))}
        </section>
      )}

      {!fetching && matches.length === 0 && (
        <Card className="p-12 text-center">
          <Radio className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
          <p className="text-muted-foreground">No matches yet. Generate fixtures first.</p>
        </Card>
      )}

      <Dialog open={!!active} onOpenChange={(o) => !o && setActive(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {active?.team_a?.name ?? "TBD"} vs {active?.team_b?.name ?? "TBD"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3">
              <div>
                <Label className="text-xs">{active?.team_a?.name}</Label>
                <Input
                  type="number"
                  min="0"
                  value={scoreA}
                  onChange={(e) => setScoreA(e.target.value)}
                  className="text-center text-xl font-bold h-12"
                  disabled={active?.status === "completed"}
                />
              </div>
              <div className="text-muted-foreground font-bold pb-3">—</div>
              <div>
                <Label className="text-xs">{active?.team_b?.name}</Label>
                <Input
                  type="number"
                  min="0"
                  value={scoreB}
                  onChange={(e) => setScoreB(e.target.value)}
                  className="text-center text-xl font-bold h-12"
                  disabled={active?.status === "completed"}
                />
              </div>
            </div>
            <Button onClick={saveScore} disabled={saving || active?.status === "completed"} className="w-full shadow-court">
              {saving ? "Saving…" : "Update score"}
            </Button>
            {active?.status === "completed" && (
              <p className="text-xs text-muted-foreground">Reopen the match before correcting its score.</p>
            )}
            <div className="flex flex-wrap gap-2">
              {active?.status !== "live" && active?.status !== "completed" && (
                <Button size="sm" variant="outline" onClick={() => active && setStatus(active, "live")}>
                  <Play className="h-3.5 w-3.5 mr-1" /> Set live
                </Button>
              )}
              {active?.status === "live" && (
                <Button size="sm" variant="outline" onClick={() => active && finishMatch(active)}>
                  <Square className="h-3.5 w-3.5 mr-1" /> Finish
                </Button>
              )}
              {active?.status === "completed" && (
                <Button size="sm" variant="outline" disabled={saving} onClick={() => active && reopenMatch(active)}>
                  <RotateCcw className="h-3.5 w-3.5 mr-1" /> Reopen
                </Button>
              )}
            </div>
            {active && statusMeta(active.status).playable && (
              <div className="border-t border-border pt-3">
                <Label className="text-xs mb-2 block">Match phase</Label>
                <div className="flex flex-wrap gap-1.5">
                  {LIVE_PHASES.map((s) => (
                    <Button
                      key={s}
                      size="sm"
                      variant={active.status === s ? "default" : "outline"}
                      className="h-7 text-xs"
                      disabled={saving || active.status === "completed"}
                      onClick={() => active && setStatus(active, s)}
                    >
                      {statusMeta(s).label}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            {active && (
              <div className="border-t border-border pt-3">
                <Label className="text-xs mb-2 block">Administrative outcome</Label>
                <div className="flex flex-wrap gap-1.5">
                  {ADMIN_OUTCOMES.map((s) => (
                    <Button
                      key={s}
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      disabled={saving || active.status === "completed"}
                      onClick={() => active && setStatus(active, s)}
                    >
                      {statusMeta(s).label}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            {active && (
              <div>
                <h3 className="text-sm font-semibold mb-2">Timeline</h3>
                <MatchTimeline matchId={active.id} isAdmin sport={events.find((e) => e.id === eventId)?.sport} />
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MatchRow({
  match,
  onOpen,
  onFinish,
  onStatus,
  saving,
}: {
  match: LiveMatch;
  onOpen: (m: LiveMatch) => void;
  onFinish: (m: LiveMatch) => void;
  onStatus: (m: LiveMatch, status: MatchStatus) => void;
  saving: boolean;
}) {
  const isLive = match.status === "live";
  const isDone = match.status === "completed";
  return (
    <Card
      className={cn(
        "p-4 shadow-card relative overflow-hidden",
        isLive && "ring-1 ring-destructive/40"
      )}
    >
      {isLive && (
        <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-destructive to-transparent animate-pulse" />
      )}
      <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
          Round {match.round} · #{match.match_number}
        </span>
        <span
          className={cn(
            "text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border",
            isLive
              ? "bg-destructive/15 text-destructive border-destructive/30"
              : isDone
                ? "bg-success/15 text-success border-success/30"
                : "bg-muted text-muted-foreground border-transparent"
          )}
        >
          {isLive ? "● LIVE" : match.status}
        </span>
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 mb-3">
        <div className="font-semibold text-sm truncate">{match.team_a?.name ?? "TBD"}</div>
        <div className="font-bold text-xl tabular-nums px-2">
          {isLive || isDone ? `${match.score_a ?? 0} – ${match.score_b ?? 0}` : "vs"}
        </div>
        <div className="font-semibold text-sm truncate text-right">{match.team_b?.name ?? "TBD"}</div>
      </div>
      <div className="flex items-center gap-1.5 flex-wrap border-t border-border pt-3">
        <Button
          size="sm"
          variant="outline"
          className="h-8 text-xs"
          onClick={() => onOpen(match)}
        >
          {isLive ? "Update score" : isDone ? "View/reopen" : "Manage"}
        </Button>
        {!isLive && !isDone && match.team_a && match.team_b && (
          <Button
            size="sm"
            className="h-9 border-success/40 bg-success/15 text-xs text-success hover:bg-success/25"
            onClick={() => onStatus(match, "live")}
            disabled={saving}
          >
            <Play className="h-3 w-3 mr-1" /> Go live
          </Button>
        )}
        {isLive && (
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() => onFinish(match)}
            disabled={saving}
          >
            <Square className="h-3 w-3 mr-1" /> Finish
          </Button>
        )}
      </div>
    </Card>
  );
}
