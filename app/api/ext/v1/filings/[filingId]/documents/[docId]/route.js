import { preflight } from "@/lib/efiling/cors";
import { extJson, extError, requireExtension } from "@/lib/efiling/extAuth";
import { BUCKET } from "@/lib/efiling/repo";
import { isUuid } from "@/lib/efiling/http";

export const OPTIONS = preflight;

const LINK_TTL_SECONDS = 120;

// GET → { url, name, size, mime } — a 2-minute signed Storage link for one
// pack document, fetched by the side panel right before it hands the bytes
// to the portal page's file input. Files never pass through this server
// (keeps big PDFs clear of serverless body limits).
export async function GET(request, { params }) {
  const auth = await requireExtension(request);
  if (!auth.ok) return auth.response;
  const { filingId, docId } = await params;
  if (!isUuid(filingId) || !isUuid(docId)) return extError(request, "Document not found.", 404);
  try {
    const { data: doc, error } = await auth.admin
      .from("efiling_documents")
      .select("id, filing_id, attachment:attachments!efiling_documents_attachment_id_fkey(name, size, mime_category, storage_path)")
      .eq("id", docId)
      .eq("filing_id", filingId)
      .maybeSingle();
    if (error) throw error;
    if (!doc?.attachment) return extError(request, "Document not found.", 404);
    const { data: signed, error: sErr } = await auth.admin.storage.from(BUCKET).createSignedUrl(doc.attachment.storage_path, LINK_TTL_SECONDS);
    if (sErr) throw sErr;
    return extJson(request, {
      url: signed.signedUrl,
      name: doc.attachment.name,
      size: doc.attachment.size,
      mime: doc.attachment.mime_category === "pdf" ? "application/pdf" : "application/octet-stream",
      expiresInSeconds: LINK_TTL_SECONDS,
    });
  } catch (err) {
    console.error("[api/ext/v1/filings/[id]/documents/[docId]]", err);
    return extError(request, "Something went wrong.", 500);
  }
}
