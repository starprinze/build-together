import { supabase } from "@/integrations/supabase/client";
import type { MatchRow } from "@/components/BracketView";
import { computeStandings, type StandingRow } from "@/lib/standings";
import { DEFAULT_SPORT_PROFILE, type SportProfile } from "@/lib/sports";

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
) {
  // Clear existing unlocked group-stage matches for this event.
  await supabase
    .from("matches")
    .delete()
    .eq("event_id", eventId)
    .eq("bracket", "group")
    .eq("locked", false);

  const rows: Array<{
    event_id: string;
    group_id: string;
    round: number;
    match_number: number;
    team_a_id: string;
    team_b_id: string;
    status: "pending";
    bracket: string;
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

function seedQualifiedTeams(groups: GroupRow[], standingsByGroup: Record<string, StandingRow[]>) {
  const rankedGroups = groups
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((group) => (standingsByGroup[group.id] ?? []).slice(0, group.qualify_count));
  const seeded: string[] = [];
  const maxPosition = Math.max(0, ...rankedGroups.map((rows) => rows.length));

  // Cross-pair group positions (A1-B2, B1-A2, …), which prevents the top
  // seeds from the same group meeting before the final whenever possible.
  for (let position = 0; position < maxPosition; position += 1) {
    for (let groupIndex = 0; groupIndex < rankedGroups.length; groupIndex += 1) {
      const source = rankedGroups[groupIndex]?.[position];
      if (!source) continue;
      const opponentGroup = rankedGroups.length > 1
        ? (groupIndex + 1) % rankedGroups.length
        : groupIndex;
      const opponent = rankedGroups[opponentGroup]?.[position + (position % 2 === 0 ? 1 : -1)];
      if (opponent) {
        seeded.push(source.teamId, opponent.teamId);
        rankedGroups[groupIndex].splice(position, 1);
        rankedGroups[opponentGroup].splice(position + (position % 2 === 0 ? 1 : -1), 1);
      } else {
        seeded.push(source.teamId);
        rankedGroups[groupIndex].splice(position, 1);
      }
    }
  }
  return Array.from(new Set(seeded));
}

function knockoutRows(eventId: string, teamIds: string[]): SeededMatch[] {
  const size = 2 ** Math.ceil(Math.log2(Math.max(2, teamIds.length)));
  const slots = [...teamIds, ...Array(size - teamIds.length).fill(null)];
  const rows: SeededMatch[] = [];
  const rounds = Math.log2(size);

  for (let i = 0; i < size / 2; i += 1) {
    const a = slots[i * 2] ?? null;
    const b = slots[i * 2 + 1] ?? null;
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
      label: `QF ${i + 1}`,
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
        label: round === rounds ? "Final" : round === rounds - 1 ? `SF ${matchNumber}` : null,
      });
    }
  }
  return rows;
}

/** Generate group fixtures first, then seed a connected knockout once all
 * group matches are complete. Existing manual or locked fixtures are kept. */
export async function generateGroupPhase(eventId: string, teamIds: string[]) {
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
    });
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
    return generateGroupStage(eventId, assignments);
  }

  const profile = DEFAULT_SPORT_PROFILE;
  const standingsByGroup: Record<string, StandingRow[]> = {};
  groups.forEach((group) => {
    standingsByGroup[group.id] = groupStandings(
      current.filter((match) => match.group_id === group.id),
      profile,
    );
  });
  const qualified = seedQualifiedTeams(groups, standingsByGroup);
  if (qualified.length < 2) throw new Error("At least two qualified teams are required for the knockout stage");

  const { data: existingKnockout } = await supabase
    .from("matches")
    .select("id")
    .eq("event_id", eventId)
    .eq("bracket", "knockout");
  if (existingKnockout && existingKnockout.length > 0) return;

  const rows = knockoutRows(eventId, qualified);
  const { error: insertError } = await supabase.from("matches").insert(rows);
  if (insertError) throw insertError;
}
