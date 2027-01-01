import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import CreateOrganization from "@/components/CreateOrganization";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/sport/PageHeader";
import { StatCard } from "@/components/sport/StatCard";
import { Activity, ArrowRight, CalendarPlus, Check, Circle, Image, Radio, Sparkles, Swords, Target, Trophy, Users } from "lucide-react";

interface Org { id: string; name: string; slug: string; description: string | null }
interface ActivityRow { id: string; title: string; body: string | null; created_at: string }
const startOfToday = () => { const date = new Date(); date.setHours(0, 0, 0, 0); return date.toISOString(); };

export default function OrgDashboard() {
  const { user, managedOrgId, isSuperAdmin, orgRole, loading } = useAuth();
  const [org, setOrg] = useState<Org | null>(null);
  const [counts, setCounts] = useState({ events: 0, teams: 0, live: 0, predToday: 0 });
  const [activity, setActivity] = useState<ActivityRow[]>([]);
  const [busy, setBusy] = useState(true);

  const load = async () => {
    if (!managedOrgId) { setBusy(false); return; }
    setBusy(true);
    const { data: orgRow } = await supabase.from("organizations").select("id,name,slug,description").eq("id", managedOrgId).maybeSingle();
    setOrg((orgRow as Org) ?? null);
    const { data: events } = await supabase.from("events").select("id").eq("organization_id", managedOrgId).neq("status", "archived");
    const eventIds = (events ?? []).map((event) => event.id);
    let teams = 0, live = 0, predToday = 0;
    let acts: ActivityRow[] = [];
    if (eventIds.length) {
      const [teamRes, liveRes, matchRes, actRes] = await Promise.all([
        supabase.from("teams").select("id", { count: "exact", head: true }).in("event_id", eventIds),
        supabase.from("matches").select("id", { count: "exact", head: true }).in("event_id", eventIds).eq("status", "live"),
        supabase.from("matches").select("id").in("event_id", eventIds),
        supabase.from("notifications").select("id,title,body,created_at").in("event_id", eventIds).order("created_at", { ascending: false }).limit(6),
      ]);
      teams = teamRes.count ?? 0; live = liveRes.count ?? 0; acts = (actRes.data as ActivityRow[]) ?? [];
      const matchIds = (matchRes.data ?? []).map((match) => match.id);
      if (matchIds.length) { const { count } = await supabase.from("predictions").select("id", { count: "exact", head: true }).in("match_id", matchIds).gte("created_at", startOfToday()); predToday = count ?? 0; }
    }
    setCounts({ events: eventIds.length, teams, live, predToday }); setActivity(acts); setBusy(false);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the selected id changes
  useEffect(() => { void load(); }, [managedOrgId]);

  if (loading || busy) return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, index) => <Card key={index} className="h-40 animate-pulse bg-muted" />)}</div>;
  if (!user) return <div className="mx-auto max-w-xl py-12 text-center"><h1 className="font-display text-4xl font-semibold uppercase">Sign in to continue</h1><p className="mt-3 text-muted-foreground">Create an account or sign in to start your organisation.</p><Button asChild className="mt-6"><Link to="/login?redirect=/organizer">Sign in</Link></Button></div>;
  if (!managedOrgId && !isSuperAdmin) return <CreateOrganization onCreated={load} />;
  if (!managedOrgId && isSuperAdmin) return <div className="mx-auto max-w-xl py-12 text-center"><h1 className="font-display text-4xl font-semibold uppercase">Platform control</h1><p className="mt-3 text-muted-foreground">Open the platform-wide control centre.</p><Button asChild className="mt-6"><Link to="/super-admin">Open Super Admin</Link></Button></div>;

  const setup = [
    { label: "Create a tournament", done: counts.events > 0, to: "/organizer/events" },
    { label: "Register at least two teams", done: counts.teams >= 2, to: "/organizer/teams" },
    { label: "Build your fixture schedule", done: counts.events > 0 && counts.teams >= 2, to: "/organizer/matches" },
  ];
  const quickActions = [
    { to: "/organizer/events", label: "Create tournament", icon: CalendarPlus, desc: "Set the sport, dates and format" },
    { to: "/organizer/teams", label: "Add teams", icon: Users, desc: "Build your tournament roster" },
    { to: "/organizer/matches", label: "Build fixtures", icon: Sparkles, desc: "Generate groups or a bracket" },
    { to: "/organizer/live", label: "Open live control", icon: Swords, desc: "Start matches and record scores" },
  ];

  return <div className="space-y-8">
    <PageHeader eyebrow="Organiser workspace" title={org?.name ?? "Your organisation"} description={org?.description ?? "Everything you need to run a clear, connected tournament."} actions={<><Badge variant="secondary" className="h-9 px-3">{orgRole ?? "organizer"}</Badge><Button asChild><Link to="/organizer/events"><CalendarPlus /> New tournament</Link></Button></>} />
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><StatCard label="Active tournaments" value={counts.events} icon={Trophy} /><StatCard label="Live matches" value={counts.live} icon={Radio} /><StatCard label="Predictions today" value={counts.predToday} icon={Target} /><StatCard label="Registered teams" value={counts.teams} icon={Users} /></div>
    <div className="grid items-start gap-5 xl:grid-cols-[1.5fr_0.8fr]">
      <div className="space-y-5">
        <Card className="p-5 sm:p-6"><div className="mb-5"><p className="eyebrow">Next steps</p><h2 className="section-title mt-1">Tournament checklist</h2></div><div className="grid gap-2">{setup.map((step) => <Link key={step.label} to={step.to} className="flex min-h-12 items-center gap-3 rounded-md border border-border px-3 py-2 text-sm transition-colors hover:border-primary/40"><span className={step.done ? "text-primary" : "text-muted-foreground"}>{step.done ? <Check className="h-4 w-4" /> : <Circle className="h-4 w-4" />}</span><span className="flex-1">{step.label}</span><ArrowRight className="h-4 w-4 text-muted-foreground" /></Link>)}</div></Card>
        <section><div className="mb-4"><p className="eyebrow">Run the show</p><h2 className="section-title mt-1">Quick actions</h2></div><div className="grid gap-3 sm:grid-cols-2">{quickActions.map((action) => <Link key={action.label} to={action.to} className="group"><Card className="flex h-full items-start gap-4 p-5 transition-colors hover:border-primary/50"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-secondary text-primary"><action.icon className="h-5 w-5" /></span><span><span className="block font-display text-xl font-semibold uppercase">{action.label}</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">{action.desc}</span></span></Card></Link>)}</div></section>
      </div>
      <div className="space-y-5"><Card className="p-5 sm:p-6"><div className="mb-4 flex items-center gap-2"><Activity className="h-5 w-5 text-primary" /><h2 className="font-display text-2xl font-semibold uppercase">Recent activity</h2></div>{activity.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No recent tournament activity.</p> : <ul className="divide-y divide-border">{activity.map((item) => <li key={item.id} className="py-3"><p className="text-sm font-semibold">{item.title}</p>{item.body && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{item.body}</p>}<p className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">{new Date(item.created_at).toLocaleDateString()}</p></li>)}</ul>}</Card><Card className="p-5"><Image className="h-5 w-5 text-primary" /><h3 className="mt-4 font-display text-xl font-semibold uppercase">Share the atmosphere</h3><p className="mt-2 text-xs leading-5 text-muted-foreground">Add photos and video highlights to your tournament gallery.</p><Button asChild variant="outline" size="sm" className="mt-4 w-full"><Link to="/organizer/gallery">Open gallery <ArrowRight /></Link></Button></Card></div>
    </div>
  </div>;
}
