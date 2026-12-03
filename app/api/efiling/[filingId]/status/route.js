import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { statusSchema } from "@/lib/efiling/schemas";
import { loadFilingBundle, recordStatus } from "@/lib/efiling/repo";
import { efilingError, loadFilingRow, readJson } from "@/lib/efiling/http";

// POST { status, note?, portalLabel? } — manual status change from Lexifyi.
// Moving to "ready" requires a clean checklist.
export async function POST(request, { params }) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { supabase, profile } = auth;
  const { filingId } = await params;

  const parsed = statusSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError("Invalid status.", 400, parsed.error.flatten());
  const { status, note, portalLabel } = parsed.data;

  try {
    const row = await loadFilingRow(supabase, filingId);
    if (!row) return jsonError("Filing not found.", 404);

    if (status === "ready") {
      const bundle = await loadFilingBundle(supabase, filingId, { signUrls: false });
      if (!bundle.checklist.ready) {
        return jsonError(`Fix the ${bundle.checklist.errors} checklist error(s) before marking this ready.`, 400);
      }
    }
    if (status === "registered") {
      return jsonError("Use “Mark registered” so the CNR is captured with it.", 400);
    }

    await recordStatus(supabase, row, { status, note: note || null, portalLabel: portalLabel || null, source: "manual", profile });
    const bundle = await loadFilingBundle(supabase, filingId);
    delete bundle.matterRow;
    return jsonOk(bundle);
  } catch (err) {
    return efilingError(err, "api/efiling/[id]/status", "Something went wrong while updating the status.");
  }
}
