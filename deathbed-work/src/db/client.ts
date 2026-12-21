import { getTableName } from "drizzle-orm";
import * as schema from "./schema";
import { MOCK_FIXTURES } from "./mock-fixtures";

// Sandbox mode: MOCK_DB routes all db.* calls through an in-memory fake layer
// with baked fixtures. Keeps the replica gallery offline — no real backend.
function makeMockDb() {
  const store: Record<string, Record<string, unknown>[]> = {};
  for (const [k, v] of Object.entries(MOCK_FIXTURES)) store[k] = [...v];

  const rowsFor = (table: unknown): Record<string, unknown>[] => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const name = getTableName(table as any);
      return store[name] ?? (store[name] = []);
    } catch {
      return [];
    }
  };

  function builder(getRows: () => Record<string, unknown>[]) {
    let limit: number | null = null;
    const b: Record<string, unknown> = {};
    const passthrough = ["where", "orderBy", "groupBy", "having", "offset", "for", "leftJoin", "innerJoin", "rightJoin", "fullJoin", "as", "onConflictDoUpdate", "onConflictDoNothing", "returning", "set"];
    for (const m of passthrough) b[m] = () => b;
    b.limit = (n: number) => { limit = n; return b; };
    b.then = (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => {
      try {
        let rows = getRows();
        if (limit != null) rows = rows.slice(0, limit);
        return Promise.resolve(rows).then(res, rej);
      } catch (e) { return Promise.resolve().then(() => rej && rej(e)); }
    };
    b.catch = (rej: (e: unknown) => unknown) => (b.then as (r: unknown, j: unknown) => unknown)((x: unknown) => x, rej);
    return b;
  }

  return {
    select: () => ({ from: (table: unknown) => builder(() => rowsFor(table)) }),
    insert: (table: unknown) => ({
      values: (v: Record<string, unknown> | Record<string, unknown>[]) => {
        const arr = Array.isArray(v) ? v : [v];
        for (const row of arr) rowsFor(table).push(row);
        return builder(() => arr);
      },
    }),
    update: () => ({ set: () => builder(() => []) }),
    delete: () => builder(() => []),
    execute: () => Promise.resolve([]),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _db: any = null;

function getDb() {
  if (_db) return _db;
  if (process.env.MOCK_DB) { _db = makeMockDb(); return _db; }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { neon } = require("@neondatabase/serverless");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { drizzle } = require("drizzle-orm/neon-http");
  const url =
    process.env.DATABASE_URL ||
    process.env.work_DATABASE_URL ||
    process.env.employee_DATABASE_URL ||
    process.env.storage_DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const sql = neon(url);
  _db = drizzle(sql, { schema });
  return _db;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const db = new Proxy({} as any, {
  get(_t, prop) {
    const target = getDb() as Record<string | symbol, unknown>;
    return target[prop as string];
  },
});
