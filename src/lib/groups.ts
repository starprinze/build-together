import { supabase } from "@/integrations/supabase/client";
import type { MatchRow } from "@/components/BracketView";
import { computeStandings, type StandingRow } from "@/lib/standings";
import { DEFAULT_SPORT_PROFILE, getSportProfile, type SportProfile } from "@/lib/sports";

// ============================================================================
// Phase 3 — Group Stage engine
// Sport-agnostic, org-isolated (RLS via can_manage_event). Groups hold teams,
// generate a round-robin schedule, produce standings, and drive qualification.
// ============================================================================

export interface GroupRow {
  id: string;
  event_id: string;
  name: string;
  sort_order: number;
  qualify_count: number;
}

export interface GroupWithTeams extends GroupRow {
  teamIds: string[];
}

/** Fetch all groups for an event, ordered for display. */
export async function listGroups(eventId: string): Promise<GroupRow[]> {
  const { data, error } = await supabase
    .from("groups")
    .select("id,event_id,name,sort_order,qualify_count")
    .eq("event_id", eventId)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw error;
  return (data as GroupRow[]) ?? [];
}

/** Create a new group. Appends to the end by default. */
export async function createGroup(
  eventId: string,
  name: string,
  qualifyCount = 2,
): Promise<GroupRow> {
  const { data: last } = await supabase
    .from("groups")
    .select("sort_order")
    .eq("event_id", eventId)
    .order("sort_order", { ascending: false })
    .limit(1);
  const sort_order = (last?.[0]?.sort_order ?? -1) + 1;
  const { data, error } = await supabase
    .from("groups")
    .insert({ event_id: eventId, name: name.trim(), qualify_count: qualifyCount, sort_order })
    .select("id,event_id,name,sort_order,qualify_count")
    .single();
  if (error) throw error;
  return data as GroupRow;
}

export async function updateGroup(
  groupId: string,
  patch: Partial<Pick<GroupRow, "name" | "sort_order" | "qualify_count">>,
) {
  const { error } = await supabase.from("groups").update(patch).eq("id", groupId);
  if (error) throw error;
}

/** Delete a group. Matches keep existing (group_id set to null via FK). */
export async function deleteGroup(groupId: string) {
  const { error } = await supabase.from("groups").delete().eq("id", groupId);
  if (error) throw error;
}

/** Assign / unassign a match to a group. */
export async function assignMatchToGroup(matchId: string, groupId: string | null) {
  const { error } = await supabase.from("matches").update({ group_id: groupId }).eq("id", matchId);
  if (error) throw error;
}

// ---------- Round-robin generation within a group ----------
function roundRobinPairs(teamIds: string[]): Array<[string, string]> {
  const teams = [...teamIds];
  if (teams.length % 2 === 1) teams.push("__BYE__");
  const n = teams.length;
  const rounds = n - 1;
  const half = n / 2;
  const pairs: Array<[string, string]> = [];
  let local = [...teams];
  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < half; i++) {
      const a = local[i];
      const b = local[n - 1 - i];
      if (a === "__BYE__" || b === "__BYE__") continue;
      pairs.push([a, b]);
    }
    local = [local[0], local[n - 1], ...local.slice(1, n - 1)];
  }
  return pairs;
}

/**
 * Generate a round-robin schedule for every group of an event.
 * Existing group matches are cleared first (locked ones are preserved).
 * `assignments` maps groupId -> team ids in that group.
 */
export async function generateGroupStage(
  eventId: string,
  assignments: Record<string, string[]>,
  opts: { replaceManual?: boolean } = {},
) {
  // Only generated, unlocked group fixtures are replaced; manual ones need confirmation.
  const { data: existing, error: readErr } = await supabase
    .from("matches")
    .select("id,bracket,locked,generated")
    .eq("event_id", eventId)
    .eq("bracket", "group");
  if (readErr) throw readErr;
  const { planRegeneration, ManualFixturesError } = await import("@/lib/bracket");
  const plan = planRegeneration((existing ?? []) as never, ["group"], !!opts.replaceManual);
  if (plan.manualConflicts.length) throw new ManualFixturesError(plan.manualConflicts.length);
  if (plan.deleteIds.length) {
    const { error: delErr } = await supabase.from("matches").delete().in("id", plan.deleteIds);
    if (delErr) throw delErr;
  }

  const rows: Array<{
    event_id: string;
    group_id: string;
    round: number;
    match_number: number;
    team_a_id: string;
    team_b_id: string;
    status: "pending";
    bracket: string;
    generated: boolean;
  }> = [];
  for (const [groupId, teamIds] of Object.entries(assignments)) {
    if (teamIds.length < 2) continue;
    const pairs = roundRobinPairs(teamIds);
    pairs.forEach(([a, b], idx) => {
      rows.push({
        event_id: eventId,
        group_id: groupId,
        round: 1,
        match_number: idx + 1,
        team_a_id: a,
        team_b_id: b,
        status: "pending",
        bracket: "group",
        generated: true,
      });
    });
  }
  if (rows.length === 0) return;
  const { error } = await supabase.from("matches").insert(rows);
  if (error) throw error;
}

