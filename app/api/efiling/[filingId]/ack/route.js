import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { ackSchema } from "@/lib/efiling/schemas";
import { loadFilingBundle, recordStatus } from "@/lib/efiling/repo";
import { efilingError, loadFilingRow, readJson } from "@/lib/efiling/http";

// POST { attachmentId } — links an already-uploaded acknowledgement PDF
// (uploaded through /api/attachments with linkedCaseNo) to the filing.
export async function POST(request, { params }) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { supabase, profile } = auth;
  const { filingId } = await params;

  const parsed = ackSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError("Invalid acknowledgement.", 400, parsed.error.flatten());

  try {
    const row = await loadFilingRow(supabase, filingId);
    if (!row) return jsonError("Filing not found.", 404);
    const { data: att, error: aErr } = await supabase.from("attachments").select("id, name").eq("id", parsed.data.attachmentId).maybeSingle();
    if (aErr) throw aErr;
    if (!att) return jsonError("File not found.", 404);
    const { error } = await supabase.from("efiling_filings").update({ ack_attachment_id: att.id }).eq("id", filingId);
    if (error) throw error;
    await recordStatus(supabase, row, { note: `Acknowledgement saved: ${att.name}`, profile });
    const bundle = await loadFilingBundle(supabase, filingId);
    delete bundle.matterRow;
    return jsonOk(bundle);
  } catch (err) {
    return efilingError(err, "api/efiling/[id]/ack", "Something went wrong while saving the acknowledgement.");
  }
}
