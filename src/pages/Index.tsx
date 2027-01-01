import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays, Camera, ClipboardList, GitBranch, Medal, Radio, Target, Trophy, Users, Workflow, ListOrdered, Smartphone, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import { Brand } from "@/components/sport/Brand";
import { MatchCard, type PublicMatch } from "@/components/sport/MatchCard";
import { TournamentCard, type TournamentSummary } from "@/components/sport/TournamentCard";
import { EmptyState, LoadingCards } from "@/components/sport/States";
import { cn } from "@/lib/utils";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

const PHOTO_BUCKET = "event-photos";
function thumbUrl(path: string | null, fallback: string) {
  if (!path) return fallback;
  const { data } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path, { transform: { width: 480, height: 480, resize: "cover" } });
  return data.publicUrl ?? fallback;
}

interface LeaderRow { user_id: string; username: string | null; total_points: number }
interface Highlight { id: string; event_id: string; url: string; thumbnail_url: string | null; caption: string | null; media_type: "image" | "video" | null }

export default function Index() {
  const { user } = useAuth();
  const [events, setEvents] = useState<TournamentSummary[]>([]);
  const [liveMatches, setLiveMatches] = useState<PublicMatch[]>([]);
  const [upcomingMatches, setUpcomingMatches] = useState<PublicMatch[]>([]);
  const [recentResults, setRecentResults] = useState<PublicMatch[]>([]);
  const [topPlayers, setTopPlayers] = useState<LeaderRow[]>([]);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const matchSelect = "id,event_id,match_number,round,status,score_a,score_b,prediction_deadline,team_a:team_a_id(name),team_b:team_b_id(name)";
      const [evRes, liveRes, upRes, doneRes, hlRes] = await Promise.all([
        supabase.from("events").select("id,name,sport,start_date,end_date,status").eq("is_published", true).neq("status", "archived").order("start_date", { ascending: false }),
        supabase.from("matches").select(matchSelect).eq("status", "live").order("created_at", { ascending: false }).limit(6),
        supabase.from("matches").select(matchSelect).eq("status", "pending").not("team_a_id", "is", null).not("team_b_id", "is", null).order("created_at", { ascending: false }).limit(6),
        supabase.from("matches").select(matchSelect).eq("status", "completed").order("created_at", { ascending: false }).limit(4),
        supabase.from("event_photos").select("id,event_id,url,thumbnail_url,caption,media_type").order("created_at", { ascending: false }).limit(8),
      ]);
      if (cancelled) return;
      if (evRes.error || liveRes.error || upRes.error || doneRes.error) setError(true);
      const evs = (evRes.data as TournamentSummary[]) ?? [];
      setEvents(evs);
      setLiveMatches((liveRes.data as unknown as PublicMatch[]) ?? []);
      setUpcomingMatches((upRes.data as unknown as PublicMatch[]) ?? []);
      setRecentResults((doneRes.data as unknown as PublicMatch[]) ?? []);
      setHighlights((hlRes.data as unknown as Highlight[]) ?? []);
      const spotlight = evs.find((event) => event.status === "ongoing") ?? evs[0];
      if (spotlight) {
        const { data } = await supabase.from("event_leaderboard").select("user_id,username,total_points").eq("event_id", spotlight.id).order("total_points", { ascending: false }).limit(5);
        if (!cancelled) setTopPlayers((data as unknown as LeaderRow[]) ?? []);
      }
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const channel = supabase.channel("home-live-matches").on("postgres_changes", { event: "UPDATE", schema: "public", table: "matches" }, (payload) => {
      const match = payload.new as PublicMatch;
      setLiveMatches((current) => {
        const index = current.findIndex((item) => item.id === match.id);
        if (match.status === "live" && index >= 0) return current.map((item) => item.id === match.id ? { ...item, ...match } : item);
        return match.status === "live" ? current : current.filter((item) => item.id !== match.id);
      });
    }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const featured = useMemo(() => events.find((event) => event.status === "ongoing") ?? events[0], [events]);
  const sectionMatches = liveMatches.length > 0 ? liveMatches : upcomingMatches;

  return (
    <div>
      <section className="relative overflow-hidden border-b border-border">
        <div className="sport-grid pointer-events-none absolute inset-y-0 right-0 hidden w-1/2 opacity-50 lg:block" aria-hidden />
        <div className="container relative grid min-h-[34rem] items-center gap-10 py-12 lg:grid-cols-[1.08fr_0.92fr] lg:py-16">
          <div className="max-w-2xl">
            <div className="mb-5 flex items-center gap-3"><span className="h-px w-8 bg-primary" /><p className="eyebrow">Tournament management for schools</p></div>
            <h1 className="font-display text-[3.4rem] font-bold uppercase leading-[0.88] tracking-[-0.03em] sm:text-[5.2rem] lg:text-[6rem]">Run your tournament.<br /><span className="text-primary">Follow every match.</span></h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">Sportlified helps schools and campuses organise sports competitions without spreadsheets and group chats. Set up teams, generate fixtures and brackets, score matches live and share results and standings with everyone.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg"><Link to="/admin/login?mode=signup">Run a tournament <ArrowRight /></Link></Button>
              <Button asChild size="lg" variant="outline"><Link to="/events">Follow a tournament</Link></Button>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">Already organising? <Link to="/admin/login" className="font-semibold text-primary underline-offset-4 hover:underline">Organiser sign in</Link></p>
            {(liveMatches.length > 0 || events.length > 0) && (
              <div className="mt-8 flex flex-wrap gap-x-8 gap-y-3 border-t border-border pt-5">
                {liveMatches.length > 0 && <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground"><Radio className="h-4 w-4 text-live" /> {liveMatches.length} live now</span>}
                {events.length > 0 && <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground"><Trophy className="h-4 w-4 text-primary" /> {events.length} published {events.length === 1 ? "tournament" : "tournaments"}</span>}
              </div>
            )}
          </div>

          <Card className="relative overflow-hidden border-foreground/10 p-0 shadow-elevated">
            <div className="flex items-center justify-between border-b border-border bg-secondary/45 px-5 py-4 sm:px-6"><span className="eyebrow">Featured tournament</span>{featured && <Badge variant={featured.status === "ongoing" ? "default" : "outline"}>{featured.status}</Badge>}</div>
            {featured ? (
              <div className="p-5 sm:p-7">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">{featured.sport}</p>
                <h2 className="mt-2 font-display text-4xl font-bold uppercase leading-none sm:text-5xl">{featured.name}</h2>
                <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><CalendarDays className="h-4 w-4" />{new Date(featured.start_date).toLocaleDateString(undefined, { month: "short", day: "numeric" })} — {new Date(featured.end_date).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</p>
                <div className="mt-7 border-y border-border py-6">
                  <div className="mb-5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground"><span>{liveMatches[0] ? "Happening now" : "Next on the schedule"}</span><Radio className={cn("h-4 w-4", liveMatches[0] && "animate-pulse text-live")} /></div>
                  {sectionMatches[0] ? <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4"><HeroTeam name={sectionMatches[0].team_a?.name ?? "TBD"} /><div className="font-display text-4xl font-bold tabular-nums">{sectionMatches[0].status === "pending" ? "VS" : `${sectionMatches[0].score_a ?? 0} : ${sectionMatches[0].score_b ?? 0}`}</div><HeroTeam name={sectionMatches[0].team_b?.name ?? "TBD"} align="right" /></div> : <p className="py-3 text-sm text-muted-foreground">Fixtures will appear here as soon as they are published.</p>}
                </div>
                <Button asChild className="mt-6 w-full" size="lg"><Link to={`/events/${featured.id}`}>Open tournament centre <ArrowRight /></Link></Button>
              </div>
            ) : <div className="grid min-h-80 place-items-center p-8 text-center"><div><Brand className="justify-center" /><p className="mt-5 text-sm text-muted-foreground">Published tournaments will take centre stage here.</p></div></div>}
          </Card>
        </div>
      </section>

      <section className="page-shell" aria-labelledby="what-is">
        <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
          <div>
            <p className="eyebrow">What is Sportlified</p>
            <h2 id="what-is" className="section-title mt-2">One place for the whole competition</h2>
            <p className="mt-4 text-muted-foreground">Inter-house and inter-school competitions usually run on paper fixtures, spreadsheets and messages that get out of date. Sportlified keeps the draw, the schedule, the scores and the tables in one shared place that updates as matches finish.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="p-5"><ClipboardList className="h-5 w-5 text-primary" /><h3 className="mt-3 font-display text-2xl font-bold uppercase">For organisers</h3><p className="mt-2 text-sm text-muted-foreground">Create a tournament, add teams, choose a format, generate the fixtures and run match day from your phone.</p><Button asChild variant="link" className="mt-2 h-auto p-0"><Link to="/admin/login?mode=signup">Set up your organisation <ArrowRight /></Link></Button></Card>
            <Card className="p-5"><Users className="h-5 w-5 text-primary" /><h3 className="mt-3 font-display text-2xl font-bold uppercase">For fans</h3><p className="mt-2 text-sm text-muted-foreground">Follow brackets, fixtures and results without an account. Sign in to predict match winners and climb the leaderboard.</p><Button asChild variant="link" className="mt-2 h-auto p-0"><Link to="/events">Browse tournaments <ArrowRight /></Link></Button></Card>
          </div>
        </div>
      </section>

      <section className="page-shell" aria-labelledby="see-title">
        <p className="eyebrow">See it in action</p>
        <h2 id="see-title" className="section-title mt-2">Brackets that update as matches finish</h2>
        <p className="mt-3 max-w-2xl text-muted-foreground">This is the public tournament page fans see. Winners move into the next round and live matches show their score.</p>
        <div className="mt-6 grid gap-5 md:grid-cols-[1.6fr_0.6fr] md:items-start">
          <figure><img src="/screens/bracket-desktop.webp" width={1280} height={860} loading="lazy" alt="Sportlified tournament page showing a knockout bracket with finished and live matches" className="w-full rounded-xl border border-border shadow-elevated" /></figure>
          <figure className="mx-auto w-full max-w-[16rem] md:max-w-none"><img src="/screens/bracket-mobile.webp" width={390} height={760} loading="lazy" alt="The same tournament page on a phone in dark mode" className="w-full rounded-xl border border-border shadow-elevated" /></figure>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Screenshots use a sample tournament with made-up house teams, not a real competition.</p>
      </section>

      <section id="features" className="border-y border-border bg-card/45" aria-labelledby="features-title">
        <div className="page-shell">
          <p className="eyebrow">What you can do today</p>
          <h2 id="features-title" className="section-title mt-2">Built for match day</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <Card key={title} className="p-5"><Icon className="h-5 w-5 text-primary" /><h3 className="mt-3 font-display text-xl font-bold uppercase tracking-wide">{title}</h3><p className="mt-1.5 text-sm text-muted-foreground">{text}</p></Card>
            ))}
          </div>
        </div>
      </section>

      <section className="page-shell" aria-labelledby="how-title">
        <p className="eyebrow">How it works</p>
        <h2 id="how-title" className="section-title mt-2">From sign-up to final whistle</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-4">
          {STEPS.map((step, i) => (
            <li key={step.title} className="rounded-xl border border-border bg-card p-5">
              <span className="grid h-8 w-8 place-items-center rounded-md bg-primary font-display text-lg font-bold text-primary-foreground" aria-hidden>{i + 1}</span>
              <h3 className="mt-3 font-display text-xl font-bold uppercase tracking-wide">{step.title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="page-shell">
        <SectionHeading eyebrow={liveMatches.length ? "In play" : "On the schedule"} title={liveMatches.length ? "Live match centre" : "Upcoming fixtures"} description={liveMatches.length ? "Real-time scores from the tournaments happening now." : "The next contests, ready for your predictions."} link="/matches" />
        {loading ? <LoadingCards count={3} /> : sectionMatches.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{sectionMatches.slice(0, 3).map((match) => <MatchCard key={match.id} match={match} />)}</div> : <EmptyState icon={Radio} title="The arena is quiet" description="Live and scheduled matches will appear here when organisers publish their fixtures." />}
      </section>

      <section id="events" className="border-y border-border bg-card/45">
        <div className="page-shell">
          <SectionHeading eyebrow="Choose your competition" title="Tournaments" description="Follow every stage, team and result inside each tournament." link="/events" />
          {loading ? <LoadingCards count={3} /> : events.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{events.slice(0, 3).map((event, index) => <TournamentCard key={event.id} event={event} index={index} />)}</div> : <EmptyState icon={Trophy} title="No tournaments yet" description={error ? "Tournaments could not be loaded. Please try again shortly." : "Published tournaments will appear here."} />}
        </div>
      </section>

      {(topPlayers.length > 0 || recentResults.length > 0) && (
        <section className="page-shell grid gap-5 lg:grid-cols-[0.85fr_1.15fr]">
          <Card className="p-5 sm:p-6">
            <div className="mb-5 flex items-center justify-between"><div><p className="eyebrow">Prediction rankings</p><h2 className="section-title mt-1">Top predictors</h2></div><Medal className="h-6 w-6 text-primary" /></div>
            {topPlayers.length ? <ol className="divide-y divide-border">{topPlayers.map((player, index) => <li key={player.user_id} className="flex items-center gap-4 py-3"><span className={cn("grid h-8 w-8 place-items-center rounded-md bg-secondary font-display text-lg font-bold", index === 0 && "bg-primary text-primary-foreground")}>{index + 1}</span><span className="min-w-0 flex-1 truncate text-sm font-semibold">{player.username ?? "Player"}</span><span className="font-display text-xl font-bold">{player.total_points}<small className="ml-1 text-xs text-muted-foreground">PTS</small></span></li>)}</ol> : <p className="py-8 text-center text-sm text-muted-foreground">No predictions scored in this tournament yet.</p>}
          </Card>
          <Card className="p-5 sm:p-6">
            <div className="mb-5 flex items-center justify-between"><div><p className="eyebrow">Latest scores</p><h2 className="section-title mt-1">Recent results</h2></div><Link to="/matches" className="text-xs font-bold uppercase tracking-wider text-primary">All matches</Link></div>
            <div className="divide-y divide-border">{recentResults.map((match) => <Link key={match.id} to={`/events/${match.event_id}`} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-4 text-sm transition-colors hover:text-primary"><span className={cn("truncate", (match.score_a ?? 0) > (match.score_b ?? 0) && "font-bold text-foreground")}>{match.team_a?.name ?? "TBD"}</span><span className="rounded-md bg-secondary px-3 py-1 font-display text-xl font-bold tabular-nums">{match.score_a ?? 0} : {match.score_b ?? 0}</span><span className={cn("truncate text-right", (match.score_b ?? 0) > (match.score_a ?? 0) && "font-bold text-foreground")}>{match.team_b?.name ?? "TBD"}</span></Link>)}</div>
          </Card>
        </section>
      )}

      {highlights.length > 0 && <section className="page-shell pt-0"><SectionHeading eyebrow="From the community" title="Latest highlights" link="/gallery" /><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{highlights.slice(0, 4).map((highlight) => <Link key={highlight.id} to={`/events/${highlight.event_id}`} className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-muted">{highlight.media_type === "video" ? <video src={highlight.url} muted playsInline preload="metadata" className="h-full w-full object-cover" /> : <img src={thumbUrl(highlight.thumbnail_url, highlight.url)} alt={highlight.caption ?? "Tournament highlight"} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />}<div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-background/90 px-3 py-2 text-xs text-foreground backdrop-blur-sm"><Camera className="h-3.5 w-3.5 shrink-0 text-primary" /><span className="truncate">{highlight.caption ?? "Tournament highlight"}</span></div></Link>)}</div></section>}

      <section className="border-t border-border bg-card/45" aria-labelledby="faq-title">
        <div className="page-shell grid gap-8 lg:grid-cols-[0.8fr_1.2fr]">
          <div><p className="eyebrow">Questions</p><h2 id="faq-title" className="section-title mt-2">Good to know</h2><p className="mt-3 text-sm text-muted-foreground">Sportlified is growing. Here is what it does now and how to get going.</p></div>
          <Accordion type="single" collapsible className="w-full">
            {FAQ.map((item, i) => (
              <AccordionItem key={item.q} value={`q${i}`}><AccordionTrigger className="text-left font-semibold">{item.q}</AccordionTrigger><AccordionContent className="text-muted-foreground">{item.a}</AccordionContent></AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      {!user && <section className="container py-12 sm:py-16"><div className="rounded-xl bg-primary p-7 text-primary-foreground sm:p-10"><div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-primary-foreground/80">Ready when you are</p><h2 className="mt-2 font-display text-4xl font-bold uppercase leading-none sm:text-5xl">Set up your first tournament</h2><p className="mt-3 max-w-xl text-sm text-primary-foreground/90">Create an account, set up your organisation and add your teams. Fans can follow along as soon as you publish.</p></div><div className="flex shrink-0 flex-col gap-3 sm:items-end"><Button asChild size="lg" variant="secondary"><Link to="/admin/login?mode=signup">Run a tournament <ArrowRight /></Link></Button><Link to="/admin/login" className="text-sm font-semibold underline underline-offset-4">Organiser sign in</Link></div></div></div></section>}
    </div>
  );
}

const FEATURES = [
  { icon: GitBranch, title: "Tournament formats", text: "Single and double elimination, round robin, or group stage followed by knockout rounds." },
  { icon: Workflow, title: "Automatic fixtures", text: "Generate the draw from your teams, then see winners move into the next round when results are saved." },
  { icon: Radio, title: "Live scoring", text: "Organisers and assigned scorers update matches from a phone. Fans see scores change in real time." },
  { icon: ListOrdered, title: "Standings", text: "League and group tables are calculated for you from the match results." },
  { icon: Target, title: "Match predictions", text: "Fans pick winners before kick-off, earn points for correct calls and compete on a leaderboard." },
  { icon: ShieldCheck, title: "Roles and separation", text: "Scorer, referee and staff roles can enter results without being able to change the draw. Each organisation's data is kept separate." },
  { icon: Camera, title: "Photo gallery", text: "Share photos and highlights from each tournament." },
  { icon: Smartphone, title: "Works on any phone", text: "Fast on mobile, with light and dark themes. Install it to your home screen like an app." },
];

const STEPS = [
  { title: "Create your organisation", text: "Sign up and set up the organisation that runs your competitions." },
  { title: "Add the tournament and teams", text: "Choose the sport and format, then add the teams taking part." },
  { title: "Generate and publish fixtures", text: "Build the bracket or schedule, then publish it so everyone can follow." },
  { title: "Score and share results", text: "Update scores on match day. Brackets and standings update for everyone." },
];

const FAQ = [
  { q: "Who is Sportlified for?", a: "Schools, colleges and community organisers who run sports competitions, and the students, families and fans who follow them." },
  { q: "Which sports and formats are supported?", a: "Tournaments can be set up for different sports using single or double elimination, round robin, or group stage with knockout. Scores are entered as simple goals or points; set-by-set scoring is not available yet." },
  { q: "Do fans need an account?", a: "No. Anyone can follow published tournaments, fixtures, results and standings. An account is only needed to make predictions." },
  { q: "How do I start a tournament?", a: "Choose Run a tournament, create your account and set up your organisation. Add teams, generate the fixtures and publish when you are ready." },
  { q: "Can other people help score matches?", a: "Scorer, referee and staff roles can enter results but cannot change the draw. Adding people to an organisation is not self-service yet, so for now the organiser runs match day." },
  { q: "Can teams or players register themselves?", a: "Not yet. For now the organiser adds teams to the tournament." },
];

function HeroTeam({ name, align = "left" }: { name: string; align?: "left" | "right" }) {
  return <div className={cn("min-w-0", align === "right" && "text-right")}><span className="mx-auto mb-2 grid h-10 w-10 place-items-center rounded-md bg-secondary font-display text-sm font-bold uppercase sm:mx-0">{name.slice(0, 2)}</span><p className="line-clamp-2 text-sm font-semibold leading-5">{name}</p></div>;
}

function SectionHeading({ eyebrow, title, description, link }: { eyebrow: string; title: string; description?: string; link?: string }) {
  return <div className="mb-6 flex items-end justify-between gap-4 sm:mb-8"><div><p className="eyebrow mb-2">{eyebrow}</p><h2 className="section-title">{title}</h2>{description && <p className="mt-2 text-sm text-muted-foreground">{description}</p>}</div>{link && <Button asChild variant="ghost" size="sm" className="shrink-0"><Link to={link}>View all <ArrowRight /></Link></Button>}</div>;
}
