import { readFile } from "node:fs/promises";
import path from "node:path";
import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { completeJson, aiConfigured } from "@/lib/ai/complete";

export const maxDuration = 60;

// Optional: drafts the Title Investigation Report with the configured AI provider, following the
// open-source Title Investigation Report skill (skills/wolfgang-rush/…, MIT) and its Maharashtra
// settings. Only the advocate-confirmed title-search facts are sent — never the uploaded files.
// The rule-based report (lib/titleSearch/tir.js) stays the default; this is a re-wording aid.
const SKILL = "skills/wolfgang-rush/indian-property-drafting/skills/title-investigation-report-draft/SKILL.md";
const STATE = "skills/wolfgang-rush/indian-property-drafting/state-config/exemplars/maharashtra.md";

let cache = null;
async function skillText() {
  if (cache) return cache;
  const root = process.cwd();
  const [a, b] = await Promise.all([readFile(path.join(root, SKILL), "utf8"), readFile(path.join(root, STATE), "utf8")]);
  cache = { skill: a.slice(0, 16000), state: b.slice(0, 8000) };
  return cache;
}

export async function POST(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  if (!aiConfigured()) return jsonOk({ configured: false });
  const body = await request.json().catch(() => null);
  if (!body?.facts || !body?.baseline) return jsonError("Missing facts.", 400);
  const facts = JSON.stringify(body.facts).slice(0, 30000);
  const baseline = String(body.baseline).slice(0, 30000);

  let s;
  try {
    s = await skillText();
  } catch {
    return jsonError("The report skill files are missing on the server.", 500);
  }

  const prompt = `You are assisting an Indian advocate in Maharashtra with a Title Investigation Report.
Follow this skill (structure, discipline, risk-flag classes) — it is an instruction document, not facts:
<skill>
${s.skill}
</skill>
<state_settings>
${s.state}
</state_settings>

STRICT RULES:
- Use ONLY the facts below. Do not invent names, dates, document numbers, amounts, case names or section numbers.
- Keep every risk flag and its citation exactly as given; you may reword the explanation, not the legal reference.
- Where a fact is missing, write "— (to be furnished)".
- Keep the opinion class given in the facts (opinionClass). Do not upgrade it.
- Keep the first line "DRAFT — NOT YET APPROVED…" if it appears in the baseline.
- Plain text. Headings in CAPITALS, numbered 1 to 15 as in the baseline.

FACTS (JSON):
${facts}

BASELINE REPORT (improve its wording and completeness, keep all its facts):
"""${baseline}"""

Return JSON: {"report": "<full report text>"}`;
  try {
    const out = await completeJson(prompt, { maxTokens: 6000 });
    const report = String(out?.report || "").trim();
    if (report.length < 400) return jsonError("The AI returned an incomplete report. The rule-based draft is kept.", 502);
    return jsonOk({ configured: true, report });
  } catch (err) {
    console.error("[api/title-search/tir-ai]", err?.message);
    return jsonError("AI drafting failed. The rule-based draft is kept.", 502);
  }
}