/** Standings for a single group, driven by the sport profile. */
export function groupStandings(
  groupMatches: MatchRow[],
  profile: SportProfile = DEFAULT_SPORT_PROFILE,
): StandingRow[] {
  return computeStandings(groupMatches, profile);
}

/**
 * Determine which teams qualify from each group.
 * Returns team ids ranked by group then position, for seeding a knockout draw.
 */
export function qualifiedTeams(
  groups: GroupRow[],
  standingsByGroup: Record<string, StandingRow[]>,
): string[] {
  const out: string[] = [];
  for (const g of groups) {
    const rows = standingsByGroup[g.id] ?? [];
    out.push(...rows.slice(0, Math.max(0, g.qualify_count)).map((r) => r.teamId));
  }
  return out;
}

type SeededMatch = {
  event_id: string;
  round: number;
  match_number: number;
  team_a_id: string | null;
  team_b_id: string | null;
  winner_id: string | null;
  status: "pending" | "bye";
  bracket: "knockout";
  label: string | null;
};

export function seedQualifiedTeams(groups: GroupRow[], standingsByGroup: Record<string, StandingRow[]>) {
  const ranked = groups
    .slice()
    .sort((x, y) => x.sort_order - y.sort_order)
    .map((g) => (standingsByGroup[g.id] ?? []).slice(0, Math.max(0, g.qualify_count)).map((r) => r.teamId));
  const n = ranked.length;
  if (n === 0) return [];
  // Cross-seed: each group winner meets the runner-up of the next group
  // (A1 v B2, B1 v A2 …). Even-indexed groups fill the top half and odd ones
  // the bottom half, so two group winners can only meet in the final.
  const top: string[] = [];
  const bottom: string[] = [];
  const used = new Set<string>();
  ranked.forEach((rows, i) => {
    const winner = rows[0];
    const runner = n > 1 ? ranked[(i + 1) % n][1] : rows[1];
    if (!winner) return;
    const half = i % 2 === 0 ? top : bottom;
    half.push(winner);
    used.add(winner);
    if (runner && !used.has(runner)) {
      half.push(runner);
      used.add(runner);
    }
  });
  const rest = ranked.flatMap((rows) => rows.slice(2)).filter((t) => !used.has(t));
  return [...top, ...bottom, ...rest];
}

function knockoutLabel(round: number, rounds: number, matchNumber: number): string | null {
  const fromEnd = rounds - round;
  if (fromEnd === 0) return "Final";
  if (fromEnd === 1) return `SF ${matchNumber}`;
  if (fromEnd === 2) return `QF ${matchNumber}`;
  return null;
}

