import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { registerSchema } from "@/lib/efiling/schemas";
import { loadFilingBundle, recordStatus, insertAudit } from "@/lib/efiling/repo";
import { efilingError, loadFilingRow, readJson, syncMatterFromFiling } from "@/lib/efiling/http";

// POST { cnr, registrationNo?, registeredOn?, updateMatter } — the CNR
// handoff. Marks the filing registered and (optionally) copies CNR /
// registration number / date onto the matter, filling blanks only, so the
// matter's normal hearing/case tracking takes over from here.
export async function POST(request, { params }) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { supabase, profile } = auth;
  const { filingId } = await params;

  const parsed = registerSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError("Invalid registration details.", 400, parsed.error.flatten());
  const input = parsed.data;
  // CNR: 16 characters — 4-letter establishment code + 12 digits. A value
  // that doesn't fit is still saved (portals change), but flagged back.
  const cnr = input.cnr.toUpperCase().replace(/\s+/g, "");

  try {
    const row = await loadFilingRow(supabase, filingId);
    if (!row) return jsonError("Filing not found.", 404);

    await recordStatus(supabase, row, {
      status: "registered",
      note: `Registered · CNR ${cnr}${input.registrationNo ? ` · ${input.registrationNo}` : ""}`,
      profile,
      patch: { cnr, registration_no: input.registrationNo || null, registered_on: input.registeredOn || null },
    });

    let matterChanged = [];
    if (input.updateMatter) {
      matterChanged = await syncMatterFromFiling(supabase, row.matter_id, {
        filingNumber: row.efiling_no,
        cnr,
        registrationNo: input.registrationNo || null,
        registeredOn: input.registeredOn || null,
      });
    }
    await insertAudit(supabase, { profile, action: "efiling.registered", entityId: filingId, summary: `Registered with CNR ${cnr}` });

    const bundle = await loadFilingBundle(supabase, filingId);
    delete bundle.matterRow;
    return jsonOk({ ...bundle, matterChanged, cnrLooksValid: /^[A-Z]{4}\d{12}$/.test(cnr) });
  } catch (err) {
    return efilingError(err, "api/efiling/[id]/register", "Something went wrong while recording registration.");
  }
}
