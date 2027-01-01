import { Link } from "react-router-dom";
import { ArrowUpRight, CalendarDays } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export interface TournamentSummary {
  id: string;
  name: string;
  sport: string;
  start_date: string;
  end_date: string;
  status: "upcoming" | "ongoing" | "completed";
}

export function TournamentCard({ event, index }: { event: TournamentSummary; index?: number }) {
  return (
    <Link to={`/events/${event.id}`} className="group block h-full">
      <Card className="relative flex h-full min-h-64 flex-col overflow-hidden p-5 transition-colors hover:border-primary/50 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <span className="font-display text-5xl font-semibold leading-none text-secondary-foreground/15">{String((index ?? 0) + 1).padStart(2, "0")}</span>
          <Badge variant={event.status === "ongoing" ? "default" : "outline"}>{event.status}</Badge>
        </div>
        <div className="my-auto py-6">
          <p className="eyebrow mb-2">{event.sport}</p>
          <h3 className="font-display text-3xl font-semibold uppercase leading-none tracking-tight transition-colors group-hover:text-primary">{event.name}</h3>
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
          <span className="flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays className="h-4 w-4 shrink-0" />{new Date(event.start_date).toLocaleDateString(undefined, { month: "short", day: "numeric" })} — {new Date(event.end_date).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary" />
        </div>
      </Card>
    </Link>
  );
}
