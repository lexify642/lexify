import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { defectCreateSchema } from "@/lib/efiling/schemas";
import { loadFilingBundle, recordStatus } from "@/lib/efiling/repo";
import { efilingError, loadFilingRow, readJson } from "@/lib/efiling/http";

// POST { items: [{ description, portalRef? }] } — records scrutiny defects
// and moves the filing to "defective".
export async function POST(request, { params }) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { supabase, user, profile } = auth;
  const { filingId } = await params;

  const parsed = defectCreateSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError("Invalid defects.", 400, parsed.error.flatten());

  try {
    const row = await loadFilingRow(supabase, filingId);
    if (!row) return jsonError("Filing not found.", 404);
    const { error } = await supabase.from("efiling_defects").insert(
      parsed.data.items.map((d) => ({
        filing_id: filingId,
        description: d.description,
        portal_ref: d.portalRef || null,
        source: "manual",
        created_by: user.id,
      }))
    );
    if (error) throw error;
    await recordStatus(supabase, row, {
      status: row.status === "defective" ? null : "defective",
      note: `${parsed.data.items.length} defect(s) recorded`,
      profile,
    });
    const bundle = await loadFilingBundle(supabase, filingId);
    delete bundle.matterRow;
    return jsonOk(bundle);
  } catch (err) {
    return efilingError(err, "api/efiling/[id]/defects", "Something went wrong while saving defects.");
  }
}
