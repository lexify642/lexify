import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { defectUpdateSchema } from "@/lib/efiling/schemas";
import { loadFilingBundle } from "@/lib/efiling/repo";
import { efilingError, isUuid, loadFilingRow, readJson } from "@/lib/efiling/http";

export async function PATCH(request, { params }) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { supabase } = auth;
  const { filingId, defectId } = await params;
  if (!isUuid(defectId)) return jsonError("Defect not found.", 404);

  const parsed = defectUpdateSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError("Invalid defect update.", 400, parsed.error.flatten());
  const input = parsed.data;

  try {
    const row = await loadFilingRow(supabase, filingId);
    if (!row) return jsonError("Filing not found.", 404);
    const update = {};
    if (input.description) update.description = input.description;
    if (input.cureNote !== undefined) update.cure_note = input.cureNote || null;
    if (input.status) {
      update.status = input.status;
      update.cured_at = input.status === "open" ? null : new Date().toISOString();
    }
    const { data, error } = await supabase.from("efiling_defects").update(update).eq("id", defectId).eq("filing_id", filingId).select("id");
    if (error) throw error;
    if (!data?.length) return jsonError("Defect not found.", 404);
    const bundle = await loadFilingBundle(supabase, filingId);
    delete bundle.matterRow;
    return jsonOk(bundle);
  } catch (err) {
    return efilingError(err, "api/efiling/[id]/defects/[defectId]", "Something went wrong while updating the defect.");
  }
}
