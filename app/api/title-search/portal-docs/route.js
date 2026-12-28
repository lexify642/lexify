import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";

const BUCKET = "firm-files";
const KEY_RE = /^[A-Za-z0-9_-]{6,80}$/;

// GET ?key=<searchKey> — documents the extension has sent for this title search and not yet imported.
// Each comes with a 10-minute signed URL (downloads) or the page text (viewed records).
export async function GET(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { supabase } = auth;
  const key = new URL(request.url).searchParams.get("key") || "";
  if (!KEY_RE.test(key)) return jsonError("Invalid search key.", 400);

  const { data: rows, error } = await supabase.from("title_search_portal_docs")
    .select("id, portal, doc_kind, capture, file_name, source_url, page_text, attachment_id, received_by_name, created_at, attachments:attachment_id(storage_path, name)")
    .eq("search_key", key).is("imported_at", null).order("created_at").limit(50);
  if (error) {
    // Table not migrated yet: behave as "nothing received".
    return jsonOk([]);
  }
  const out = [];
  for (const r of rows || []) {
    let url = null;
    if (r.attachments?.storage_path) {
      const { data: s } = await supabase.storage.from(BUCKET).createSignedUrl(r.attachments.storage_path, 600);
      url = s?.signedUrl || null;
    }
    out.push({
      id: r.id, portal: r.portal, kind: r.doc_kind, capture: r.capture, name: r.file_name || r.attachments?.name || "Land record",
      sourceUrl: r.source_url, pageText: r.page_text, attachmentId: r.attachment_id, url, by: r.received_by_name, at: r.created_at,
    });
  }
  return jsonOk(out);
}

// PATCH { ids: [] } — marks documents as imported into the title search.
export async function PATCH(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const ids = Array.isArray(body?.ids) ? body.ids.filter((x) => typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x)).slice(0, 50) : [];
  if (!ids.length) return jsonError("No documents given.", 400);
  const { error } = await auth.supabase.from("title_search_portal_docs").update({ imported_at: new Date().toISOString() }).in("id", ids);
  if (error) return jsonError("Could not update.", 500);
  return jsonOk({ updated: ids.length });
}
