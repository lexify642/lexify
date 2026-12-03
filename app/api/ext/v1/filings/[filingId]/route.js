import { preflight } from "@/lib/efiling/cors";
import { extJson, extError, requireExtension } from "@/lib/efiling/extAuth";
import { loadFilingBundle } from "@/lib/efiling/repo";
import { buildFillValues } from "@/lib/efiling/pack";
import { isUuid } from "@/lib/efiling/http";

export const OPTIONS = preflight;

// GET → everything the side panel needs for one filing: summary, the
// flattened fill values, the document list (no file URLs — those are
// fetched one at a time, just before attaching), checklist and defects.
export async function GET(request, { params }) {
  const auth = await requireExtension(request);
  if (!auth.ok) return auth.response;
  const { filingId } = await params;
  if (!isUuid(filingId)) return extError(request, "Filing not found.", 404);
  try {
    const bundle = await loadFilingBundle(auth.admin, filingId, { signUrls: false });
    if (!bundle) return extError(request, "Filing not found.", 404);
    const { filing } = bundle;
    return extJson(request, {
      filing: {
        id: filing.id,
        title: filing.title,
        portal: filing.portal,
        status: filing.status,
        statusLabel: filing.statusLabel,
        efilingNo: filing.efilingNo,
        caseNo: filing.matter?.caseNo || "",
        parties: filing.matter?.parties || "",
        court: filing.pack.court.establishment || filing.matter?.court || "",
        caseType: filing.pack.case.caseType,
        filingSide: filing.filingSide,
        counts: {
          petitioner: filing.pack.petitioners.length,
          respondent: filing.pack.respondents.length,
          act: filing.pack.acts.length,
        },
        partyNames: {
          petitioner: filing.pack.petitioners.map((p) => p.name),
          respondent: filing.pack.respondents.map((p) => p.name),
        },
        actNames: filing.pack.acts.map((a) => [a.act, a.section].filter(Boolean).join(" § ")),
      },
      values: buildFillValues(filing.pack),
      documents: bundle.documents.map((d) => ({
        id: d.id,
        docGroup: d.docGroup,
        label: d.label || d.name,
        name: d.name,
        size: d.size,
        mimeCategory: d.mimeCategory,
        attachState: d.attachState,
        defectId: d.defectId,
      })),
      checklist: bundle.checklist,
      defects: bundle.defects,
      reminders: bundle.reminders,
      hasAck: Boolean(bundle.ack),
    });
  } catch (err) {
    console.error("[api/ext/v1/filings/[id]]", err);
    return extError(request, "Something went wrong.", 500);
  }
}
