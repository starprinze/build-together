import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { getSportProfile } from "@/lib/sports";

export type FixtureFormat =
  | "single_elim"
  | "double_elim"
  | "round_robin"
  | "league"
  | "group_knockout"
  | "swiss"
  | "custom";

function nextPowerOfTwo(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

interface Row {
  event_id: string;
  round: number;
  match_number: number;
  team_a_id: string | null;
  team_b_id: string | null;
  winner_id?: string | null;
  status: "pending" | "completed" | "bye";
  bracket?: string;
}

/** Brackets each generator owns. Regeneration only touches these. */
export function bracketsForFormat(format: FixtureFormat): string[] {
  if (format === "double_elim") return ["winners", "losers", "grand_final"];
  if (format === "group_knockout") return ["group", "knockout"];
  if (format === "custom") return [];
  return ["main"];
}

export interface ExistingFixture { id: string; bracket: string | null; locked: boolean; generated: boolean }

/** Pure plan: which fixtures regeneration may delete, and which manual ones block it. */
export function planRegeneration(
  existing: ExistingFixture[],
  brackets: string[],
  replaceManual = false,
): { deleteIds: string[]; manualConflicts: string[] } {
  const scoped = existing.filter((m) => !m.locked && brackets.includes(m.bracket ?? "main"));
  const manual = scoped.filter((m) => !m.generated).map((m) => m.id);
  const generated = scoped.filter((m) => m.generated).map((m) => m.id);
  return {
    deleteIds: replaceManual ? [...generated, ...manual] : generated,
    manualConflicts: replaceManual ? [] : manual,
  };
}

export class ManualFixturesError extends Error {
  constructor(public count: number) {
    super(`${count} manual fixture(s) would be replaced. Confirm a destructive replacement to continue.`);
  }
}

async function clearGenerated(eventId: string, brackets: string[], replaceManual: boolean) {
  if (brackets.length === 0) return;
  const { data, error } = await supabase
    .from("matches")
    .select("id,bracket,locked,generated")
    .eq("event_id", eventId);
  if (error) throw error;
  const plan = planRegeneration((data ?? []) as ExistingFixture[], brackets, replaceManual);
  if (plan.manualConflicts.length > 0) throw new ManualFixturesError(plan.manualConflicts.length);
  if (plan.deleteIds.length === 0) return;
  const { error: delErr } = await supabase.from("matches").delete().in("id", plan.deleteIds);
  if (delErr) throw delErr;
}

export async function generateFixtures(
  eventId: string,
  teamIds: string[],
  format: FixtureFormat = "single_elim",
  opts: { replaceManual?: boolean } = {},
) {
  if (teamIds.length < 2) throw new Error("Need at least 2 teams");

  // Only previously generated, unlocked fixtures in this format's brackets are
  // replaced. Manual fixtures block regeneration unless explicitly confirmed.
  if (format === "group_knockout") {
    const { generateGroupPhase } = await import("@/lib/groups");
    await generateGroupPhase(eventId, teamIds, opts);
    return;
  }

  await clearGenerated(eventId, bracketsForFormat(format), !!opts.replaceManual);

  const shuffled = shuffle(teamIds);
  let rows: Row[] = [];

  if (format === "single_elim") {
    rows = buildSingleElim(eventId, shuffled);
  } else if (format === "double_elim") {
    rows = buildDoubleElim(eventId, shuffled);
  } else if (format === "round_robin" || format === "league") {
    rows = buildRoundRobin(eventId, shuffled, format === "league" ? 2 : 1);
  } else if (format === "swiss") {
    rows = buildSwissRound1(eventId, shuffled);
  } else if (format === "custom") {
    // Custom tournaments are built manually by the organizer — no auto-generation.
    rows = [];
  }

  if (rows.length > 0) {
    const { error } = await supabase.from("matches").insert(rows.map((r) => ({ ...r, generated: true })));
    if (error) throw error;
  }

  if (format === "single_elim") {
    const totalRounds = Math.log2(nextPowerOfTwo(shuffled.length));
    await propagateByes(eventId, totalRounds);
  }
}

// ---------- SINGLE ELIMINATION ----------
function buildSingleElim(eventId: string, teamIds: string[]): Row[] {
  const size = nextPowerOfTwo(teamIds.length);
  const totalRounds = Math.log2(size);
  const slots: (string | null)[] = [...teamIds, ...Array(size - teamIds.length).fill(null)];
  const rows: Row[] = [];

  for (let i = 0; i < size / 2; i++) {
    const a = slots[i * 2];
    const b = slots[i * 2 + 1];
    const isBye = a === null || b === null;
    const winner = isBye ? (a ?? b) : null;
    rows.push({
      event_id: eventId,
      round: 1,
      match_number: i + 1,
      team_a_id: a,
      team_b_id: b,
      winner_id: winner,
      status: isBye ? "bye" : "pending",
      bracket: "main",
    });
  }
  for (let r = 2; r <= totalRounds; r++) {
    const matches = size / Math.pow(2, r);
    for (let i = 0; i < matches; i++) {
      rows.push({
        event_id: eventId,
        round: r,
        match_number: i + 1,
        team_a_id: null,
        team_b_id: null,
        status: "pending",
        bracket: "main",
      });
    }
  }
  return rows;
}

// ---------- ROUND ROBIN / LEAGUE ----------
// Circle method: each round has n/2 games; n-1 rounds for single round-robin.
function buildRoundRobin(eventId: string, teamIds: string[], legs: 1 | 2): Row[] {
  const teams = [...teamIds];
  if (teams.length % 2 === 1) teams.push("__BYE__");
  const n = teams.length;
  const roundsPerLeg = n - 1;
  const half = n / 2;
  const rows: Row[] = [];

  // Fixed pivot, rotate the rest
  const arr = [...teams];
  for (let leg = 0; leg < legs; leg++) {
    let local = [...arr];
    for (let r = 0; r < roundsPerLeg; r++) {
      const round = leg * roundsPerLeg + r + 1;
      let matchNo = 1;
      for (let i = 0; i < half; i++) {
        const a = local[i];
        const b = local[n - 1 - i];
        if (a === "__BYE__" || b === "__BYE__") continue;
        // Alternate home/away on second leg
        const [ta, tb] = leg === 1 ? [b, a] : [a, b];
        rows.push({
          event_id: eventId,
          round,
          match_number: matchNo++,
          team_a_id: ta,
          team_b_id: tb,
          status: "pending",
          bracket: "main",
        });
      }
      // rotate (keep first fixed)
      local = [local[0], local[n - 1], ...local.slice(1, n - 1)];
    }
  }
  return rows;
}

// ---------- SWISS SYSTEM ----------
// Only round 1 is generated up front. Subsequent Swiss rounds are paired from
// current standings after the previous round completes (organizer-triggered).
function buildSwissRound1(eventId: string, teamIds: string[]): Row[] {
  const teams = [...teamIds];
  if (teams.length % 2 === 1) teams.push("__BYE__");
  const rows: Row[] = [];
  let matchNo = 1;
  for (let i = 0; i < teams.length; i += 2) {
    const a = teams[i];
    const b = teams[i + 1];
    const isBye = a === "__BYE__" || b === "__BYE__";
    rows.push({
      event_id: eventId,
      round: 1,
      match_number: matchNo++,
      team_a_id: a === "__BYE__" ? null : a,
      team_b_id: b === "__BYE__" ? null : b,
      winner_id: isBye ? (a === "__BYE__" ? b : a) : null,
      status: isBye ? "bye" : "pending",
      bracket: "main",
    });
  }
  return rows;
}

// ---------- DOUBLE ELIMINATION ----------
// Generates winners + losers + grand final scaffolding. Teams populate winners R1; advancement
// is handled by advanceWinner which now also drops losers into the losers bracket.
export function buildDoubleElim(eventId: string, teamIds: string[]): Row[] {
  const size = nextPowerOfTwo(teamIds.length);
  const wbRounds = Math.log2(size);
  const slots: (string | null)[] = [...teamIds, ...Array(size - teamIds.length).fill(null)];
  const rows: Row[] = [];

  // Winners bracket
  for (let i = 0; i < size / 2; i++) {
    const a = slots[i * 2];
    const b = slots[i * 2 + 1];
    const isBye = a === null || b === null;
    rows.push({
      event_id: eventId,
      round: 1,
      match_number: i + 1,
      team_a_id: a,
      team_b_id: b,
      winner_id: isBye ? (a ?? b) : null,
      status: isBye ? "bye" : "pending",
      bracket: "winners",
    });
  }
  for (let r = 2; r <= wbRounds; r++) {
    const matches = size / Math.pow(2, r);
    for (let i = 0; i < matches; i++) {
      rows.push({
        event_id: eventId,
        round: r,
        match_number: i + 1,
        team_a_id: null,
        team_b_id: null,
        status: "pending",
        bracket: "winners",
      });
    }
  }

  // Losers bracket: 2*(wbRounds-1) rounds. Simplified placeholder structure.
  const lbRounds = Math.max(1, 2 * (wbRounds - 1));
  let lbMatchesThisRound = size / 4;
  for (let r = 1; r <= lbRounds; r++) {
    const count = Math.max(1, Math.floor(lbMatchesThisRound));
    for (let i = 0; i < count; i++) {
      rows.push({
        event_id: eventId,
        round: r,
        match_number: i + 1,
        team_a_id: null,
        team_b_id: null,
        status: "pending",
        bracket: "losers",
      });
    }
    if (r % 2 === 0) lbMatchesThisRound = lbMatchesThisRound / 2;
  }

  // Grand final
  rows.push({
    event_id: eventId,
    round: 1,
    match_number: 1,
    team_a_id: null,
    team_b_id: null,
    status: "pending",
    bracket: "grand_final",
  });

  return rows;
}

async function propagateByes(eventId: string, totalRounds: number) {
  for (let r = 1; r < totalRounds; r++) {
    const { data: matches } = await supabase
      .from("matches")
      .select("*")
      .eq("event_id", eventId)
      .eq("round", r)
      .eq("bracket", "main")
      .order("match_number");
    if (!matches) continue;
    for (const m of matches) {
      if (m.winner_id) {
        await advanceWinner(eventId, r, m.match_number, m.winner_id, "main");
      }
    }
  }
}

/** Knockout brackets where winners propagate to a later fixture. */
export const KNOCKOUT_BRACKETS = ["main", "knockout", "winners", "losers", "grand_final"];

export function isKnockoutBracket(bracket: string | null | undefined, format?: string) {
  const b = bracket ?? "main";
  if (b === "group") return false;
  if (b === "winners" || b === "losers" || b === "grand_final" || b === "knockout") return true;
  // "main" is only a knockout when the event format is elimination-based.
  return !format || format === "single_elim" || format === "double_elim" || format === "group_knockout";
}

/** One change to a fixture slot. `team_id: null` clears the slot. */
export interface Placement {
  match_id: string;
  slot: "team_a_id" | "team_b_id";
  team_id: string | null;
}

interface SlotTarget {
  bracket: string;
  round: number;
  matchNumber: number;
  slot: "team_a_id" | "team_b_id";
}

async function loadTarget(eventId: string, t: SlotTarget) {
  const { data, error } = await supabase
    .from("matches")
    .select("id,locked,team_a_id,team_b_id")
    .eq("event_id", eventId)
    .eq("bracket", t.bracket)
    .eq("round", t.round)
    .eq("match_number", t.matchNumber)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** Placement that puts `teamId` into the target slot, or null when nothing needs to change. */
async function planPlace(eventId: string, t: SlotTarget, teamId: string): Promise<Placement | null> {
  const target = await loadTarget(eventId, t);
  if (!target || target.locked) return null; // never overwrite locked/manual fixtures
  const current = target[t.slot];
  if (current === teamId) return null;
  if (current) {
    throw new Error(
      `The next fixture (round ${t.round}, match ${t.matchNumber}) already has a different team. Reopen or edit it first.`,
    );
  }
  return { match_id: target.id, slot: t.slot, team_id: teamId };
}

/** Placement that removes `teamId` from the target slot, or null when it is not there. */
async function planClear(eventId: string, t: SlotTarget, teamId: string): Promise<Placement | null> {
  const target = await loadTarget(eventId, t);
  if (!target || target.locked || target[t.slot] !== teamId) return null;
  return { match_id: target.id, slot: t.slot, team_id: null };
}

/** Where the winner of a fixture goes next, or null when the bracket ends here. */
async function routeWinner(
  eventId: string,
  round: number,
  matchNumber: number,
  bracket: string,
): Promise<SlotTarget | null> {
  if (bracket === "grand_final") return null; // champion decided

  if (bracket === "losers") {
    const counts = await losersRoundSizes(eventId);
    const here = counts[round] ?? 0;
    const next = counts[round + 1];
    // Losers final winner meets the winners-bracket champion.
    if (!next) return { bracket: "grand_final", round: 1, matchNumber: 1, slot: "team_b_id" };
    if (next === here) return { bracket: "losers", round: round + 1, matchNumber, slot: "team_a_id" };
    return {
      bracket: "losers",
      round: round + 1,
      matchNumber: Math.ceil(matchNumber / 2),
      slot: matchNumber % 2 === 1 ? "team_a_id" : "team_b_id",
    };
  }

  const nextRound = round + 1;
  const nextMatchNumber = Math.ceil(matchNumber / 2);
  const slot = matchNumber % 2 === 1 ? "team_a_id" : "team_b_id";
  const { data: nextMatch, error } = await supabase
    .from("matches")
    .select("id")
    .eq("event_id", eventId)
    .eq("round", nextRound)
    .eq("match_number", nextMatchNumber)
    .eq("bracket", bracket)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!nextMatch) {
    // Winners-bracket final: champion of the winners side enters the grand final.
    return bracket === "winners" ? { bracket: "grand_final", round: 1, matchNumber: 1, slot: "team_a_id" } : null;
  }
  return { bracket, round: nextRound, matchNumber: nextMatchNumber, slot };
}

/** Where the loser of a winners-bracket fixture drops to, or null. */
async function routeLoser(eventId: string, wbRound: number, wbMatchNumber: number): Promise<SlotTarget | null> {
  const counts = await losersRoundSizes(eventId);
  if (Object.keys(counts).length === 0) return null;
  if (wbRound === 1) {
    // Two WB R1 losers meet in each LB R1 fixture.
    return {
      bracket: "losers",
      round: 1,
      matchNumber: Math.ceil(wbMatchNumber / 2),
      slot: wbMatchNumber % 2 === 1 ? "team_a_id" : "team_b_id",
    };
  }
  // WB round r (r>=2) losers enter LB round 2(r-1) opposite an LB survivor.
  const lbRound = 2 * (wbRound - 1);
  if (!counts[lbRound]) return null;
  return { bracket: "losers", round: lbRound, matchNumber: wbMatchNumber, slot: "team_b_id" };
}

/** Changes needed to advance a finished fixture's teams (winner, and loser in double elimination). */
async function planAdvancement(
  eventId: string,
  round: number,
  matchNumber: number,
  bracket: string,
  winnerId: string,
  loserId: string | null,
): Promise<Placement[]> {
  const out: Placement[] = [];
  const wTarget = await routeWinner(eventId, round, matchNumber, bracket);
  if (wTarget) {
    const p = await planPlace(eventId, wTarget, winnerId);
    if (p) out.push(p);
  }
  if (bracket === "winners" && loserId) {
    const lTarget = await routeLoser(eventId, round, matchNumber);
    if (lTarget) {
      const p = await planPlace(eventId, lTarget, loserId);
      if (p) out.push(p);
    }
  }
  return out;
}

/** Changes needed to take a fixture's teams back out of the later fixtures they were advanced into. */
async function planRetraction(
  eventId: string,
  round: number,
  matchNumber: number,
  bracket: string,
  winnerId: string,
  loserId: string | null,
): Promise<Placement[]> {
  const out: Placement[] = [];
  const wTarget = await routeWinner(eventId, round, matchNumber, bracket);
  if (wTarget) {
    const p = await planClear(eventId, wTarget, winnerId);
    if (p) out.push(p);
  }
  if (bracket === "winners" && loserId) {
    const lTarget = await routeLoser(eventId, round, matchNumber);
    if (lTarget) {
      const p = await planClear(eventId, lTarget, loserId);
      if (p) out.push(p);
    }
  }
  return out;
}

/** Organiser action: place teams into fixtures in one transaction (used for knockout byes). */
async function applyPlacements(eventId: string, placements: Placement[]) {
  if (placements.length === 0) return;
  const { error } = await supabase.rpc("apply_match_placements", { _event_id: eventId, _placements: placements as unknown as Json });
  if (error) throw new Error(error.message);
}

/**
 * Advance a winner into the next fixture of its bracket.
 * Handles single elimination ("main"/"knockout") plus double-elimination
 * winners/losers/grand-final routing. Throws if the database refuses.
 */
export async function advanceWinner(
  eventId: string,
  round: number,
  matchNumber: number,
  winnerId: string,
  bracket = "main",
) {
  await applyPlacements(eventId, await planAdvancement(eventId, round, matchNumber, bracket, winnerId, null));
}

async function losersRoundSizes(eventId: string): Promise<Record<number, number>> {
  const { data } = await supabase
    .from("matches")
    .select("round")
    .eq("event_id", eventId)
    .eq("bracket", "losers");
  const counts: Record<number, number> = {};
  for (const r of data ?? []) counts[r.round] = (counts[r.round] ?? 0) + 1;
  return counts;
}

/** Drop the loser of a winners-bracket match into the losers bracket. */
export async function dropLoser(
  eventId: string,
  wbRound: number,
  wbMatchNumber: number,
  loserId: string,
) {
  const target = await routeLoser(eventId, wbRound, wbMatchNumber);
  if (!target) return;
  const p = await planPlace(eventId, target, loserId);
  if (p) await applyPlacements(eventId, [p]);
}

/**
 * Update live scores WITHOUT changing match status.
 * Admins may call this any number of times during a live match.
 */
export async function submitScore(matchId: string, scoreA: number, scoreB: number) {
  const { data: match, error } = await supabase
    .from("matches")
    .select("id,status")
    .eq("id", matchId)
    .single();
  if (error || !match) throw error ?? new Error("Match not found");

  const update: { score_a: number; score_b: number; status?: "live" } = {
    score_a: scoreA,
    score_b: scoreB,
  };
  if (match.status === "pending") update.status = "live";

  const { error: upErr } = await supabase
    .from("matches")
    .update(update)
    .eq("id", matchId);
  if (upErr) throw upErr;
}

/** Mark a match as live (no score change). */
export async function startMatch(matchId: string) {
  const { error } = await supabase
    .from("matches")
    .update({ status: "live" })
    .eq("id", matchId);
  if (error) throw error;
}

/**
 * Reopen a finished match (completed -> live). Teams it advanced into later fixtures are
 * taken back out in the same transaction. Refuses if the next fixture has already started.
 */
export async function reopenMatch(matchId: string) {
  const { data: match, error } = await supabase
    .from("matches")
    .select("id,event_id,round,match_number,bracket,status,team_a_id,team_b_id,winner_id,events:event_id(format)")
    .eq("id", matchId)
    .single();
  if (error || !match) throw new Error(error?.message ?? "Match not found");

  let clears: Placement[] = [];
  const ev = (match as unknown as { events?: { format?: string } }).events;
  if (match.status === "completed" && match.winner_id && isKnockoutBracket(match.bracket, ev?.format)) {
    const loserId = match.winner_id === match.team_a_id ? match.team_b_id : match.team_a_id;
    clears = await planRetraction(match.event_id, match.round, match.match_number, match.bracket ?? "main", match.winner_id, loserId);
  }
  const { error: rpcErr } = await supabase.rpc("reopen_match", {
    _match_id: matchId,
    _clears: clears.map(({ match_id, slot }) => ({ match_id, slot })),
  });
  if (rpcErr) throw new Error(rpcErr.message);
}

export type MatchResult = "team_a" | "team_b" | "draw";

/**
 * Pure outcome resolver — decides the result of a match from its scores.
 * Draws are only legal when the sport allows them AND the fixture is not a
 * knockout tie (a knockout must produce a winner).
 */
export function resolveOutcome(
  scoreA: number,
  scoreB: number,
  opts: { allowsDraw: boolean; knockout: boolean; winnerBy?: "higher" | "lower" },
): MatchResult {
  if (scoreA === scoreB) {
    if (opts.knockout || !opts.allowsDraw) {
      throw new Error(
        opts.knockout
          ? "Knockout matches cannot end in a draw — decide it on extra time or penalties."
          : "This sport does not allow draws — enter a decisive score.",
      );
    }
    return "draw";
  }
  const aWins = opts.winnerBy === "lower" ? scoreA < scoreB : scoreA > scoreB;
  return aWins ? "team_a" : "team_b";
}

/** Finalise a match: derives winner/result and advances the bracket. */
export async function finishMatch(
  matchId: string,
  scoreA?: number,
  scoreB?: number,
) {
  const { data: match, error } = await supabase
    .from("matches")
    .select("*, events:event_id(sport,format)")
    .eq("id", matchId)
    .single();
  if (error || !match) throw error ?? new Error("Match not found");

  const a = scoreA ?? match.score_a;
  const b = scoreB ?? match.score_b;
  if (a == null || b == null) throw new Error("Enter both scores before finishing");

  const ev = (match as unknown as { events?: { sport?: string; format?: string } }).events;
  const profile = getSportProfile(ev?.sport ?? "");
  const knockout = isKnockoutBracket(match.bracket, ev?.format);

  const result = resolveOutcome(a, b, {
    allowsDraw: profile.allowsDraw,
    knockout,
    winnerBy: profile.winnerBy,
  });

  const winnerId =
    result === "team_a" ? match.team_a_id : result === "team_b" ? match.team_b_id : null;
  if (result !== "draw" && !winnerId) throw new Error("Cannot determine winner");

  // Result and bracket advancement are written together by the database, so a failure
  // can never leave a finished match with an empty next round.
  let placements: Placement[] = [];
  if (knockout && winnerId) {
    const loserId = winnerId === match.team_a_id ? match.team_b_id : match.team_a_id;
    placements = await planAdvancement(match.event_id, match.round, match.match_number, match.bracket ?? "main", winnerId, loserId);
  }
  const { error: rpcErr } = await supabase.rpc("complete_match", {
    _match_id: matchId,
    _score_a: a,
    _score_b: b,
    _result: result,
    _winner_id: winnerId,
    _placements: placements as unknown as Json,
  });
  if (rpcErr) throw new Error(rpcErr.message);
}

/** Cancel a scheduled or live match. */
export async function cancelMatch(matchId: string) {
  const { error } = await supabase
    .from("matches")
    .update({ status: "cancelled" })
    .eq("id", matchId);
  if (error) throw error;
}

export async function resetFixtures(eventId: string, format: FixtureFormat = "single_elim", opts: { replaceManual?: boolean } = {}) {
  // Locked fixtures are always kept; manual ones only with explicit confirmation.
  await clearGenerated(eventId, bracketsForFormat(format), !!opts.replaceManual);
}

// ============================================================================
// Manual fixture editor (Phase 2)
// Organizer-facing helpers for create / edit / delete / lock / reorder.
// ============================================================================

export interface FixtureDetails {
  team_a_id?: string | null;
  team_b_id?: string | null;
  round?: number;
  match_number?: number;
  venue?: string | null;
  scheduled_at?: string | null;
  bracket?: string;
  label?: string | null;
}

/** Create a single fixture manually. */
export async function createManualMatch(
  eventId: string,
  details: FixtureDetails = {},
) {
  // Default the match number to the end of its round so it appends cleanly.
  const round = details.round ?? 1;
  const bracket = details.bracket ?? "main";
  let matchNumber = details.match_number;
  if (matchNumber == null) {
    const { data } = await supabase
      .from("matches")
      .select("match_number")
      .eq("event_id", eventId)
      .eq("round", round)
      .eq("bracket", bracket)
      .order("match_number", { ascending: false })
      .limit(1);
    matchNumber = (data?.[0]?.match_number ?? 0) + 1;
  }
  const { error } = await supabase.from("matches").insert({
    event_id: eventId,
    round,
    match_number: matchNumber,
    bracket,
    team_a_id: details.team_a_id ?? null,
    team_b_id: details.team_b_id ?? null,
    venue: details.venue ?? null,
    scheduled_at: details.scheduled_at ?? null,
    label: details.label ?? null,
    status: "pending",
  });
  if (error) throw error;
}

/** Edit fixture details (teams, venue, time, position). Blocked when locked. */
export async function updateFixture(matchId: string, details: FixtureDetails) {
  const { data: match, error } = await supabase
    .from("matches")
    .select("locked")
    .eq("id", matchId)
    .single();
  if (error || !match) throw error ?? new Error("Fixture not found");
  if (match.locked) throw new Error("Fixture is locked. Unlock it to edit.");

  const { error: upErr } = await supabase
    .from("matches")
    .update(details)
    .eq("id", matchId);
  if (upErr) throw upErr;
}

/** Swap home/away teams for a fixture. */
export async function swapHomeAway(matchId: string) {
  const { data: match, error } = await supabase
    .from("matches")
    .select("team_a_id,team_b_id,locked")
    .eq("id", matchId)
    .single();
  if (error || !match) throw error ?? new Error("Fixture not found");
  if (match.locked) throw new Error("Fixture is locked. Unlock it to edit.");
  const { error: upErr } = await supabase
    .from("matches")
    .update({ team_a_id: match.team_b_id, team_b_id: match.team_a_id })
    .eq("id", matchId);
  if (upErr) throw upErr;
}

/** Delete a fixture. Blocked when locked. */
export async function deleteFixture(matchId: string) {
  const { data: match, error } = await supabase
    .from("matches")
    .select("locked")
    .eq("id", matchId)
    .single();
  if (error || !match) throw error ?? new Error("Fixture not found");
  if (match.locked) throw new Error("Fixture is locked. Unlock it to delete.");
  const { error: delErr } = await supabase.from("matches").delete().eq("id", matchId);
  if (delErr) throw delErr;
}

/** Lock or unlock a fixture so it survives regeneration and edits. */
export async function setFixtureLock(matchId: string, locked: boolean) {
  const { error } = await supabase
    .from("matches")
    .update({ locked })
    .eq("id", matchId);
  if (error) throw error;
}


// ============================================================================
// Swiss pairing (rounds 2+)
// Teams are ranked by current standings and paired with the nearest opponent
// they have not already faced. The lowest-ranked unpaired team takes the bye.
// ============================================================================

/** Pure Swiss pairing: ranked team ids + already-played pairs -> next round pairs. */
export function swissPairings(
  rankedTeamIds: string[],
  playedPairs: Array<[string, string]>,
): Array<[string, string | null]> {
  const key = (a: string, b: string) => [a, b].sort().join("|");
  const played = new Set(playedPairs.map(([a, b]) => key(a, b)));
  const pool = [...rankedTeamIds];

  // Backtrack instead of greedily creating avoidable rematches. This keeps
  // pairings as close as possible to the current standings while respecting
  // the no-rematch rule whenever a valid perfect matching exists.
  const pair = (remaining: string[]): Array<[string, string]> | null => {
    if (remaining.length === 0) return [];
    const a = remaining[0];
    for (let i = 1; i < remaining.length; i += 1) {
      const b = remaining[i];
      if (played.has(key(a, b))) continue;
      const rest = [...remaining.slice(1, i), ...remaining.slice(i + 1)];
      const result = pair(rest);
      if (result) return [[a, b], ...result];
    }
    return null;
  };

  const bye = pool.length % 2 === 1 ? pool.pop() ?? null : null;
  const pairs = pair(pool);
  if (pairs) return bye ? [...pairs, [bye, null]] : pairs;

  // A rematch is only permitted after every no-rematch pairing has been
  // exhausted (for example, a small field after many rounds).
  const fallback: Array<[string, string | null]> = [];
  while (pool.length > 1) {
    const a = pool.shift();
    const b = pool.shift();
    if (a && b) fallback.push([a, b]);
  }
  if (pool.length === 1) fallback.push([pool[0], null]);
  if (bye) fallback.push([bye, null]);
  return fallback;
}

/** Generate the next Swiss round for an event from its current results. */
export async function generateNextSwissRound(eventId: string) {
  const { computeStandings } = await import("@/lib/standings");
  const { getSportProfile } = await import("@/lib/sports");

  const [{ data: ev }, { data: rows }] = await Promise.all([
    supabase.from("events").select("sport").eq("id", eventId).maybeSingle(),
    supabase
      .from("matches")
      .select(
        "id,round,match_number,team_a_id,team_b_id,score_a,score_b,winner_id,status,bracket," +
          "team_a:team_a_id(id,name,department),team_b:team_b_id(id,name,department),winner:winner_id(id,name)",
      )
      .eq("event_id", eventId)
      .eq("bracket", "main")
      .order("round"),
  ]);

  const matches = (rows ?? []) as unknown as import("@/components/BracketView").MatchRow[];
  if (matches.length === 0) throw new Error("Generate round 1 before pairing a Swiss round");

  const lastRound = Math.max(...matches.map((m) => m.round));
  const unfinished = matches.filter(
    (m) => m.round === lastRound && m.status !== "completed" && m.status !== "bye",
  );
  if (unfinished.length > 0) {
    throw new Error(`Finish all round ${lastRound} matches before pairing the next round`);
  }

  const profile = getSportProfile(ev?.sport ?? "");
  const ranked = computeStandings(matches, profile).map((r) => r.teamId);
  const playedPairs = matches
    .filter((m) => m.team_a_id && m.team_b_id)
    .map((m) => [m.team_a_id!, m.team_b_id!] as [string, string]);

  const pairs = swissPairings(ranked, playedPairs);
  const round = lastRound + 1;
  const insertRows = pairs.map(([a, b], i) => ({
    event_id: eventId,
    round,
    match_number: i + 1,
    team_a_id: a,
    team_b_id: b,
    winner_id: b ? null : a,
    status: (b ? "pending" : "bye") as "pending" | "bye",
    bracket: "main",
    generated: true,
  }));

  const { error } = await supabase.from("matches").insert(insertRows);
  if (error) throw error;
  return round;
}
