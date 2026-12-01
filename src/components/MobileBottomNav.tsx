import { Home, Trophy, Radio, Target, LogIn, User as UserIcon } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";

export function MobileBottomNav() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  if (pathname.startsWith("/admin") || pathname.startsWith("/super-admin") || pathname.startsWith("/organizer")) return null;

  return (
    <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
      <div className="grid grid-cols-5">
        <NavItem to="/" end icon={Home} label="Home" />
        <NavItem to="/events" icon={Trophy} label="Events" />
        <NavItem to="/live" icon={Radio} label="Live" />
        <NavItem to="/predictions" icon={Target} label="Predict" />
        {user ? <NavItem to="/profile" icon={UserIcon} label="Profile" /> : <NavItem to="/login" icon={LogIn} label="Sign in" />}
      </div>
    </nav>
  );
}

function NavItem({ to, end, icon: Icon, label }: { to: string; end?: boolean; icon: typeof Home; label: string }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => cn(
      "relative flex min-h-[4.25rem] flex-col items-center justify-center gap-1 font-display text-[11px] font-semibold uppercase tracking-[0.06em]",
      isActive ? "text-primary before:absolute before:inset-x-5 before:top-0 before:h-0.5 before:bg-primary" : "text-muted-foreground",
    )}><Icon className="h-5 w-5" aria-hidden="true" /><span>{label}</span></NavLink>
  );
}
