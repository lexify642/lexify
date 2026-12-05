import { jsonError, jsonOk } from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth/requireStaff";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { staticEngines } from "@/lib/engineStore";

async function load(request, id) {
  const sb = createSupabaseAdminClient();
  const { data: o } = await sb.from("lx_engines").select("*").eq("engine_id", id).maybeSingle();
  if (o?.data) return { data: o.data, edited: true, meta: o };
  const base = (await staticEngines(request)).find((e) => e.id === id);
  return base ? { data: base, edited: false, meta: o } : null;
}

export async function GET(request, { params }) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const r = await load(request, decodeURIComponent(id));
  if (!r) return jsonError("Engine not found.", 404);
  return jsonOk({ data: r.data, edited: r.edited, deleted: !!r.meta?.deleted, updatedBy: r.meta?.updated_by_name, updatedAt: r.meta?.updated_at });
}

// PUT { data } saves the whole engine. DELETE hides it from the Drafting Engine. PATCH { restore: true } undoes edits.
export async function PUT(request, { params }) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id: raw } = await params;
  const id = decodeURIComponent(raw);
  const body = await request.json().catch(() => null);
  if (!body?.data || typeof body.data !== "object") return jsonError("No engine data.", 400);
  const data = { ...body.data, id };
  if (JSON.stringify(data).length > 3_000_000) return jsonError("The engine is too large.", 413);
  const { error } = await createSupabaseAdminClient().from("lx_engines").upsert({ engine_id: id, data, deleted: false, updated_by_name: auth.profile.full_name || auth.user.email, updated_at: new Date().toISOString() });
  if (error) return jsonError(error.message, 500);
  return jsonOk({ id });
}
export async function DELETE(_request, { params }) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id: raw } = await params;
  const id = decodeURIComponent(raw);
  const sb = createSupabaseAdminClient();
  const { data: o } = await sb.from("lx_engines").select("engine_id,data").eq("engine_id", id).maybeSingle();
  const { error } = await sb.from("lx_engines").upsert({ engine_id: id, data: o?.data ?? null, deleted: true, updated_by_name: auth.profile.full_name || auth.user.email, updated_at: new Date().toISOString() });
  if (error) return jsonError(error.message, 500);
  return jsonOk({ id });
}
export async function PATCH(request, { params }) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id: raw } = await params;
  const body = await request.json().catch(() => null);
  const sb = createSupabaseAdminClient();
  const id = decodeURIComponent(raw);
  if (body?.restore) await sb.from("lx_engines").delete().eq("engine_id", id);
  else if (body?.undelete) await sb.from("lx_engines").update({ deleted: false }).eq("engine_id", id);
  return jsonOk({ id });
}
