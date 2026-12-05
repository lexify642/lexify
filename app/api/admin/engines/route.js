import { jsonError, jsonOk } from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth/requireStaff";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { staticEngines, overrides } from "@/lib/engineStore";

const nm = (o) => (o && typeof o === "object" ? o.en || Object.values(o)[0] : o) || "";

// List every engine (shipped + edited + new). POST { id, name } creates a new blank engine.
export async function GET(request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  try {
    const sb = createSupabaseAdminClient();
    const [base, ov] = await Promise.all([staticEngines(request), overrides(sb)]);
    const map = new Map(ov.map((o) => [o.engine_id, o]));
    const list = base.map((e) => {
      const o = map.get(e.id);
      const d = o?.data || e;
      return { id: e.id, name: nm(d.document?.name), family: d.family, kind: d.kind, slots: d.slots?.length || 0, fields: d.fields?.length || 0, edited: !!o?.data, deleted: !!o?.deleted, updatedBy: o?.updated_by_name, updatedAt: o?.updated_at };
    });
    for (const o of ov) if (!base.some((e) => e.id === o.engine_id) && o.data) list.push({ id: o.engine_id, name: nm(o.data.document?.name), family: o.data.family, kind: o.data.kind, slots: o.data.slots?.length || 0, fields: o.data.fields?.length || 0, edited: true, created: true, deleted: o.deleted, updatedBy: o.updated_by_name, updatedAt: o.updated_at });
    return jsonOk(list);
  } catch (e) { return jsonError(e.message, 500); }
}

export async function POST(request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const id = String(body?.id || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
  if (!id) return jsonError("Give the engine an ID, e.g. NOTICE-001.", 400);
  const name = String(body?.name || id);
  const data = {
    id, kind: "curated", family: id.split("-")[0],
    document: { doc_id: id, family: id.split("-")[0], name: { en: name }, governing_law: "", execution_notes: { en: "" }, version: "1.0", status: "Draft", party_label: { en: "Party" } },
    fields: [], fixed: { title: { en: name.toUpperCase() } }, slots: [], checks: [], layout: [{ t: "fixed", k: "title", s: "title" }, { t: "clauses", slots: [] }], partners: false,
  };
  const sb = createSupabaseAdminClient();
  const { error } = await sb.from("lx_engines").insert({ engine_id: id, data, updated_by_name: auth.profile.full_name || auth.user.email });
  if (error) return jsonError(/duplicate/.test(error.message) ? "An engine with this ID already exists." : error.message, 400);
  return jsonOk({ id });
}
