import { OrgSwitcher } from "@/components/OrgSwitcher";
import { useState, type ComponentType } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Menu, LogOut, Sun, Moon, ExternalLink, type LucideProps } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useTheme } from "@/hooks/useTheme";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Brand } from "@/components/sport/Brand";
import { cn } from "@/lib/utils";

export interface DashboardNavItem {
  to: string;
  label: string;
  icon: ComponentType<LucideProps>;
  end?: boolean;
}

interface DashboardShellProps {
  brand: string;
  tagline: string;
  brandIcon: ComponentType<LucideProps>;
  roleLabel: string;
  navItems: DashboardNavItem[];
}

export default function DashboardShell({ tagline, brandIcon: BrandIcon, roleLabel, navItems }: DashboardShellProps) {
  const { user, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const current = [...navItems].sort((a, b) => b.to.length - a.to.length).find((item) => item.end ? pathname === item.to : pathname.startsWith(item.to));

  const handleSignOut = async () => { await signOut(); navigate("/"); };

  const SidebarBody = ({ onNavigate }: { onNavigate?: () => void }) => (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-[4.75rem] shrink-0 items-center gap-3 border-b border-sidebar-border px-5">
        <Brand />
        <BrandIcon className="ml-auto h-4 w-4 text-sidebar-primary" aria-hidden />
      </div>
      <div className="border-b border-sidebar-border px-5 py-5">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-sidebar-primary">{tagline}</p>
        <p className="mt-1 truncate text-xs text-sidebar-foreground/60">{user?.email}</p>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label={`${roleLabel} navigation`}>
        {navItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} onClick={onNavigate} className={({ isActive }) => cn(
            "flex min-h-11 items-center gap-3 rounded-md border-l-2 px-3 py-2.5 font-display text-sm font-semibold uppercase tracking-[0.055em] transition-colors",
            isActive ? "border-sidebar-primary bg-sidebar-accent text-sidebar-primary" : "border-transparent text-sidebar-foreground/65 hover:bg-sidebar-accent hover:text-sidebar-foreground",
          )}><Icon className="h-4 w-4 shrink-0" /><span className="truncate">{label}</span></NavLink>
        ))}
      </nav>
      <div className="space-y-1 border-t border-sidebar-border p-3">
        <Button asChild variant="ghost" size="sm" className="w-full justify-start text-sidebar-foreground/65 hover:bg-sidebar-accent hover:text-sidebar-foreground"><Link to="/" onClick={onNavigate}><ExternalLink /> View public site</Link></Button>
        <Button variant="ghost" size="sm" className="w-full justify-start text-sidebar-foreground/65 hover:bg-sidebar-accent hover:text-sidebar-foreground" onClick={() => { onNavigate?.(); void handleSignOut(); }}><LogOut /> Sign out</Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-sidebar-border lg:flex"><SidebarBody /></aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild><Button variant="outline" size="icon" className="lg:hidden" aria-label="Open dashboard menu"><Menu /></Button></SheetTrigger>
              <SheetContent side="left" className="w-72 border-sidebar-border bg-sidebar p-0 text-sidebar-foreground"><SidebarBody onNavigate={() => setMobileOpen(false)} /></SheetContent>
            </Sheet>
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-semibold uppercase tracking-wide">{current?.label ?? tagline}</p>
              <p className="hidden text-[10px] uppercase tracking-[0.14em] text-muted-foreground sm:block">Sportlified / {tagline}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <OrgSwitcher />
            <Badge variant="secondary" className="hidden sm:inline-flex">{roleLabel}</Badge>
            <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme" title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}>{theme === "dark" ? <Sun /> : <Moon />}</Button>
          </div>
        </header>
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8"><div className="mx-auto w-full max-w-[1500px]"><Outlet /></div></main>
      </div>
    </div>
  );
}
