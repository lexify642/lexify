import { preflight } from "@/lib/efiling/cors";
import { extJson, extError, requireExtension } from "@/lib/efiling/extAuth";
import { listFilings } from "@/lib/efiling/repo";

export const OPTIONS = preflight;

// GET ?q=&all=1 → filings for the side panel's matter picker (open ones by default).
export async function GET(request) {
  const auth = await requireExtension(request);
  if (!auth.ok) return auth.response;
  const sp = new URL(request.url).searchParams;
  try {
    const list = await listFilings(auth.admin, { openOnly: sp.get("all") !== "1", search: sp.get("q") || "" });
    return extJson(
      request,
      list.slice(0, 100).map((f) => ({
        id: f.id,
        title: f.title,
        status: f.status,
        statusLabel: f.statusLabel,
        efilingNo: f.efilingNo,
        portal: f.portal,
        caseNo: f.matter?.caseNo || "",
        parties: f.matter?.parties || "",
        court: f.courtEstablishment || f.matter?.court || "",
        updatedAt: f.updatedAt,
        reminders: f.reminders.slice(0, 2),
      }))
    );
  } catch (err) {
    console.error("[api/ext/v1/filings]", err);
    return extError(request, err?.code === "42P01" ? "E-filing tables are missing on the server." : "Something went wrong.", 500);
  }
}
