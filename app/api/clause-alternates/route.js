import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { tbLang, likeSafe } from "@/lib/templateBank";

// Alternative versions of a clause from the Clause Bank, for the Drafting Engine's Word editor.
// GET ?clause=ID            → clauses of the same type and language
// GET ?q=text&lang=english  → clauses whose name/type/text match the words of a paragraph
export async function GET(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const sp = new URL(request.url).searchParams;
  const sb = auth.supabase;
  const cols = "clause_id,category,type,name,text,risk_level,statutory_basis,document_type";
  try {
    const cid = sp.get("clause");
    if (cid) {
      const { data: c } = await sb.from("lx_clauses").select("clause_id,type,category,language").eq("clause_id", cid).maybeSingle();
      if (!c) return jsonOk([]);
      const { data } = await sb.from("lx_clauses").select(cols).eq("language", c.language || "English").eq("type", c.type || "").neq("clause_id", cid).limit(25);
      return jsonOk(data || []);
    }
    const lang = tbLang(sp.get("lang"));
    const raw = likeSafe(sp.get("q"));
    const type = likeSafe(sp.get("type"));
    if (!raw && !type) return jsonOk([]);
    const words = raw.split(/\s+/).filter((w) => w.length > 3).slice(0, 8);
    const { data, error } = await sb.rpc("lx_clause_alternates", { p_q: words.join(" or "), p_lang: lang, p_type: type || null, p_lim: 25 });
    if (error) throw error;
    return jsonOk(data || []);
  } catch (err) {
    console.error("[api/clause-alternates]", err?.message);
    return jsonError("Could not search the Clause Bank.", 500);
  }
}
