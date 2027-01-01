import { Card } from "@/components/ui/card";
import { StatusPill, type MatchRow } from "@/components/BracketView";
import { cn } from "@/lib/utils";

/** League / round-robin / Swiss fixtures: plain matchday lists, never knockout labels. */
export function RoundFixtures({ matches, onDetailsClick }: { matches: MatchRow[]; onDetailsClick?: (m: MatchRow) => void }) {
  const byRound = new Map<number, MatchRow[]>();
  for (const m of matches) byRound.set(m.round, [...(byRound.get(m.round) ?? []), m]);
  const rounds = [...byRound.entries()].sort((a, b) => a[0] - b[0]);
  return (
    <div className="space-y-6">
      {rounds.map(([round, rows]) => (
        <section key={round} aria-label={`Matchday ${round}`}>
          <p className="eyebrow mb-2">Matchday {round}</p>
          <div className="grid gap-3 md:grid-cols-2">
            {rows.sort((a, b) => a.match_number - b.match_number).map((m) => {
              const done = m.status === "completed";
              const a = m.team_a?.name ?? "TBD";
              const b = m.team_b?.name ?? "TBD";
              return (
                <Card key={m.id} className="p-0">
                  <button type="button" onClick={() => onDetailsClick?.(m)} className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-3 p-4 text-left text-sm">
                    <span className={cn("truncate", done && m.score_a != null && m.score_b != null && m.score_a > m.score_b && "font-bold")}>{a}</span>
                    <span className="rounded-md bg-secondary px-3 py-1 font-display text-lg font-semibold tabular-nums">
                      {m.status === "pending" || m.status === "ready" ? "vs" : `${m.score_a ?? 0} : ${m.score_b ?? 0}`}
                    </span>
                    <span className={cn("truncate text-right", done && m.score_a != null && m.score_b != null && m.score_b > m.score_a && "font-bold")}>{b}</span>
                  </button>
                  <div className="flex items-center justify-between border-t border-border px-4 py-2 text-xs text-muted-foreground">
                    <span>Match {m.match_number}</span>
                    <StatusPill status={m.status} />
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
