// Where a signed-in user should land. Pure so it can be unit-tested.
export type Membership = { role: string };

const MANAGE_ROLES = ["owner", "admin", "manager", "organizer"];
const MATCH_DESK_ROLES = ["staff", "scorer", "referee"];

export function destinationForAccess(opts: {
  isSuperAdmin: boolean;
  ownsOrganisation: boolean;
  memberships: Membership[];
  /** true on the organiser sign-in page: accounts with no organisation go to onboarding. */
  organiserEntry?: boolean;
}): string {
  if (opts.isSuperAdmin) return "/super-admin";
  const roles = opts.memberships.map((m) => m.role);
  if (opts.ownsOrganisation || roles.some((r) => MANAGE_ROLES.includes(r))) return "/organizer";
  // Scorers, referees and staff go straight to the match desk they work in.
  if (roles.some((r) => MATCH_DESK_ROLES.includes(r))) return "/organizer/live";
  // Media / volunteers / viewers have no organiser tools.
  if (opts.organiserEntry && roles.length === 0) return "/organizer"; // shows "create your organisation"
  return "/";
}

/** Only same-site paths may be used as a post-login redirect (blocks open redirects). */
export function safeRedirect(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\t\r\n]/.test(value)) return null;
  return value;
}
