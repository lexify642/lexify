import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { runHealthCheck } from "@/lib/caseHealth";

export const maxDuration = 60;

// Runs the case health check and saves it in the matter's briefcase.
export async function POST(_request, { params }) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { displayNo } = await params;
  const caseNo = decodeURIComponent(displayNo);
  try {
    const report = await runHealthCheck(auth.supabase, caseNo);
    if (!report) return jsonError("Matter not found.", 404);
    const { data: m } = await auth.supabase.from("matters").select("id").eq("display_no", caseNo).maybeSingle();
    if (m) {
      await auth.supabase.from("matter_records").insert({
        matter_id: m.id, kind: "health_check", title: `Health check — ${report.score}%`, data: report,
        created_by: auth.user.id, created_by_name: auth.profile.full_name || auth.user.email,
      });
    }
    return jsonOk(report);
  } catch (err) {
    console.error("[api/matters/health]", err);
    return jsonError("The health check could not be completed.", 500);
  }
}
