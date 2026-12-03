import { preflight } from "@/lib/efiling/cors";
import { extJson, extError, requireExtension } from "@/lib/efiling/extAuth";

export const OPTIONS = preflight;

// GET → e-filing numbers Lexifyi is tracking (open filings only), so the
// side panel can pick just those rows off the portal's filing list.
export async function GET(request) {
  const auth = await requireExtension(request);
  if (!auth.ok) return auth.response;
  try {
    const { data, error } = await auth.admin
      .from("efiling_filings")
      .select("id, efiling_no, status")
      .not("efiling_no", "is", null)
      .not("status", "in", "(registered,rejected,withdrawn)");
    if (error) throw error;
    return extJson(
      request,
      (data || []).map((f) => ({ id: f.id, efilingNo: f.efiling_no, status: f.status }))
    );
  } catch (err) {
    console.error("[api/ext/v1/known]", err);
    return extError(request, "Something went wrong.", 500);
  }
}
