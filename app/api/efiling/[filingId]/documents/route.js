import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { documentsSchema } from "@/lib/efiling/schemas";
import { loadFilingBundle } from "@/lib/efiling/repo";
import { efilingError, loadFilingRow, readJson } from "@/lib/efiling/http";

// PUT { documents: [{ attachmentId, docGroup, label?, required?, defectId? }] }
// Replaces the filing pack's document list (order = array order). Files
// themselves stay in the Document Library; only the links change.
export async function PUT(request, { params }) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { supabase } = auth;
  const { filingId } = await params;

  const parsed = documentsSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError("Invalid document list.", 400, parsed.error.flatten());
  const docs = parsed.data.documents;

  try {
    const row = await loadFilingRow(supabase, filingId);
    if (!row) return jsonError("Filing not found.", 404);

    if (docs.length) {
      const ids = [...new Set(docs.map((d) => d.attachmentId))];
      const { data: found, error } = await supabase.from("attachments").select("id").in("id", ids);
      if (error) throw error;
      if ((found || []).length !== ids.length) return jsonError("One or more files no longer exist in the Document Library.", 400);
    }

    // Keep attach state for files that stay in the pack.
    const { data: existing, error: exErr } = await supabase
      .from("efiling_documents")
      .select("attachment_id, attach_state, attached_at")
      .eq("filing_id", filingId);
    if (exErr) throw exErr;
    const prev = new Map((existing || []).map((e) => [e.attachment_id, e]));

    const { error: delErr } = await supabase.from("efiling_documents").delete().eq("filing_id", filingId);
    if (delErr) throw delErr;

    if (docs.length) {
      const rows = docs.map((d, i) => ({
        filing_id: filingId,
        attachment_id: d.attachmentId,
        doc_group: d.docGroup,
        label: d.label || null,
        required: Boolean(d.required),
        sort_order: i,
        defect_id: d.defectId || null,
        attach_state: prev.get(d.attachmentId)?.attach_state || "pending",
        attached_at: prev.get(d.attachmentId)?.attached_at || null,
      }));
      const { error: insErr } = await supabase.from("efiling_documents").insert(rows);
      if (insErr) throw insErr;
    }

    const bundle = await loadFilingBundle(supabase, filingId);
    delete bundle.matterRow;
    return jsonOk(bundle);
  } catch (err) {
    return efilingError(err, "api/efiling/[id]/documents", "Something went wrong while saving the filing pack.");
  }
}
