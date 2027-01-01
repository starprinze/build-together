import type { LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({ label, value, icon: Icon, to, hint, className }: {
  label: string;
  value: string | number | undefined;
  icon: LucideIcon;
  to?: string;
  hint?: string;
  className?: string;
}) {
  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-md bg-secondary text-primary"><Icon className="h-4 w-4" /></span>
        {to && <ArrowUpRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />}
      </div>
      <div className="mt-6 font-display text-4xl font-semibold leading-none tracking-tight">{value ?? "—"}</div>
      <div className="mt-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">{label}</div>
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </>
  );
  const classes = cn("group block h-full p-5 transition-colors hover:border-primary/45", className);
  return to ? <Link to={to}><Card className={classes}>{content}</Card></Link> : <Card className={classes}>{content}</Card>;
}
