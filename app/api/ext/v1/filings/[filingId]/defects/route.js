import { preflight } from "@/lib/efiling/cors";
import { extJson, extError, requireExtension } from "@/lib/efiling/extAuth";
import { defectCreateSchema } from "@/lib/efiling/schemas";
import { recordStatus } from "@/lib/efiling/repo";
import { isUuid, loadFilingRow } from "@/lib/efiling/http";

export const OPTIONS = preflight;

// POST { items: [{ description, portalRef? }] } — defects the advocate
// captured from the portal's defect page (they review the list in the side
// panel before sending). Duplicates of open defects are skipped.
export async function POST(request, { params }) {
  const auth = await requireExtension(request);
  if (!auth.ok) return auth.response;
  const { admin, profile } = auth;
  const { filingId } = await params;
  if (!isUuid(filingId)) return extError(request, "Filing not found.", 404);

  const parsed = defectCreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return extError(request, "No defects to save.", 400);

  try {
    const row = await loadFilingRow(admin, filingId);
    if (!row) return extError(request, "Filing not found.", 404);
    const { data: existing, error } = await admin.from("efiling_defects").select("description").eq("filing_id", filingId).eq("status", "open");
    if (error) throw error;
    const seen = new Set((existing || []).map((d) => d.description.trim().toLowerCase()));
    const fresh = parsed.data.items.filter((d) => !seen.has(d.description.trim().toLowerCase()));
    if (fresh.length) {
      const { error: insErr } = await admin.from("efiling_defects").insert(
        fresh.map((d) => ({
          filing_id: filingId,
          description: d.description,
          portal_ref: d.portalRef || null,
          source: "extension",
          created_by: profile.id,
        }))
      );
      if (insErr) throw insErr;
    }
    await recordStatus(admin, row, {
      status: row.status === "defective" ? null : "defective",
      source: "extension",
      note: `${fresh.length} defect(s) captured from the portal`,
      profile,
    });
    return extJson(request, { added: fresh.length, skipped: parsed.data.items.length - fresh.length });
  } catch (err) {
    console.error("[api/ext/v1/filings/[id]/defects]", err);
    return extError(request, "Something went wrong.", 500);
  }
}
