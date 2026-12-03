import { preflight } from "@/lib/efiling/cors";
import { extJson, extError, requireExtension } from "@/lib/efiling/extAuth";
import { BUCKET, recordStatus } from "@/lib/efiling/repo";
import { isUuid, loadFilingRow } from "@/lib/efiling/http";

export const OPTIONS = preflight;

// Serverless request bodies are capped (~4.5 MB on Vercel). Acknowledgement
// PDFs are small; anything bigger can be uploaded from the Lexifyi page.
const MAX_ACK_BYTES = 4 * 1024 * 1024;

// POST multipart { file } — saves the acknowledgement PDF the advocate
// downloaded from the portal into the Document Library (linked to the
// matter) and onto the filing.
export async function POST(request, { params }) {
  const auth = await requireExtension(request);
  if (!auth.ok) return auth.response;
  const { admin, profile } = auth;
  const { filingId } = await params;
  if (!isUuid(filingId)) return extError(request, "Filing not found.", 404);

  try {
    const row = await loadFilingRow(admin, filingId);
    if (!row) return extError(request, "Filing not found.", 404);

    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!file || typeof file === "string") return extError(request, "Choose the acknowledgement PDF.", 400);
    if (file.size > MAX_ACK_BYTES) return extError(request, "That file is over 4 MB — upload it from the Filing Assistant page in Lexifyi instead.", 400);
    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name || "");
    if (!isPdf) return extError(request, "The acknowledgement must be a PDF.", 400);

    const id = crypto.randomUUID();
    const safeName = (file.name || "acknowledgement.pdf").replace(/[^a-zA-Z0-9.\-_ ]/g, "_").slice(0, 200);
    const storagePath = `${profile.id}/${id}-${safeName}`;
    const { error: upErr } = await admin.storage.from(BUCKET).upload(storagePath, file, { contentType: "application/pdf", upsert: false });
    if (upErr) throw upErr;

    const { error: insErr } = await admin.from("attachments").insert({
      id,
      name: file.name || "acknowledgement.pdf",
      mime_category: "pdf",
      size: file.size,
      storage_path: storagePath,
      uploaded_by: profile.id,
      uploaded_by_name: profile.full_name || profile.email,
      category: "E-filing acknowledgement",
      description: row.efiling_no ? `Acknowledgement for e-filing no. ${row.efiling_no}` : "E-filing acknowledgement",
      tags: ["efiling", "acknowledgement"],
      linked_matter_id: row.matter_id,
    });
    if (insErr) {
      await admin.storage.from(BUCKET).remove([storagePath]);
      throw insErr;
    }
    const { error: fErr } = await admin.from("efiling_filings").update({ ack_attachment_id: id }).eq("id", filingId);
    if (fErr) throw fErr;
    await recordStatus(admin, row, { source: "extension", note: `Acknowledgement saved: ${file.name || "acknowledgement.pdf"}`, profile });
    return extJson(request, { attachmentId: id });
  } catch (err) {
    console.error("[api/ext/v1/filings/[id]/ack]", err);
    return extError(request, "Something went wrong while saving the acknowledgement.", 500);
  }
}
