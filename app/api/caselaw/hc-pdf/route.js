import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { courtByCode } from "@/lib/caselaw/courts";
import { hcPdfPath } from "@/lib/caselaw/match";
import { HC_BUCKET } from "@/lib/caselaw/hc";

// Opens the official PDF of a High Court judgment, after checking that it exists.
export async function GET(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const p = new URL(request.url).searchParams;
  const path = hcPdfPath({ year: p.get("year"), court: p.get("court"), bench: p.get("bench"), file: p.get("file") });
  if (!path || !courtByCode(p.get("court"))) return jsonError("That judgment link is not valid.", 400);
  const url = HC_BUCKET + path;
  const head = await fetch(url, { method: "HEAD", cache: "no-store" }).catch(() => null);
  if (!head) return jsonError("The court records service did not answer. Please try again.", 502);
  if (!head.ok) return jsonError("The PDF of this judgment is not in the open court records. Use the CNR number on the eCourts website instead.", 404);
  return NextResponse.redirect(url);
}
