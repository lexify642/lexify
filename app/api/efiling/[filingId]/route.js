import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff, requireManager } from "@/lib/auth/requireStaff";
import { updateFilingSchema } from "@/lib/efiling/schemas";
import { normalizePack } from "@/lib/efiling/pack";
import { loadFilingBundle, recordStatus, insertAudit } from "@/lib/efiling/repo";
import { efilingError, isUuid, loadFilingRow, readJson, syncMatterFromFiling } from "@/lib/efiling/http";

export async function GET(request, { params }) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { filingId } = await params;
  if (!isUuid(filingId)) return jsonError("Filing not found.", 404);
  try {
    const bundle = await loadFilingBundle(auth.supabase, filingId);
    if (!bundle) return jsonError("Filing not found.", 404);
    delete bundle.matterRow;
    return jsonOk(bundle);
  } catch (err) {
    return efilingError(err, "api/efiling/[id] GET", "Something went wrong while loading this filing.");
  }
}

export async function PATCH(request, { params }) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { supabase, user, profile } = auth;
  const { filingId } = await params;

  const parsed = updateFilingSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError("Invalid filing update.", 400, parsed.error.flatten());
  const input = parsed.data;

  try {
    const row = await loadFilingRow(supabase, filingId);
    if (!row) return jsonError("Filing not found.", 404);

    const update = { updated_by: user.id };
    if (input.title !== undefined) update.title = input.title || null;
    if (input.portal !== undefined) update.portal = input.portal;
    if (input.filingSide !== undefined) update.filing_side = input.filingSide;
    if (input.pack !== undefined) {
      const pack = normalizePack(input.pack);
      update.filing_pack = pack;
      update.court_establishment = pack.court.establishment || null;
      update.case_type = pack.case.caseType || null;
    }
    if (input.notes !== undefined) update.notes = input.notes || null;
    if (input.deficitFeeAmount !== undefined) {
      const n = input.deficitFeeAmount === null || input.deficitFeeAmount === "" ? null : Number(input.deficitFeeAmount);
      if (n !== null && (!Number.isFinite(n) || n < 0)) return jsonError("Deficit fee must be a positive number.", 400);
      update.deficit_fee_amount = n;
    }
    if (input.deficitFeeDue !== undefined) update.deficit_fee_due = input.deficitFeeDue || null;
    if (input.defectDueDate !== undefined) update.defect_due_date = input.defectDueDate || null;

    const newNo = input.efilingNo !== undefined ? (input.efilingNo || "").trim() : undefined;
    if (newNo !== undefined) update.efiling_no = newNo || null;

    const { error } = await supabase.from("efiling_filings").update(update).eq("id", filingId);
    if (error) throw error;

    let matterChanged = [];
    if (newNo && newNo !== row.efiling_no) {
      await recordStatus(supabase, row, { note: `E-filing number recorded: ${newNo}`, profile });
      matterChanged = await syncMatterFromFiling(supabase, row.matter_id, { filingNumber: newNo });
    }

    const bundle = await loadFilingBundle(supabase, filingId);
    delete bundle.matterRow;
    return jsonOk({ ...bundle, matterChanged });
  } catch (err) {
    return efilingError(err, "api/efiling/[id] PATCH", "Something went wrong while saving this filing.");
  }
}

export async function DELETE(request, { params }) {
  const auth = await requireManager();
  if (!auth.ok) return auth.response;
  const { supabase, profile } = auth;
  const { filingId } = await params;
  try {
    const row = await loadFilingRow(supabase, filingId);
    if (!row) return jsonError("Filing not found.", 404);
    const { error } = await supabase.from("efiling_filings").delete().eq("id", filingId);
    if (error) throw error;
    await insertAudit(supabase, { profile, action: "efiling.delete", entityId: filingId, summary: "E-filing record deleted (documents kept in the Document Library)" });
    return jsonOk({ id: filingId });
  } catch (err) {
    return efilingError(err, "api/efiling/[id] DELETE", "Something went wrong while deleting this filing.");
  }
}
