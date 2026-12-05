import { jsonError, jsonOk } from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth/requireStaff";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;
const LANGS = { English: "EN", Hindi: "HI", Marathi: "MR", Gujarati: "GU" };
const BUCKET = "legal-drafts";

// Next id in the uploaded-Word series, e.g. T-EN-W00007.
async function nextId(sb, code) {
  const { data } = await sb.from("lx_templates").select("template_id").like("template_id", `T-${code}-W%`).order("template_id", { ascending: false }).limit(1);
  const n = data?.[0] ? Number(data[0].template_id.replace(/^T-\w\w-W/, "")) || 0 : 0;
  return `T-${code}-W${String(n + 1).padStart(5, "0")}`;
}

const typeFor = (b, i) => (b.kind === "heading" || (i === 0 && b.text.length < 140) ? "Title / Preamble / Heading Clause" : b.kind === "table" ? "Schedule / Table" : b.kind === "list" ? "Numbered Paragraph" : "Paragraph");

// POST JSON { filePath, fileName, meta: {name, language, docType, lawArea, category}, blocks: [{kind,text}] }.
// The browser has already put the Word file in storage (legal-drafts/template-bank/uploads/…), so large files
// don't hit the server's request-size limit. Saves one Clause Bank row per paragraph and the template row
// (status "Under Review"), and moves the file to legal-drafts/template-bank/<template id>.docx.
export async function POST(request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  if (!body) return jsonError("Bad template data.", 400);
  let { meta, blocks } = body;
  meta = meta || {};
  const upPath = String(body.filePath || "");
  if (!/^template-bank\/uploads\/[\w-]+\.docx$/.test(upPath)) return jsonError("The Word file was not uploaded.", 400);
  const file = { name: String(body.fileName || "template.docx") };
  const name = String(meta.name || "").trim().slice(0, 300);
  if (!name) return jsonError("Give the template a name.", 400);
  const language = LANGS[meta.language] ? meta.language : "English";
  blocks = (Array.isArray(blocks) ? blocks : []).map((b) => ({ kind: String(b.kind || "para"), text: String(b.text || "").trim() })).filter((b) => b.text).slice(0, 1500);
  if (!blocks.length) return jsonError("No text was found in the document.", 400);

  let sb;
  try { sb = createSupabaseAdminClient(); } catch (e) { return jsonError(e.message, 500); }
  try {
    const id = await nextId(sb, LANGS[language]);
    const docType = String(meta.docType || "").trim().slice(0, 120) || "Other";
    const lawArea = String(meta.lawArea || "").trim().slice(0, 120) || null;
    const category = String(meta.category || "").trim().slice(0, 120) || null;

    const path = `template-bank/${id}.docx`;
    const mv = await sb.storage.from(BUCKET).move(upPath, path);
    if (mv.error) throw mv.error;

    const clauses = blocks.map((b, i) => ({
      clause_id: `${id}-P${String(i + 1).padStart(3, "0")}`,
      language, category: category || "UPLOADED TEMPLATE", type: typeFor(b, i),
      name: b.text.split(/\s+/).slice(0, 8).join(" ").slice(0, 120), text: b.text,
      document_type: docType, law_area: lawArea, status: "Under Review",
    }));
    for (let i = 0; i < clauses.length; i += 500) {
      const { error } = await sb.from("lx_clauses").upsert(clauses.slice(i, i + 500), { onConflict: "clause_id" });
      if (error) throw error;
    }
    const { error } = await sb.from("lx_templates").insert({
      template_id: id, name, language, document_type: docType, builder_document: docType, law_area: lawArea, category,
      clause_count: clauses.length, clause_ids: clauses.map((c) => c.clause_id), review_status: "Under Review",
      file_path: path, source: `Word upload: ${String(file.name).slice(0, 200)} by ${auth.profile.full_name || auth.user.email}`,
    });
    if (error) {
      await sb.from("lx_clauses").delete().like("clause_id", `${id}-P%`);
      await sb.storage.from(BUCKET).remove([path]);
      throw error;
    }
    return jsonOk({ template_id: id, name, clauses: clauses.length });
  } catch (err) {
    console.error("[api/admin/template-upload]", err?.message);
    return jsonError(err?.message || "Upload failed.", 500);
  }
}
