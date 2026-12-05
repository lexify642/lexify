import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { completeJson, aiConfigured } from "@/lib/ai/complete";

export const maxDuration = 60;

const SHAPE = `{
 "type": "index2|satbara|propertyCard|ferfar|deed|cersai|court|other",
 "nature": "conveyance|gift|release|partition|will|poa|agreement|lease|exchange|mortgage|heirship|court|",
 "docNo": "", "sro": "", "date": "YYYY-MM-DD", "executedOn": "YYYY-MM-DD", "registeredOn": "YYYY-MM-DD",
 "registered": true, "consideration": null, "marketValue": null, "stampDuty": null,
 "from": ["executant names"], "to": ["claimant names"], "surveyNos": [""], "area": "", "village": "", "taluka": "", "district": "",
 "holders": ["7/12 occupant names"], "tenure": "", "tenureClass": null, "tenant": "", "otherRights": "", "mutations": [""],
 "encumbranceWords": [], "litigationWords": [], "tribalWords": [], "restrictionWords": [], "minorWords": [], "poaWords": [], "naWords": [],
 "found": null, "lenders": [], "caseNos": [], "pending": null
}`;

// Optional AI pass: structures text the browser already extracted. The file itself never reaches the server.
export async function POST(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  if (!aiConfigured()) return jsonOk({ configured: false });
  const body = await request.json().catch(() => null);
  const text = String(body?.text || "").slice(0, 20000);
  if (text.trim().length < 40) return jsonError("Not enough text to read.", 400);
  const prompt = `You are reading a Maharashtra land / property record for an advocate's title search. The text may be OCR of Marathi (Devanagari) and English, with errors.
Return ONLY JSON in this shape (omit nothing, use "" / [] / null when absent; keep names exactly as written, in the original script; dates as YYYY-MM-DD; amounts as numbers in rupees):
${SHAPE}
For Index-II (सूची क्र. २) map (1) nature, (2) consideration, (3) market value, (7) executants → from, (8) claimants → to, (9) executedOn, (10) registeredOn.
For 7/12 put occupants in holders, कुळ in tenant, इतर अधिकार text in otherRights, and copy matching words for bank/loan/बोजा into encumbranceWords, court/दावा into litigationWords, आदिवासी/36A into tribalWords, वर्ग-2/इनाम/वतन/शासकीय/नवीन शर्त into restrictionWords, अज्ञान/minor into minorWords, बिनशेती/NA into naWords.
Hint from the browser parser: type=${String(body?.hint || "").slice(0, 20)}.
TEXT:
"""${text}"""`;
  try {
    const fields = await completeJson(prompt);
    return jsonOk({ configured: true, fields });
  } catch (err) {
    console.error("[api/title-search/extract]", err?.message);
    return jsonError("AI reading failed. The rule-based reading is shown instead.", 502);
  }
}
