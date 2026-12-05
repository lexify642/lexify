import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { tbLang, likeSafe } from "@/lib/templateBank";

// GET ?lang=english                       → document types with counts
// GET ?lang=english&type=Affidavit&q=&page → templates of that type (30 per page)
// GET ?lang=english&q=lease               → templates matching across all types
export async function GET(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const sp = new URL(request.url).searchParams;
  const lang = tbLang(sp.get("lang"));
  const type = sp.get("type");
  const q = likeSafe(sp.get("q"));
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const sb = auth.supabase;
  try {
    if (!type && !q) {
      const { data, error } = await sb.from("lx_template_types").select("doc_type,law_area,n").eq("language", lang).order("n", { ascending: false }).limit(300);
      if (error) throw error;
      return jsonOk((data || []).filter((r) => !/reference material/i.test(r.doc_type)));
    }
    let query = sb.from("lx_templates").select("template_id,name,document_type,builder_document,law_area,category,clause_count,review_status,file_path,extra", { count: "exact" })
      .is("duplicate_of", null).eq("language", lang);
    if (type) query = query.or(`builder_document.eq.${type.replace(/[,()]/g, " ")},and(builder_document.is.null,document_type.eq.${type.replace(/[,()]/g, " ")})`);
    if (q) query = query.ilike("name", `%${q}%`);
    const from = (page - 1) * 30;
    const { data, count, error } = await query.order("name").range(from, from + 29);
    if (error) throw error;
    return jsonOk(data || [], { page, perPage: 30, total: count || 0 });
  } catch (err) {
    console.error("[api/template-bank]", err?.message);
    return jsonError("Could not load the Template Bank.", 500);
  }
}
