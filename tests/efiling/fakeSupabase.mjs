// Minimal in-memory stand-in for the supabase-js query builder — enough of
// select/insert/update/delete with eq/in/is/not/gt filters to unit-test
// lib/efiling/repo.js without a database. Embedded selects are ignored.
import { randomUUID } from "node:crypto";

export function fakeSupabase(tables) {
  const db = structuredClone(tables);
  for (const t of Object.keys(db)) db[t] = db[t].map((r) => ({ ...r }));
  function builder(table) {
    const q = { op: "select", filters: [], payload: null, single: null, returning: false };
    const rows = () => (db[table] ||= []);
    const match = (r) =>
      q.filters.every(([kind, col, val]) => {
        const v = r[col];
        if (kind === "eq") return v === val;
        if (kind === "in") return val.includes(v);
        if (kind === "is") return val === null ? v === null || v === undefined : v === val;
        if (kind === "gt") return v > val;
        if (kind === "not-is") return !(v === null || v === undefined);
        if (kind === "not-in") return !val.includes(v);
        return true;
      });
    function run() {
      let data;
      if (q.op === "select") data = rows().filter(match).map((r) => ({ ...r }));
      if (q.op === "insert") {
        const list = (Array.isArray(q.payload) ? q.payload : [q.payload]).map((r) => ({ id: randomUUID(), created_at: new Date().toISOString(), ...r }));
        rows().push(...list);
        data = list;
      }
      if (q.op === "update") {
        data = rows().filter(match);
        data.forEach((r) => Object.assign(r, q.payload));
      }
      if (q.op === "delete") {
        data = rows().filter(match);
        db[table] = rows().filter((r) => !match(r));
      }
      if (q.single === "maybe") return { data: data[0] ?? null, error: null };
      if (q.single === "one") return data.length === 1 ? { data: data[0], error: null } : { data: null, error: { message: "not single" } };
      return { data: q.op === "select" || q.returning ? data : null, error: null };
    }
    const api = {
      select() { if (q.op !== "select") q.returning = true; return api; },
      insert(p) { q.op = "insert"; q.payload = p; return api; },
      update(p) { q.op = "update"; q.payload = p; return api; },
      delete() { q.op = "delete"; return api; },
      eq(c, v) { q.filters.push(["eq", c, v]); return api; },
      in(c, v) { q.filters.push(["in", c, v]); return api; },
      is(c, v) { q.filters.push(["is", c, v]); return api; },
      gt(c, v) { q.filters.push(["gt", c, v]); return api; },
      not(c, op, v) {
        if (op === "is") q.filters.push(["not-is", c, v]);
        if (op === "in") q.filters.push(["not-in", c, String(v).replace(/[()]/g, "").split(",")]);
        return api;
      },
      order() { return api; },
      limit() { return api; },
      maybeSingle() { q.single = "maybe"; return api; },
      single() { q.single = "one"; return api; },
      then(res, rej) { return Promise.resolve(run()).then(res, rej); },
    };
    return api;
  }
  return { from: builder, db, storage: { from: () => ({ createSignedUrls: async () => ({ data: [], error: null }) }) } };
}
