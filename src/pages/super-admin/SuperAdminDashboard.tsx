import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/sport/PageHeader";
import { StatCard } from "@/components/sport/StatCard";
import { Activity, ArrowRight, BarChart3, Building2, FileText, HardDrive, Radio, ShieldCheck, Target, Trophy, Users } from "lucide-react";

interface Metrics { organizations: number; events: number; users: number; liveMatches: number; predictionsToday: number; totalPredictions: number; mediaItems: number }
interface ActivityRow { id: string; title: string; body: string | null; created_at: string }
const startOfToday = () => { const date = new Date(); date.setHours(0, 0, 0, 0); return date.toISOString(); };

export default function SuperAdminDashboard() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [activity, setActivity] = useState<ActivityRow[]>([]);
  useEffect(() => {
    const load = async () => {
      const today = startOfToday();
      const [orgs, events, users, live, predToday, predTotal, media, acts] = await Promise.all([
        supabase.from("organizations").select("id", { count: "exact", head: true }), supabase.from("events").select("id", { count: "exact", head: true }), supabase.from("profiles").select("id", { count: "exact", head: true }), supabase.from("matches").select("id", { count: "exact", head: true }).eq("status", "live"), supabase.from("predictions").select("id", { count: "exact", head: true }).gte("created_at", today), supabase.from("predictions").select("id", { count: "exact", head: true }), supabase.from("event_photos").select("id", { count: "exact", head: true }), supabase.from("notifications").select("id,title,body,created_at").order("created_at", { ascending: false }).limit(8),
      ]);
      setMetrics({ organizations: orgs.count ?? 0, events: events.count ?? 0, users: users.count ?? 0, liveMatches: live.count ?? 0, predictionsToday: predToday.count ?? 0, totalPredictions: predTotal.count ?? 0, mediaItems: media.count ?? 0 });
      setActivity((acts.data as ActivityRow[]) ?? []);
    };
    void load();
  }, []);
  const storageMb = ((metrics?.mediaItems ?? 0) * 1.6).toFixed(1);
  const cards = [
    { label: "Organisations", value: metrics?.organizations, icon: Building2, to: "/super-admin/organizations" }, { label: "Tournaments", value: metrics?.events, icon: Trophy, to: "/super-admin/events" }, { label: "Platform users", value: metrics?.users, icon: Users, to: "/super-admin/users" }, { label: "Live matches", value: metrics?.liveMatches, icon: Radio, to: "/super-admin/live" }, { label: "Predictions today", value: metrics?.predictionsToday, icon: Target, to: "/super-admin/analytics" }, { label: "Total predictions", value: metrics?.totalPredictions, icon: BarChart3, to: "/super-admin/analytics" }, { label: "Media items", value: metrics?.mediaItems, icon: HardDrive, to: "/super-admin/gallery" }, { label: "Storage estimate", value: `${storageMb} MB`, icon: HardDrive, to: "/super-admin/reports" },
  ];
  return <div className="space-y-8"><PageHeader eyebrow="Global command centre" title="Platform overview" description="Monitor organisations, competitions and engagement across Sportlified. Super Admin access includes every organiser operation." actions={<div className="flex items-center gap-2 rounded-md border border-primary/30 bg-accent/35 px-3 py-2 text-xs font-bold uppercase tracking-wider text-primary"><ShieldCheck className="h-4 w-4" /> Full platform access</div>} /><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{cards.map((card) => <StatCard key={card.label} {...card} />)}</div><section className="grid items-start gap-5 xl:grid-cols-[1.4fr_0.8fr]"><Card className="p-5 sm:p-6"><div className="mb-4 flex items-center justify-between"><div><p className="eyebrow">Across the platform</p><h2 className="section-title mt-1">Recent activity</h2></div><Activity className="h-5 w-5 text-primary" /></div>{activity.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">No recent platform activity.</p> : <ul className="divide-y divide-border">{activity.map((item) => <li key={item.id} className="flex gap-4 py-4"><span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" /><div className="min-w-0"><p className="text-sm font-semibold">{item.title}</p>{item.body && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{item.body}</p>}<p className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">{new Date(item.created_at).toLocaleString()}</p></div></li>)}</ul>}</Card><Card className="p-5 sm:p-6"><p className="eyebrow">Platform operations</p><h2 className="section-title mb-5 mt-1">Quick actions</h2><div className="space-y-2">{[{ to: "/super-admin/organizations", label: "Manage organisations", icon: Building2 }, { to: "/super-admin/events", label: "Manage tournaments", icon: Trophy }, { to: "/super-admin/users", label: "Roles & access", icon: Users }, { to: "/super-admin/reports", label: "Exports & reports", icon: FileText }].map((action) => <Link key={action.to} to={action.to} className="flex min-h-12 items-center gap-3 rounded-md border border-border px-3 py-2 text-sm transition-colors hover:border-primary/40"><action.icon className="h-4 w-4 text-primary" /><span className="flex-1">{action.label}</span><ArrowRight className="h-4 w-4 text-muted-foreground" /></Link>)}</div></Card></section></div>;
}
