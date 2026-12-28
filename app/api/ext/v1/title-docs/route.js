import { preflight } from "@/lib/efiling/cors";
import { extJson, extError, requireExtension } from "@/lib/efiling/extAuth";
import { BUCKET } from "@/lib/efiling/repo";

export const OPTIONS = preflight;

// Serverless bodies are capped (~4.5 MB on Vercel); land-record PDFs are well under this.
const MAX_BYTES = 4 * 1024 * 1024;
const PORTALS = new Set(["satbara", "dsatbara", "igr_free", "igr_paid"]);
const KINDS = new Set(["satbara", "8a", "propertyCard", "ferfar", "index2", "other"]);
const KEY_RE = /^[A-Za-z0-9_-]{6,80}$/;
const LABEL = { satbara: "7/12 extract", "8a": "8A extract", propertyCard: "Property card", ferfar: "Mutation (ferfar)", index2: "Index-II", other: "Land record" };

// POST — a land record the advocate downloaded (multipart: file) or is viewing (JSON: pageText)
// on an official portal, sent by the Lexifyi Filing Assistant for the title search that asked for it.
//   multipart: file, searchKey, portal, kind, caseNo?, sourceUrl?
//   json:      { searchKey, portal, kind, caseNo?, sourceUrl?, pageText, title? }
export async function POST(request) {
  const auth = await requireExtension(request);
  if (!auth.ok) return auth.response;
  const { admin, profile } = auth;

  const isForm = (request.headers.get("content-type") || "").includes("multipart/form-data");
  let meta, file = null, pageText = "";
  if (isForm) {
    const form = await request.formData().catch(() => null);
    if (!form) return extError(request, "Could not read the upload.", 400);
    file = form.get("file");
    if (!file || typeof file === "string") return extError(request, "No file received.", 400);
    meta = Object.fromEntries(["searchKey", "portal", "kind", "caseNo", "sourceUrl"].map((k) => [k, String(form.get(k) || "")]));
  } else {
    const body = await request.json().catch(() => null);
    if (!body) return extError(request, "Could not read the request.", 400);
    meta = body;
    pageText = String(body.pageText || "").slice(0, 60000);
    if (pageText.trim().length < 40) return extError(request, "This page has no record text to send.", 400);
  }

  const searchKey = String(meta.searchKey || "");
  const portal = String(meta.portal || "");
  const kind = KINDS.has(meta.kind) ? meta.kind : "other";
  if (!KEY_RE.test(searchKey)) return extError(request, "Open the portal from Lexifyi Title Search first.", 400);
  if (!PORTALS.has(portal)) return extError(request, "This portal is not supported.", 400);
  let sourceUrl = null;
  try {
    const u = new URL(String(meta.sourceUrl || ""));
    if (u.protocol === "https:") sourceUrl = `${u.origin}${u.pathname}`.slice(0, 500); // no query string: it can carry session data
  } catch { /* optional */ }

  try {
    let matterId = null;
    const caseNo = String(meta.caseNo || "").slice(0, 20);
    if (caseNo) {
      const { data: m } = await admin.from("matters").select("id").eq("display_no", caseNo).maybeSingle();
      matterId = m?.id ?? null;
    }

    let attachmentId = null, fileName = null;
    if (file) {
      if (file.size > MAX_BYTES) return extError(request, "That file is over 4 MB — drop it into Title Search → Documents instead.", 400);
      const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name || "");
      const isImage = /^image\/(png|jpe?g|webp)$/.test(file.type || "");
      if (!isPdf && !isImage) return extError(request, "Only PDF or image files can be sent.", 400);
      attachmentId = crypto.randomUUID();
      fileName = (file.name || `${kind}.pdf`).replace(/[^a-zA-Z0-9.\-_ ]/g, "_").slice(0, 200);
      const storagePath = `${profile.id}/${attachmentId}-${fileName}`;
      const { error: upErr } = await admin.storage.from(BUCKET).upload(storagePath, file, { contentType: isPdf ? "application/pdf" : file.type, upsert: false });
      if (upErr) throw upErr;
      const { error: insErr } = await admin.from("attachments").insert({
        id: attachmentId,
        name: fileName,
        mime_category: isPdf ? "pdf" : "image",
        size: file.size,
        storage_path: storagePath,
        uploaded_by: profile.id,
        uploaded_by_name: profile.full_name || profile.email,
        category: "Title search",
        description: `${LABEL[kind]} downloaded from the official portal`,
        tags: ["title-search", kind],
        linked_matter_id: matterId,
      });
      if (insErr) {
        await admin.storage.from(BUCKET).remove([storagePath]);
        throw insErr;
      }
    }

    const { data: row, error } = await admin.from("title_search_portal_docs").insert({
      search_key: searchKey,
      matter_id: matterId,
      attachment_id: attachmentId,
      portal,
      doc_kind: kind,
      capture: file ? "download" : "page",
      file_name: fileName || String(meta.title || LABEL[kind]).slice(0, 200),
      source_url: sourceUrl,
      page_text: file ? null : pageText,
      received_by: profile.id,
      received_by_name: profile.full_name || profile.email,
    }).select("id, created_at").single();
    if (error) throw error;
    return extJson(request, { id: row.id, receivedAt: row.created_at, attachmentId });
  } catch (err) {
    console.error("[api/ext/v1/title-docs]", err?.message || err);
    return extError(request, "Lexifyi could not save the document. Try again, or drop the file into Title Search → Documents.", 500);
  }
}
