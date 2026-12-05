import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { loadTemplate } from "@/lib/templateBank";

export async function GET(_request, { params }) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { id } = await params;
  try {
    const t = await loadTemplate(auth.supabase, decodeURIComponent(id));
    if (!t) return jsonError("Template not found.", 404);
    return jsonOk(t);
  } catch (err) {
    console.error("[api/template-bank/id]", err?.message);
    return jsonError("Could not load the template.", 500);
  }
}
