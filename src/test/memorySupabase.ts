// A small in-memory stand-in for the supabase-js query builder, covering exactly the
// calls the fixture engine (src/lib/bracket.ts, src/lib/groups.ts) makes. It lets tests
// run the REAL engine code against rows exported from the seed script, with no network.
// It models PostgREST semantics where they matter: maybeSingle() errors on >1 row,
// single() errors unless exactly 1 row, embedded selects such as `events:event_id(sport)`.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
type Filter = { col: string; op: "eq" | "in"; val: unknown };

const FK_TABLE: Record<string, string> = {
  event_id: "events",
  team_a_id: "teams",
  team_b_id: "teams",
  winner_id: "teams",
  group_id: "groups",
};

function splitTop(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export function createMemoryDb(seed: Record<string, Row[]>) {
  const tables: Record<string, Row[]> = {};
  for (const [name, rows] of Object.entries(seed)) tables[name] = rows.map((r) => ({ ...r }));

  const defaults: Record<string, Row> = {
    matches: { status: "pending", locked: false, generated: false, group_id: null, score_a: null, score_b: null, winner_id: null, result: null, label: null },
    groups: { sort_order: 0, qualify_count: 2 },
  };

  const project = (table: string, row: Row, select: string): Row => {
    const out: Row = {};
    for (const item of splitTop(select)) {
      if (item === "*") Object.assign(out, row);
      else {
        const m = item.match(/^(?:(\w+):)?(\w+)\(([^)]*)\)$/);
        if (m) {
          const alias = m[1] ?? m[2];
          const fk = m[2];
          const cols = m[3].split(",").map((c) => c.trim());
          const target = (tables[FK_TABLE[fk] ?? ""] ?? []).find((t) => t.id === row[fk]);
          out[alias] = target ? Object.fromEntries(cols.map((c) => [c, target[c]])) : null;
        } else out[item] = row[item];
      }
    }
    return out;
  };

  class Query {
    private filters: Filter[] = [];
    private orders: { col: string; asc: boolean }[] = [];
    private max: number | null = null;
    private op: "select" | "update" | "insert" | "delete" = "select";
    private payload: Row | Row[] | null = null;
    private selectStr = "*";
    private mode: "many" | "maybe" | "single" = "many";
    constructor(private table: string) {}

    select(str = "*") {
      this.selectStr = str;
      return this;
    }
    eq(col: string, val: unknown) {
      this.filters.push({ col, op: "eq", val });
      return this;
    }
    in(col: string, val: unknown[]) {
      this.filters.push({ col, op: "in", val });
      return this;
    }
    order(col: string, o: { ascending?: boolean } = {}) {
      this.orders.push({ col, asc: o.ascending !== false });
      return this;
    }
    limit(n: number) {
      this.max = n;
      return this;
    }
    update(patch: Row) {
      this.op = "update";
      this.payload = patch;
      return this;
    }
    insert(rows: Row | Row[]) {
      this.op = "insert";
      this.payload = rows;
      return this;
    }
    delete() {
      this.op = "delete";
      return this;
    }
    maybeSingle() {
      this.mode = "maybe";
      return this;
    }
    single() {
      this.mode = "single";
      return this;
    }

    private matches(row: Row) {
      return this.filters.every((f) => (f.op === "eq" ? row[f.col] === f.val : (f.val as unknown[]).includes(row[f.col])));
    }

    private run(): { data: unknown; error: { message: string } | null } {
      const rows = (tables[this.table] ??= []);
      let affected: Row[] = [];
      if (this.op === "insert") {
        const list = Array.isArray(this.payload) ? this.payload : [this.payload as Row];
        affected = list.map((r) => ({ id: crypto.randomUUID(), ...(defaults[this.table] ?? {}), ...r }));
        rows.push(...affected);
      } else if (this.op === "update") {
        affected = rows.filter((r) => this.matches(r));
        affected.forEach((r) => Object.assign(r, this.payload));
      } else if (this.op === "delete") {
        affected = rows.filter((r) => this.matches(r));
        tables[this.table] = rows.filter((r) => !this.matches(r));
        return { data: null, error: null };
      } else {
        affected = rows.filter((r) => this.matches(r));
        for (const { col, asc } of [...this.orders].reverse()) {
          affected = [...affected].sort((x, y) => {
            const a = x[col] as never;
            const b = y[col] as never;
            return (a < b ? -1 : a > b ? 1 : 0) * (asc ? 1 : -1);
          });
        }
      }
      if (this.max !== null) affected = affected.slice(0, this.max);
      const shaped = affected.map((r) => project(this.table, r, this.selectStr));
      if (this.mode === "many") return { data: shaped, error: null };
      if (this.mode === "maybe") {
        if (shaped.length > 1) return { data: null, error: { message: "multiple rows returned for maybeSingle()" } };
        return { data: shaped[0] ?? null, error: null };
      }
      if (shaped.length !== 1) return { data: null, error: { message: `expected 1 row, got ${shaped.length}` } };
      return { data: shaped[0], error: null };
    }

    then<T>(resolve: (v: { data: unknown; error: { message: string } | null }) => T, reject?: (e: unknown) => T) {
      try {
        return Promise.resolve(this.run()).then(resolve, reject);
      } catch (e) {
        return Promise.reject(e).then(resolve, reject);
      }
    }
  }

  type RpcResult = { data: null; error: { message: string } | null };
  const fail = (message: string): RpcResult => ({ data: null, error: { message } });

  // JS mirror of public._apply_match_placements (supabase/migrations/20261228090000_*.sql).
  // The real SQL is exercised against Postgres in scripts/test/; this keeps the engine
  // tests honest about the same refusal rules.
  function applyPlacements(eventId: string, placements: Row[], allowed: (string | null)[] | null): string | null {
    const matches = (tables.matches ??= []);
    const staged: Array<[Row, string, string | null]> = [];
    for (const p of placements ?? []) {
      const tgt = matches.find((m) => m.id === p.match_id);
      if (!tgt || tgt.event_id !== eventId) return "Target fixture not found in this tournament";
      if (tgt.locked) return "Fixture is locked";
      const cur = tgt[p.slot] ?? null;
      const team = p.team_id ?? null;
      if (team === null) {
        if (cur === null) continue;
        if (allowed && !allowed.includes(cur)) return "The next fixture holds a team that did not come from this match";
        if (tgt.status !== "pending") return "The next fixture has already started. Reopen it first.";
      } else {
        if (allowed && !allowed.includes(team)) return "Only the teams of this match can be advanced";
        if (cur !== null && cur !== team) return "The next fixture already has a different team in that slot";
      }
      staged.push([tgt, p.slot, team]);
    }
    staged.forEach(([row, slot, team]) => (row[slot] = team));
    return null;
  }

  const rpcs: Record<string, (args: Row) => RpcResult> = {
    complete_match: (a) => {
      const m = (tables.matches ?? []).find((r) => r.id === a._match_id);
      if (!m) return fail("Match not found");
      if (m.status === "cancelled") return fail("A cancelled match cannot be completed");
      if (a._score_a == null || a._score_b == null) return fail("Enter both scores");
      if (!["team_a", "team_b", "draw"].includes(a._result)) return fail("Invalid result");
      if ((a._result === "team_a" && a._winner_id !== m.team_a_id) || (a._result === "team_b" && a._winner_id !== m.team_b_id) || (a._result === "draw" && a._winner_id)) {
        return fail("The winner does not match the result");
      }
      const err = applyPlacements(m.event_id, a._placements ?? [], [m.team_a_id, m.team_b_id]);
      if (err) return fail(err);
      Object.assign(m, { score_a: a._score_a, score_b: a._score_b, winner_id: a._winner_id, result: a._result, status: "completed" });
      return { data: null, error: null };
    },
    reopen_match: (a) => {
      const m = (tables.matches ?? []).find((r) => r.id === a._match_id);
      if (!m) return fail("Match not found");
      const err = applyPlacements(m.event_id, (a._clears ?? []).map((c: Row) => ({ ...c, team_id: null })), [m.team_a_id, m.team_b_id]);
      if (err) return fail(err);
      Object.assign(m, { status: "live", winner_id: null, result: null });
      return { data: null, error: null };
    },
    apply_match_placements: (a) => {
      const err = applyPlacements(a._event_id, a._placements ?? [], null);
      return err ? fail(err) : { data: null, error: null };
    },
  };

  return {
    tables,
    client: {
      from: (table: string) => new Query(table),
      rpc: (name: string, args: Row) => Promise.resolve(rpcs[name] ? rpcs[name](args) : fail(`unknown function ${name}`)),
    },
  };
}
