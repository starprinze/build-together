import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";

// Signed-in accounts without an organisation may open the organiser home only,
// where they are offered "create your organisation". Everything deeper needs a role.
export default function AdminGuard({ children }: { children: React.ReactNode }) {
  const { user, canManage, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="container py-20 text-center text-muted-foreground" role="status">Loading…</div>
    );
  }
  if (!user) {
    const back = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/admin/login?redirect=${back}`} replace />;
  }
  if (!canManage) {
    if (location.pathname.replace(/\/$/, "") === "/organizer") return <>{children}</>;
    return <Navigate to="/organizer" replace />;
  }
  return <>{children}</>;
}
