import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function db() {
  return createSupabaseServerClient();
}

/** Fetch rows whose `col` is in a (possibly long) list of ids, in chunks, keeping the input order. */
export async function inList(sb, table, col, ids, select = "*") {
  const uniq = [...new Set((ids || []).filter(Boolean))];
  const out = new Map();
  for (let i = 0; i < uniq.length; i += 80) {
    const { data } = await sb.from(table).select(select).in(col, uniq.slice(i, i + 80));
    (data || []).forEach((r) => out.set(r[col], r));
  }
  return out;
}

export function pageOf(sp, per = 25) {
  const page = Math.max(1, parseInt(sp?.page || "1", 10) || 1);
  return { page, per, from: (page - 1) * per, to: page * per - 1 };
}

/** Make a user's free text safe inside a PostgREST or() / ilike filter. */
export function likeSafe(s) {
  return String(s || "").replace(/[%,()*\\]/g, " ").trim();
}
