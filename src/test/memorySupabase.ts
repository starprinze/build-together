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

  return {
    tables,
    client: { from: (table: string) => new Query(table) },
  };
}
