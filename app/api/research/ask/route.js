import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { ask } from "@/lib/research/ask";

export const maxDuration = 60;

export async function POST(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const question = String(body?.question || "").trim();
  if (question.length < 12) return jsonError("Please write the question in a full sentence.", 400);
  if (question.length > 3000) return jsonError("Please keep the question under 3,000 characters.", 400);
  try {
    return jsonOk(await ask(auth.supabase, question));
  } catch (err) {
    console.error("[api/research/ask]", err);
    return jsonError("The search could not be completed. Please try again.", 500);
  }
}
