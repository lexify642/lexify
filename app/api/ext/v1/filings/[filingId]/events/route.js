import { preflight } from "@/lib/efiling/cors";
import { extJson, extError, requireExtension } from "@/lib/efiling/extAuth";
import { extEventSchema } from "@/lib/efiling/schemas";
import { recordStatus } from "@/lib/efiling/repo";
import { isUuid, loadFilingRow, syncMatterFromFiling } from "@/lib/efiling/http";

export const OPTIONS = preflight;

// POST { kind, status?, efilingNo?, note?, documentIds?, pageKey? }
//   opened_portal → status in_progress (from draft/ready)
//   filled        → note only
//   attached      → marks documents attached
//   submitted     → advocate answered "Yes, I clicked Final Submit": status
//                   submitted + e-filing number (advocate-confirmed)
//   status        → explicit status (e.g. "refiled" after re-uploading cures)
export async function POST(request, { params }) {
  const auth = await requireExtension(request);
  if (!auth.ok) return auth.response;
  const { admin, profile } = auth;
  const { filingId } = await params;
  if (!isUuid(filingId)) return extError(request, "Filing not found.", 404);

  const parsed = extEventSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return extError(request, "Invalid event.", 400);
  const ev = parsed.data;

  try {
    const row = await loadFilingRow(admin, filingId);
    if (!row) return extError(request, "Filing not found.", 404);
    let matterChanged = [];

    switch (ev.kind) {
      case "opened_portal":
        if (["draft", "ready"].includes(row.status)) {
          await recordStatus(admin, row, { status: "in_progress", source: "extension", note: "Filing started on the portal with the extension", profile });
        }
        break;
      case "filled":
        await recordStatus(admin, row, { source: "extension", note: ev.note || `Filled portal page${ev.pageKey ? ` “${ev.pageKey}”` : ""}`, profile });
        break;
      case "attached": {
        const ids = ev.documentIds || [];
        if (ids.length) {
          const { error } = await admin
            .from("efiling_documents")
            .update({ attach_state: "attached", attached_at: new Date().toISOString() })
            .eq("filing_id", filingId)
            .in("id", ids);
          if (error) throw error;
        }
        await recordStatus(admin, row, { source: "extension", note: ev.note || `Attached ${ids.length} document(s) on the portal`, profile });
        break;
      }
      case "submitted": {
        const no = (ev.efilingNo || "").trim();
        if (!no) return extError(request, "Enter the e-filing number from the acknowledgement.", 400);
        const { error } = await admin.from("efiling_filings").update({ efiling_no: no }).eq("id", filingId);
        if (error) {
          if (error.code === "23505") return extError(request, "That e-filing number is already saved on another filing.", 409);
          throw error;
        }
        await admin
          .from("efiling_documents")
          .update({ attach_state: "confirmed" })
          .eq("filing_id", filingId)
          .eq("attach_state", "attached");
        await recordStatus(admin, row, {
          status: ["defective", "deficit_court_fee"].includes(row.status) ? "refiled" : "submitted",
          source: "extension",
          note: `Advocate confirmed Final Submit · e-filing no. ${no}${ev.note ? ` · ${ev.note}` : ""}`,
          profile,
        });
        matterChanged = await syncMatterFromFiling(admin, row.matter_id, { filingNumber: no });
        break;
      }
      case "status":
        if (!ev.status) return extError(request, "Status is required.", 400);
        if (ev.status === "registered") return extError(request, "Mark registration in Lexifyi so the CNR is captured.", 400);
        await recordStatus(admin, row, { status: ev.status, source: "extension", note: ev.note || null, profile });
        break;
      default:
        return extError(request, "Unknown event.", 400);
    }
    return extJson(request, { ok: true, matterChanged });
  } catch (err) {
    console.error("[api/ext/v1/filings/[id]/events]", err);
    return extError(request, "Something went wrong.", 500);
  }
}