export function knockoutRows(eventId: string, teamIds: string[]): SeededMatch[] {
  const size = 2 ** Math.ceil(Math.log2(Math.max(2, teamIds.length)));
  const rows: SeededMatch[] = [];
  const rounds = Math.log2(size);
  // Keep the seeded pairs, then split pairs from the bottom into byes until
  // the first round is full — never a bye-vs-bye fixture.
  const pairs: Array<[string | null, string | null]> = [];
  for (let i = 0; i < teamIds.length; i += 2) pairs.push([teamIds[i], teamIds[i + 1] ?? null]);
  for (let i = pairs.length - 1; pairs.length < size / 2 && i >= 0; i -= 1) {
    const [x, y] = pairs[i];
    if (x && y) pairs.splice(i, 1, [x, null], [y, null]);
  }

  for (let i = 0; i < size / 2; i += 1) {
    const [a, b] = pairs[i] ?? [null, null];
    const winner = a && !b ? a : b && !a ? b : null;
    rows.push({
      event_id: eventId,
      round: 1,
      match_number: i + 1,
      team_a_id: a,
      team_b_id: b,
      winner_id: winner,
      status: winner ? "bye" : "pending",
      bracket: "knockout",
      label: knockoutLabel(1, rounds, i + 1),
    });
  }
  for (let round = 2; round <= rounds; round += 1) {
    const count = size / 2 ** round;
    for (let matchNumber = 1; matchNumber <= count; matchNumber += 1) {
      rows.push({
        event_id: eventId,
        round,
        match_number: matchNumber,
        team_a_id: null,
        team_b_id: null,
        winner_id: null,
        status: "pending",
        bracket: "knockout",
        label: knockoutLabel(round, rounds, matchNumber),
      });
    }
  }
  return rows;
}

/** Generate group fixtures first, then seed a connected knockout once all
 * group matches are complete. Existing manual or locked fixtures are kept. */
export async function generateGroupPhase(eventId: string, teamIds: string[], opts: { replaceManual?: boolean } = {}) {
  const groups = await listGroups(eventId);
  if (groups.length === 0) {
    const split = Math.ceil(teamIds.length / 2);
    const created = await Promise.all([
      createGroup(eventId, "Group A", 2),
      createGroup(eventId, "Group B", 2),
    ]);
    return generateGroupStage(eventId, {
      [created[0].id]: teamIds.slice(0, split),
      [created[1].id]: teamIds.slice(split),
    }, opts);
  }

  const { data: groupMatches, error } = await supabase
    .from("matches")
    .select("id,round,match_number,team_a_id,team_b_id,score_a,score_b,winner_id,status,bracket,group_id,team_a:team_a_id(id,name,department),team_b:team_b_id(id,name,department),winner:winner_id(id,name)")
    .eq("event_id", eventId)
    .eq("bracket", "group");
  if (error) throw error;

  const current = (groupMatches ?? []) as unknown as MatchRow[];
  const allComplete = current.length > 0 && current.every((match) => match.status === "completed" || match.status === "bye");
  if (!allComplete) {
    const assignments: Record<string, string[]> = Object.fromEntries(groups.map((group) => [group.id, []]));
    const assigned = new Set<string>();
    current.forEach((match) => {
      const groupId = match.group_id;
      if (!groupId || !assignments[groupId]) return;
      [match.team_a_id, match.team_b_id].forEach((teamId) => {
        if (teamId && !assigned.has(teamId)) {
          assignments[groupId].push(teamId);
          assigned.add(teamId);
        }
      });
    });
    teamIds.filter((teamId) => !assigned.has(teamId)).forEach((teamId, index) => {
      const group = groups[index % groups.length];
      assignments[group.id].push(teamId);
    });
    return generateGroupStage(eventId, assignments, opts);
  }

  const { data: ev } = await supabase.from("events").select("sport").eq("id", eventId).maybeSingle();
  const profile = getSportProfile(ev?.sport);
  const standingsByGroup: Record<string, StandingRow[]> = {};
  groups.forEach((group) => {
    standingsByGroup[group.id] = groupStandings(
      current.filter((match) => match.group_id === group.id),
      profile,
    );
  });
  const qualified = seedQualifiedTeams(groups, standingsByGroup);
  if (qualified.length < 2) throw new Error("At least two qualified teams are required for the knockout stage");

  const { data: existingKnockout, error: koErr } = await supabase
    .from("matches")
    .select("id")
    .eq("event_id", eventId)
    .eq("bracket", "knockout");
  if (koErr) throw koErr;
  // Idempotent: any existing knockout fixture (manual or generated) is kept.
  if (existingKnockout && existingKnockout.length > 0) return;

  const rows = knockoutRows(eventId, qualified);
  const { error: insertError } = await supabase.from("matches").insert(rows.map((r) => ({ ...r, generated: true })));
  if (insertError) throw insertError;
  const { advanceWinner } = await import("@/lib/bracket");
  for (const r of rows) {
    if (r.round === 1 && r.winner_id) {
      await advanceWinner(eventId, 1, r.match_number, r.winner_id, "knockout");
    }
  }
}
