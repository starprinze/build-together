import type { LucideIcon } from "lucide-react";
import { Inbox } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function EmptyState({ icon: Icon = Inbox, title, description, action, className }: {
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("flex min-h-56 flex-col items-center justify-center border-dashed p-8 text-center", className)}>
      <span className="mb-4 grid h-11 w-11 place-items-center rounded-lg bg-secondary text-muted-foreground"><Icon className="h-5 w-5" /></span>
      <h3 className="font-display text-xl font-semibold uppercase tracking-wide">{title}</h3>
      <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </Card>
  );
}

export function LoadingCards({ count = 6, className }: { count?: number; className?: string }) {
  return (
    <div className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-3", className)} aria-label="Loading content" aria-busy="true">
      {Array.from({ length: count }).map((_, index) => (
        <Card key={index} className="space-y-5 p-5">
          <div className="flex items-center justify-between"><Skeleton className="h-4 w-24" /><Skeleton className="h-6 w-16 rounded-full" /></div>
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </Card>
      ))}
    </div>
  );
}
