import { jsonError, jsonOk } from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth/requireStaff";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;
const BUCKET = "legal-drafts";

// What changed between two versions of a template, paragraph by paragraph.
function diff(a, b) {
  const A = a.map((x) => x.trim()).filter(Boolean), B = b.map((x) => x.trim()).filter(Boolean);
  const setA = new Set(A), setB = new Set(B);
  const removed = A.filter((x) => !setB.has(x)), added = B.filter((x) => !setA.has(x));
  const changed = Math.min(removed.length, added.length);
  const short = (s) => (s.length > 140 ? s.slice(0, 140) + "…" : s);
  return {
    changed, added: added.length - changed, removed: removed.length - changed,
    examples: added.slice(0, 5).map((x, i) => ({ before: removed[i] ? short(removed[i]) : null, after: short(x) })),
  };
}

// GET → version history. POST { filePath, paragraphs, name? } → saves an edited Word file as a new version.
export async function GET(_request, { params }) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const sb = createSupabaseAdminClient();
  const { data, error } = await sb.from("lx_template_versions").select("*").eq("template_id", decodeURIComponent(id)).order("version", { ascending: false }).limit(100);
  if (error) return jsonError(error.message, 500);
  const paths = (data || []).map((v) => v.file_path).filter(Boolean);
  const urls = new Map();
  if (paths.length) {
    const { data: signed } = await sb.storage.from(BUCKET).createSignedUrls(paths, 3600);
    (signed || []).forEach((s) => s.signedUrl && urls.set(s.path, s.signedUrl));
  }
  return jsonOk((data || []).map((v) => ({ ...v, url: urls.get(v.file_path) || null })));
}

export async function POST(request, { params }) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const { id: raw } = await params;
  const id = decodeURIComponent(raw);
  const body = await request.json().catch(() => null);
  const upPath = String(body?.filePath || "");
  if (!/^template-bank\/uploads\/[\w-]+\.docx$/.test(upPath)) return jsonError("The edited file was not uploaded.", 400);
  const paragraphs = (Array.isArray(body?.paragraphs) ? body.paragraphs : []).map((p) => String(p || "").trim()).filter(Boolean).slice(0, 1500);
  const sb = createSupabaseAdminClient();
  try {
    const { data: t } = await sb.from("lx_templates").select("*").eq("template_id", id).maybeSingle();
    if (!t) return jsonError("Template not found.", 404);
    const { data: oldClauses } = await sb.from("lx_clauses").select("clause_id,text").in("clause_id", (t.clause_ids || []).slice(0, 1500));
    const byId = new Map((oldClauses || []).map((c) => [c.clause_id, c.text]));
    const before = (t.clause_ids || []).map((c) => byId.get(c) || "");
    const d = diff(before, paragraphs);

    const { data: last } = await sb.from("lx_template_versions").select("version").eq("template_id", id).order("version", { ascending: false }).limit(1);
    let version = (last?.[0]?.version || 0) + 1;
    if (version === 1 && t.file_path) {
      // keep the original as version 1 so it can always be restored
      await sb.from("lx_template_versions").insert({ template_id: id, version: 1, file_path: t.file_path, summary: "Original file", edited_by_name: t.source || "Original" });
      version = 2;
    }
    const path = `template-bank/${id}-v${version}.docx`;
    const mv = await sb.storage.from(BUCKET).move(upPath, path);
    if (mv.error) throw mv.error;

    // The edited text becomes this template's own paragraphs (shared Clause Bank rows are never overwritten).
    const lang = t.language || "English";
    const rows = paragraphs.map((text, i) => ({
      clause_id: `${id}-P${String(i + 1).padStart(3, "0")}`, language: lang, category: t.category || "UPLOADED TEMPLATE",
      type: i === 0 && text.length < 140 ? "Title / Preamble / Heading Clause" : "Paragraph", name: text.split(/\s+/).slice(0, 8).join(" ").slice(0, 120),
      text, document_type: t.builder_document || t.document_type, law_area: t.law_area, status: "Under Review",
    }));
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await sb.from("lx_clauses").upsert(rows.slice(i, i + 500), { onConflict: "clause_id" });
      if (error) throw error;
    }
    const ids = rows.map((r) => r.clause_id);
    const prevOwn = (t.clause_ids || []).filter((c) => c.startsWith(`${id}-P`) && !ids.includes(c));
    if (prevOwn.length) await sb.from("lx_clauses").delete().in("clause_id", prevOwn);

    const who = auth.profile.full_name || auth.user.email;
    const summary = [d.changed && `${d.changed} paragraph(s) changed`, d.added > 0 && `${d.added} added`, d.removed > 0 && `${d.removed} removed`].filter(Boolean).join(", ") || "Formatting only";
    await sb.from("lx_templates").update({
      file_path: path, clause_ids: ids, clause_count: ids.length, ...(body?.name ? { name: String(body.name).slice(0, 300) } : {}),
      extra: { ...(t.extra || {}), last_edited_by: who, last_edited_at: new Date().toISOString(), last_edit_summary: summary },
    }).eq("template_id", id);
    const { data: v } = await sb.from("lx_template_versions").insert({
      template_id: id, version, file_path: path, summary, changes: d, edited_by: auth.user.id, edited_by_name: who,
    }).select("*").single();
    return jsonOk(v);
  } catch (err) {
    console.error("[api/admin/templates/save]", err?.message);
    return jsonError(err?.message || "Could not save.", 500);
  }
}
