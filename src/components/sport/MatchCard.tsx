import { memo } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Radio } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface PublicMatch {
  id: string;
  event_id: string;
  match_number: number;
  round: number;
  status: "pending" | "live" | "completed" | "cancelled" | "bye";
  score_a: number | null;
  score_b: number | null;
  prediction_deadline?: string | null;
  team_a: { name: string } | null;
  team_b: { name: string } | null;
}

const statusLabel: Record<PublicMatch["status"], string> = {
  live: "Live", pending: "Upcoming", completed: "Full time", cancelled: "Cancelled", bye: "Bye",
};

export const MatchCard = memo(function MatchCard({ match, className }: { match: PublicMatch; className?: string }) {
  const hasScore = match.status === "live" || match.status === "completed";
  return (
    <Link to={`/events/${match.event_id}`} className="group block h-full" aria-label={`${match.team_a?.name ?? "TBD"} versus ${match.team_b?.name ?? "TBD"}`}>
      <Card className={cn("relative flex h-full min-h-52 flex-col overflow-hidden p-5 transition-colors hover:border-primary/50", match.status === "live" && "border-destructive/40", className)}>
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.13em] text-muted-foreground">Round {match.round} <span className="mx-1 text-border">/</span> Match {match.match_number}</span>
          <Badge variant={match.status === "live" ? "destructive" : "outline"} className="gap-1.5 uppercase">
            {match.status === "live" && <Radio className="h-3 w-3 animate-pulse" />}
            {statusLabel[match.status]}
          </Badge>
        </div>
        <div className="my-auto grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 py-6">
          <Team name={match.team_a?.name ?? "TBD"} winner={hasScore && (match.score_a ?? 0) > (match.score_b ?? 0)} />
          {hasScore ? (
            <div className="flex items-center gap-2 font-display text-4xl font-semibold leading-none tabular-nums sm:text-5xl">
              <span>{match.score_a ?? 0}</span><span className="text-xl text-muted-foreground">:</span><span>{match.score_b ?? 0}</span>
            </div>
          ) : <span className="font-display text-lg font-semibold uppercase text-muted-foreground">VS</span>}
          <Team name={match.team_b?.name ?? "TBD"} align="right" winner={hasScore && (match.score_b ?? 0) > (match.score_a ?? 0)} />
        </div>
        <div className="flex min-h-5 items-center justify-between gap-3 border-t border-border pt-3 text-[11px] text-muted-foreground">
          <span className="truncate">{match.status === "pending" && match.prediction_deadline ? `Predict by ${new Date(match.prediction_deadline).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}` : "Open match centre"}</span>
          <ArrowUpRight className="h-4 w-4 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
        </div>
      </Card>
    </Link>
  );
});

function Team({ name, align = "left", winner }: { name: string; align?: "left" | "right"; winner?: boolean }) {
  return (
    <div className={cn("flex min-w-0 items-center gap-2.5", align === "right" && "flex-row-reverse text-right")}>
      <span className="hidden h-8 w-8 shrink-0 place-items-center rounded-md bg-secondary font-display text-sm font-semibold uppercase text-muted-foreground sm:grid">{name.slice(0, 2)}</span>
      <span className={cn("line-clamp-2 text-sm font-semibold leading-5", winner && "text-foreground", !winner && "text-muted-foreground")} title={name}>{name}</span>
    </div>
  );
}
