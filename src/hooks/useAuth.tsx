import { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type OrgRole =
  | "owner" | "admin" | "manager" | "organizer"
  | "staff" | "scorer" | "referee" | "media" | "volunteer" | "viewer";

export interface OrgMembership {
  id: string;
  name: string;
  role: OrgRole;
}

/** Roles that run an organisation (create/edit/publish tournaments). */
export const MANAGER_ROLES: OrgRole[] = ["owner", "admin", "manager", "organizer"];
/** Roles that reach the organiser dashboard with limited, scoped tools. */
export const STAFF_ROLES: OrgRole[] = ["staff", "scorer", "referee", "media", "volunteer"];

const ORG_KEY = "sportified.activeOrg";

interface AuthCtx {
  user: User | null;
  session: Session | null;
  /** True if the user holds the global super-admin (admin) role. */
  isAdmin: boolean;
  /** Alias for isAdmin — the platform super administrator. */
  isSuperAdmin: boolean;
  /** The organization this user can manage (owned, or organizer/staff member). */
  managedOrgId: string | null;
  /** The user's role within the selected organization, if a member. */
  orgRole: OrgRole | null;
  /** Every organization the user belongs to (owned or member). */
  organizations: OrgMembership[];
  /** Switch the active organization (UI scope only — access is enforced by the database). */
  selectOrg: (orgId: string) => void;
  /** True if the user can reach the control center (super admin or org manager). */
  canManage: boolean;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshRole: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>({
  user: null,
  session: null,
  isAdmin: false,
  isSuperAdmin: false,
  managedOrgId: null,
  orgRole: null,
  organizations: [],
  selectOrg: () => {},
  canManage: false,
  loading: true,
  signOut: async () => {},
  refreshRole: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [managedOrgId, setManagedOrgId] = useState<string | null>(null);
  const [orgRole, setOrgRole] = useState<AuthCtx["orgRole"]>(null);
  const [organizations, setOrganizations] = useState<OrgMembership[]>([]);
  const [loading, setLoading] = useState(true);
  const userIdRef = useRef<string | null>(null);

  const fetchRole = useCallback(async (uid: string | null) => {
    if (!uid) {
      setIsAdmin(false);
      setManagedOrgId(null);
      setOrgRole(null);
      setOrganizations([]);
      return;
    }

    // Super-admin role
    const { data: roleRow } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", uid)
      .eq("role", "admin")
      .maybeSingle();
    setIsAdmin(!!roleRow);

    const [{ data: owned }, { data: memberships }] = await Promise.all([
      supabase.from("organizations").select("id,name").eq("owner_id", uid).order("created_at"),
      supabase
        .from("organization_members")
        .select("organization_id, role, organizations:organization_id(name)")
        .eq("user_id", uid)
        .order("created_at"),
    ]);
    const list: OrgMembership[] = (owned ?? []).map((o) => ({ id: o.id, name: o.name, role: "owner" as OrgRole }));
    for (const m of memberships ?? []) {
      if (list.some((o) => o.id === m.organization_id)) continue;
      const name = (m as unknown as { organizations?: { name?: string } }).organizations?.name ?? "Organisation";
      list.push({ id: m.organization_id, name, role: m.role as OrgRole });
    }
    setOrganizations(list);
    const stored = typeof window !== "undefined" ? window.localStorage.getItem(ORG_KEY) : null;
    const active = list.find((o) => o.id === stored) ?? list[0] ?? null;
    setManagedOrgId(active?.id ?? null);
    setOrgRole(active?.role ?? null);
  }, []);

  const refreshRole = useCallback(async () => {
    await fetchRole(userIdRef.current);
  }, [fetchRole]);

  const applySession = useCallback(
    async (sess: Session | null) => {
      setSession(sess);
      setUser(sess?.user ?? null);
      userIdRef.current = sess?.user?.id ?? null;

      if (!sess?.user) {
        setIsAdmin(false);
        setManagedOrgId(null);
        setOrgRole(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      await fetchRole(sess.user.id);
      setLoading(false);
    },
    [fetchRole],
  );

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_e, sess) => {
      setTimeout(() => {
        void applySession(sess);
      }, 0);
    });

    supabase.auth.getSession().then(({ data: { session: s } }) => {
      void applySession(s);
    });

    return () => sub.subscription.unsubscribe();
  }, [applySession]);

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  const selectOrg = useCallback(
    (orgId: string) => {
      const next = organizations.find((o) => o.id === orgId);
      if (!next) return;
      window.localStorage.setItem(ORG_KEY, orgId);
      setManagedOrgId(next.id);
      setOrgRole(next.role);
    },
    [organizations],
  );

  // Staff reach the dashboard too; the database limits what each role can change.
  const isManager = !!orgRole && (MANAGER_ROLES.includes(orgRole) || STAFF_ROLES.includes(orgRole));
  const canManage = isAdmin || isManager;

  return (
    <Ctx.Provider
      value={{
        user,
        session,
        isAdmin,
        isSuperAdmin: isAdmin,
        managedOrgId,
        orgRole,
        organizations,
        selectOrg,
        canManage,
        loading,
        signOut,
        refreshRole,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);
