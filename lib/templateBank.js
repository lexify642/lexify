// Template Bank helpers shared by the API routes (lx_templates + lx_clauses).
export const TB_LANG = { english: "English", hindi: "Hindi", marathi: "Marathi", gujarati: "Gujarati" };
export const tbLang = (l) => TB_LANG[String(l || "").toLowerCase()] || "English";
export const likeSafe = (s) => String(s || "").replace(/[%_,()\\]/g, " ").trim().slice(0, 80);

// Loads a template with its clauses in file order.
export async function loadTemplate(sb, id) {
  const { data: t, error } = await sb.from("lx_templates")
    .select("template_id,name,language,document_type,builder_document,law_area,category,engine_id,clause_ids,review_status,file_path,source")
    .eq("template_id", id).maybeSingle();
  if (error) throw error;
  if (!t) return null;
  const ids = (t.clause_ids || []).slice(0, 400);
  let clauses = [];
  if (ids.length) {
    const { data } = await sb.from("lx_clauses").select("clause_id,category,type,name,text,risk_level,statutory_basis").in("clause_id", ids);
    const map = new Map((data || []).map((c) => [c.clause_id, c]));
    clauses = ids.map((cid) => map.get(cid)).filter(Boolean);
  }
  let fileUrl = null;
  if (t.file_path) {
    const { data: signed } = await sb.storage.from("legal-drafts").createSignedUrl(t.file_path, 3600);
    fileUrl = signed?.signedUrl || null;
  }
  return { ...t, docType: t.builder_document || t.document_type || "Other", clauses, fileUrl };
}
