import { Link } from "react-router-dom";
import { Zap } from "lucide-react";
import { cn } from "@/lib/utils";

export function Brand({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <Link to="/" className={cn("group inline-flex items-center gap-2.5", className)} aria-label="Sportlified home">
      <span className="relative grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-md bg-primary text-primary-foreground transition-transform group-hover:-rotate-3">
        <Zap className="h-5 w-5 fill-current" strokeWidth={2.5} />
        <span className="absolute -bottom-2 -right-2 h-4 w-4 rotate-45 bg-foreground/15" aria-hidden />
      </span>
      {!compact && (
        <span className="font-display text-[1.45rem] font-semibold uppercase leading-none tracking-[0.035em]">
          Sport<span className="text-primary">lified</span>
        </span>
      )}
    </Link>
  );
}
