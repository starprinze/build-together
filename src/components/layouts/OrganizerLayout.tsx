import {
  LayoutDashboard, Trophy, Users, Swords, Radio, Target, Medal,
  Image as ImageIcon, Bell, Building2,
} from "lucide-react";
import DashboardShell, { type DashboardNavItem } from "./DashboardShell";
import { useAuth } from "@/hooks/useAuth";
import { MANAGER_ROLES } from "@/hooks/useAuth";

const navItems: DashboardNavItem[] = [
  { to: "/organizer", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/organizer/events", label: "My Events", icon: Trophy },
  { to: "/organizer/teams", label: "Teams", icon: Users },
  { to: "/organizer/matches", label: "Matches", icon: Swords },
  { to: "/organizer/live", label: "Live Control", icon: Radio },
  { to: "/organizer/predictions", label: "Predictions", icon: Target },
  { to: "/organizer/leaderboard", label: "Leaderboard", icon: Medal },
  { to: "/organizer/gallery", label: "Gallery", icon: ImageIcon },
  { to: "/organizer/notifications", label: "Notifications", icon: Bell },
  { to: "/organizer/settings", label: "Organization Settings", icon: Building2 },
];

export default function OrganizerLayout() {
  const { orgRole, isSuperAdmin } = useAuth();
  const roleLabel = isSuperAdmin
    ? "Super Admin"
    : orgRole && !MANAGER_ROLES.includes(orgRole)
      ? orgRole.charAt(0).toUpperCase() + orgRole.slice(1)
      : "Organizer";
  return (
    <DashboardShell
      brand="Sportlified"
      tagline="Tournament manager"
      brandIcon={Trophy}
      roleLabel={roleLabel}
      navItems={navItems}
    />
  );
}
