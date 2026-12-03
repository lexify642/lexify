import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { analyse } from "@/lib/intelligence/engine";

export const maxDuration = 60;

export async function POST(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const facts = String(body?.facts || "").trim();
  if (facts.length < 30) return jsonError("Please describe the facts in a few sentences (at least 30 characters).", 400);
  if (facts.length > 12000) return jsonError("Facts are too long — keep them under 12,000 characters.", 400);
  const incidentDate = /^\d{4}-\d{2}-\d{2}$/.test(body?.incidentDate || "") ? body.incidentDate : null;
  const kinds = body?.kinds === "offence" ? ["offence"] : body?.kinds === "civil" ? ["civil"] : ["offence", "civil"];
  try {
    const report = await analyse(auth.supabase, {
      facts, incidentDate, kinds,
      location: String(body?.location || "").slice(0, 200),
      judge: String(body?.judge || "").slice(0, 120),
      side: ["complainant", "accused"].includes(body?.side) ? body.side : null,
    });
    return jsonOk(report);
  } catch (err) {
    console.error("[api/intelligence]", err);
    return jsonError("The analysis could not be completed. Please try again.", 500);
  }
}
