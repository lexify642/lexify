import { jsonError, jsonOk } from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth/requireStaff";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getTable, isText, cleanRow } from "@/lib/adminDb";
import { revalidatePath, revalidateTag } from "next/cache";

// Tables shown on the public website: an admin edit should go live at once
// instead of waiting for the hourly / daily page cache to expire.
const PUBLIC_TABLES = new Set(["lx_blog_posts", "lx_acts", "lx_sections", "lx_section_events", "lx_correspondence", "lx_offences"]);
function refreshPublic(name) {
  if (!PUBLIC_TABLES.has(name)) return;
  try {
    if (name !== "lx_blog_posts") revalidateTag("public-acts", "max");
    revalidatePath("/", "layout");
  } catch { /* cache refresh is best-effort */ }
}

export const maxDuration = 60;
const safe = (s) => String(s || "").replace(/[%,()\\*]/g, " ").trim().slice(0, 120);

async function guard(params) {
  const auth = await requireAdmin();
  if (!auth.ok) return { res: auth.response };
  const { table: name } = await params;
  const table = await getTable(name);
  if (!table) return { res: jsonError("Unknown table.", 404) };
  return { table, sb: createSupabaseAdminClient(), user: auth.user };
}

function pkFilter(query, table, pk) {
  for (const k of table.pk) {
    if (pk?.[k] === undefined || pk?.[k] === null) throw new Error(`Missing key ${k}.`);
    query = query.eq(k, pk[k]);
  }
  return query;
}

// GET ?q=&col=&op=&val=&sort=&dir=&page=&per=&all=1 — rows with search, filter, sort, paging.
export async function GET(request, { params }) {
  const g = await guard(params);
  if (g.res) return g.res;
  const { table, sb } = g;
  const sp = new URL(request.url).searchParams;
  const per = Math.min(sp.get("all") ? 5000 : 1000, Math.max(1, Number(sp.get("per")) || 50));
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const filtered = sp.get("q") || sp.get("val");
  let query = sb.from(table.name).select("*", { count: filtered || table.approxRows < 50000 ? "exact" : "estimated" });
  const q = safe(sp.get("q"));
  if (q) {
    const cols = table.columns.filter(isText).slice(0, 8).map((c) => `${c.name}.ilike.%${q}%`);
    if (cols.length) query = query.or(cols.join(","));
  }
  const col = sp.get("col");
  const val = sp.get("val");
  if (col && val != null && val !== "" && table.columns.some((c) => c.name === col)) {
    const op = sp.get("op") || "ilike";
    if (op === "eq") query = query.eq(col, val);
    else if (op === "empty") query = query.is(col, null);
    else query = query.ilike(col, `%${safe(val)}%`);
  }
  // Extra equality filters for child lists: f.<column>=<value>
  for (const [k, v] of sp.entries()) {
    if (k.startsWith("f.") && table.columns.some((c) => c.name === k.slice(2))) query = query.eq(k.slice(2), v);
  }
  const sort = sp.get("sort");
  if (sort && table.columns.some((c) => c.name === sort)) query = query.order(sort, { ascending: sp.get("dir") !== "desc", nullsFirst: false });
  else if (table.pk[0]) query = query.order(table.pk[0]);
  const from = (page - 1) * per;
  const { data, count, error } = await query.range(from, from + per - 1);
  if (error) return jsonError(error.message, 400);
  return jsonOk({ rows: data || [], table }, { page, perPage: per, total: count ?? null });
}

// POST { rows: [...], mode: "insert" | "upsert" } — add rows (cards) or upload a sheet.
export async function POST(request, { params }) {
  const g = await guard(params);
  if (g.res) return g.res;
  const { table, sb } = g;
  const body = await request.json().catch(() => null);
  const rows = Array.isArray(body?.rows) ? body.rows : [];
  if (!rows.length) return jsonError("No rows to save.", 400);
  if (rows.length > 2000) return jsonError("Send at most 2,000 rows at a time.", 413);
  const upsert = body.mode === "upsert" && table.pk.length > 0;
  const clean = rows.map((r) => cleanRow(table, r, { forInsert: true })).filter((r) => Object.keys(r).length);
  const q = upsert ? sb.from(table.name).upsert(clean, { onConflict: table.pk.join(",") }) : sb.from(table.name).insert(clean);
  const { data, error } = await q.select();
  if (error) return jsonError(error.message, 400);
  refreshPublic(table.name);
  return jsonOk({ saved: data?.length || 0, rows: (data || []).slice(0, 50) });
}

// PATCH { pk: {...}, values: {...} } — edit one row.
export async function PATCH(request, { params }) {
  const g = await guard(params);
  if (g.res) return g.res;
  const { table, sb } = g;
  if (!table.pk.length) return jsonError("This table has no primary key, so rows cannot be edited here.", 400);
  const body = await request.json().catch(() => null);
  const values = cleanRow(table, body?.values || {});
  table.pk.forEach((k) => delete values[k]);
  if (!Object.keys(values).length) return jsonError("Nothing to change.", 400);
  try {
    const { data, error } = await pkFilter(sb.from(table.name).update(values), table, body?.pk).select();
    if (error) return jsonError(error.message, 400);
    refreshPublic(table.name);
    return jsonOk(data?.[0] || null);
  } catch (e) { return jsonError(e.message, 400); }
}

// DELETE { pks: [{...}, ...] }
export async function DELETE(request, { params }) {
  const g = await guard(params);
  if (g.res) return g.res;
  const { table, sb } = g;
  if (!table.pk.length) return jsonError("This table has no primary key, so rows cannot be deleted here.", 400);
  const body = await request.json().catch(() => null);
  const pks = Array.isArray(body?.pks) ? body.pks.slice(0, 1000) : [];
  if (!pks.length) return jsonError("Nothing selected.", 400);
  let deleted = 0;
  if (table.pk.length === 1) {
    const k = table.pk[0];
    const { error, count } = await sb.from(table.name).delete({ count: "exact" }).in(k, pks.map((p) => p[k]));
    if (error) return jsonError(error.message, 400);
    deleted = count || 0;
  } else {
    for (const pk of pks) {
      try {
        const { error } = await pkFilter(sb.from(table.name).delete(), table, pk);
        if (!error) deleted++;
      } catch { /* skip */ }
    }
  }
  if (deleted) refreshPublic(table.name);
  return jsonOk({ deleted });
}
