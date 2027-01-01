import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { Trophy } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { destinationForAccess, safeRedirect } from "@/lib/postLogin";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { refreshRole } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const explicitRedirect = safeRedirect(searchParams.get("redirect"));
  const redirectTo = explicitRedirect || "/profile";
  const adminMode = searchParams.get("admin") === "1" || location.pathname === "/admin/login";

  // Sends the user to the dashboard that matches their role after sign-in.
  const resolvePostLoginDestination = async (): Promise<string> => {
    if (explicitRedirect) return explicitRedirect;
    const { data: { user: u } } = await supabase.auth.getUser();
    if (!u) return "/";
    const [{ data: adminRow }, { data: owned }, { data: memberships }] = await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", u.id).eq("role", "admin").maybeSingle(),
      supabase.from("organizations").select("id").eq("owner_id", u.id).limit(1).maybeSingle(),
      supabase.from("organization_members").select("role").eq("user_id", u.id),
    ]);
    return destinationForAccess({
      isSuperAdmin: !!adminRow,
      ownsOrganisation: !!owned,
      memberships: (memberships ?? []) as { role: string }[],
      organiserEntry: adminMode,
    });
  };

  useEffect(() => {
    setMode(searchParams.get("mode") === "signup" ? "signup" : "signin");
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success("Signed in");
        await refreshRole();
        const dest = await resolvePostLoginDestination();
        navigate(dest, { replace: true });
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        toast.success("Account created. Check your email to confirm it, then sign in.");
        setMode("signin");
      }
    } catch (err) {
      toast.error((err as Error).message ?? "Auth error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="sport-grid min-h-[calc(100vh-4rem)]"><div className="container py-12 sm:py-16 max-w-md">
      <Link to="/" className="flex items-center justify-center gap-2 mb-8 font-display font-semibold text-xl">
        <span className="grid place-items-center h-10 w-10 rounded-lg bg-gradient-court text-primary-foreground shadow-court">
          <Trophy className="h-5 w-5" />
        </span>
        Sportlified
      </Link>

      <p className="eyebrow mb-3 text-center">{adminMode ? "Organiser access" : "Fan account"}</p>
      <Card className="p-6 sm:p-8">
        <h1 className="font-display text-4xl font-semibold uppercase leading-[0.95] tracking-tight sm:text-5xl mb-1">
          {mode === "signin"
            ? adminMode
              ? "Organizer sign in"
              : "Sign in to Sportlified"
            : adminMode
              ? "Create organizer account"
              : "Create your Sportlified account"}
        </h1>
        <p className="text-sm text-muted-foreground mb-6">
          {mode === "signin"
            ? adminMode
              ? "Sign in to manage tournaments, teams and fixtures, or to score matches you have been assigned."
              : "Sign in to make predictions, track your history, and climb the leaderboard."
            : adminMode
              ? "After confirming your email, sign in here to set up your organisation, or ask an organiser to invite you."
              : "Create an account to start predicting and compete for points."}
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              {mode === "signin" && (
                <Link
                  to="/forgot-password"
                  className="text-xs text-primary hover:underline"
                >
                  Forgot password?
                </Link>
              )}
            </div>
            <Input
              id="password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <Button type="submit" className="w-full shadow-court" disabled={loading}>
            {loading ? "…" : mode === "signin" ? "Sign in" : "Create account"}
          </Button>
        </form>
        <button
          onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
          className="mt-4 text-sm text-primary hover:underline w-full text-center"
        >
          {mode === "signin" ? "Need an account? Sign up" : "Have an account? Sign in"}
        </button>
      </Card>
    </div>
    </div>
  );
}
