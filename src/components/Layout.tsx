import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { LogOut, User as UserIcon, Sun, Moon, Shield, Building2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useTheme } from "@/hooks/useTheme";
import { Button } from "@/components/ui/button";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { FloatingDashboardButton } from "@/components/FloatingDashboardButton";
import { Brand } from "@/components/sport/Brand";
import { cn } from "@/lib/utils";

const publicLinks = [
  { to: "/events", label: "Tournaments" },
  { to: "/matches", label: "Matches" },
  { to: "/predictions", label: "Predictions" },
  { to: "/gallery", label: "Gallery" },
  { to: "/about", label: "About" },
];

export default function Layout() {
  const { user, isSuperAdmin, canManage, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const authRedirect = encodeURIComponent(`${location.pathname}${location.search}${location.hash}`);

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <div className="h-1 bg-primary" aria-hidden />
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-md">
        <div className="container flex h-16 items-center justify-between gap-4 sm:h-[4.5rem]">
          <Brand />
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
            {publicLinks.map(({ to, label }) => (
              <NavLink key={to} to={to} className={({ isActive }) => cn(
                "relative px-3 py-2 font-display text-sm font-semibold uppercase tracking-[0.07em] transition-colors",
                isActive ? "text-foreground after:absolute after:inset-x-3 after:-bottom-[1.15rem] after:h-0.5 after:bg-primary" : "text-muted-foreground hover:text-foreground",
              )}>{label}</NavLink>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button variant="ghost" size="icon" onClick={toggleTheme} title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} aria-label="Toggle theme" className="h-10 w-10 min-h-10">
              {theme === "dark" ? <Sun /> : <Moon />}
            </Button>
            {user && canManage && (
              <Button asChild size="sm" variant="outline" className="hidden md:inline-flex">
                <Link to={isSuperAdmin ? "/super-admin" : "/organizer"}>
                  {isSuperAdmin ? <Shield /> : <Building2 />} Dashboard
                </Link>
              </Button>
            )}
            {user ? (
              <>
                <Button asChild variant="ghost" size="icon" className="hidden h-10 min-h-10 sm:inline-flex" title="Profile"><Link to="/profile"><UserIcon /></Link></Button>
                <Button variant="ghost" size="sm" onClick={handleSignOut} className="hidden sm:inline-flex"><LogOut /> Sign out</Button>
              </>
            ) : (
              <>
                <Button asChild size="sm" variant="ghost" className="hidden md:inline-flex"><Link to="/admin/login">For organisers</Link></Button>
                <Button asChild size="sm" variant="ghost" className="hidden sm:inline-flex"><Link to={`/login?redirect=${authRedirect}`}>Sign in</Link></Button>
                <Button asChild size="sm"><Link to={`/login?mode=signup&redirect=${authRedirect}`}>Sign up</Link></Button>
              </>
            )}
          </div>
        </div>
      </header>
      <main className="flex-1 pb-20 md:pb-0"><Outlet /></main>
      <footer className="border-t border-border bg-card">
        <div className="container grid gap-8 py-10 sm:grid-cols-[1.5fr_1fr_1fr] sm:py-12">
          <div>
            <Brand />
            <p className="mt-4 max-w-sm text-sm leading-6 text-muted-foreground">Tournament management for organisers, teams, athletes and fans: teams, fixtures, brackets, live scores and standings in one place.</p>
          </div>
          <div>
            <p className="eyebrow mb-3">Explore</p>
            <div className="grid gap-2 text-sm text-muted-foreground">
              <Link className="hover:text-foreground" to="/events">Tournaments</Link><Link className="hover:text-foreground" to="/matches">Match centre</Link><Link className="hover:text-foreground" to="/predictions">Predictions</Link>
            </div>
          </div>
          <div>
            <p className="eyebrow mb-3">Sportlified</p>
            <div className="grid gap-2 text-sm text-muted-foreground">
              <Link className="hover:text-foreground" to="/about">About the platform</Link><Link className="hover:text-foreground" to="/gallery">Community gallery</Link><Link className="hover:text-foreground" to="/admin/login?mode=signup">Run a tournament</Link><Link className="hover:text-foreground" to="/admin/login">Organiser sign in</Link>
            </div>
          </div>
        </div>
        <div className="border-t border-border"><div className="container flex flex-col gap-1 py-4 text-[11px] uppercase tracking-[0.12em] text-muted-foreground sm:flex-row sm:items-center sm:justify-between"><span>© {new Date().getFullYear()} Sportlified</span><span>Run your tournament. Follow every match.</span></div></div>
      </footer>
      <MobileBottomNav />
      <FloatingDashboardButton />
    </div>
  );
}
