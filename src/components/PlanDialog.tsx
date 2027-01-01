import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { PLANS, asPlan, formatNaira, upgradeOptions } from "@/lib/plans";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eventId: string;
  eventName: string;
  plan: string | null | undefined;
}

// Shows what each plan includes and sends the organiser to Paystack to pay for one tournament.
export default function PlanDialog({ open, onOpenChange, eventId, eventName, plan }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const current = PLANS[asPlan(plan)];
  const options = upgradeOptions(plan);

  const pay = async (target: string) => {
    setBusy(target);
    try {
      const { data, error } = await supabase.functions.invoke("paystack-checkout", {
        body: { eventId, plan: target, returnUrl: window.location.href.split("?")[0] },
      });
      if (error) throw error;
      const url = (data as { url?: string; error?: string })?.url;
      if (!url) throw new Error((data as { error?: string })?.error ?? "Could not start the payment.");
      window.location.href = url;
    } catch (e) {
      toast.error((e as Error).message || "Could not start the payment.");
      setBusy(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Upgrade {eventName}</DialogTitle>
          <DialogDescription>
            Plans are paid once per tournament. This tournament is on {current.name}: {current.blurb}
          </DialogDescription>
        </DialogHeader>
        {options.length === 0 ? (
          <p className="text-sm text-muted-foreground">This tournament is already on the highest plan.</p>
        ) : (
          <div className="space-y-3">
            {options.map((p) => (
              <Card key={p.id} className="p-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-display font-semibold">{p.name}</span>
                    <Badge variant="secondary">{formatNaira(p.priceNaira)} per tournament</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">{p.blurb}</p>
                </div>
                <Button onClick={() => pay(p.id)} disabled={busy !== null} className="shrink-0">
                  {busy === p.id ? "Opening…" : `Pay ${formatNaira(p.priceNaira)}`}
                </Button>
              </Card>
            ))}
            <p className="text-xs text-muted-foreground">
              You pay on Paystack. The plan unlocks as soon as the payment is confirmed.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
