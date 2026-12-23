import { COMMON_ITEMS, TYPES } from "./rules.js";

const sentenceAround = (text, i) => {
  const a = Math.max(text.lastIndexOf(".", i - 1), text.lastIndexOf("\n", i - 1)) + 1;
  let b = text.slice(i).search(/\.\s|\n/); b = b < 0 ? text.length : i + b + 1;
  return text.slice(a, Math.min(b, a + 320)).replace(/\s+/g, " ").trim();
};

export function detectType(text) {
  const head = text.slice(0, 1500);
  const best = TYPES.map((t) => ({ t, n: (head.match(new RegExp(t.detect.source, "gi")) || []).length * 3 + Math.min(6, (text.match(new RegExp(t.detect.source, "gi")) || []).length) })).sort((a, b) => b.n - a.n)[0];
  return best.n >= 3 ? best.t.key : "";
}

export const isMostlyEnglish = (text) => {
  const latin = (text.match(/[A-Za-z]/g) || []).length, other = (text.match(/[\u0900-\u0D7F]/g) || []).length;
  return latin > other;
};

/** Wording that causes trouble in Indian contracts, whatever the type. */
function risks(text, type) {
  const out = [];
  const add = (level, label, why, at, link) => out.push({ level, label, why, quote: at >= 0 ? sentenceAround(text, at) : null, ...link });
  const find = (re) => text.search(re);

  const blank = text.match(/_{4,}|\.{8,}|\[\s*(?:●|•|\*|x+|insert[^\]]*|name|date|amount|address)?\s*\]|\bxxxx+\b/gi);
  if (blank) add("miss", `${blank.length} blank${blank.length > 1 ? "s" : ""} still to fill`, "Every blank must be completed or struck out before signing.", find(/_{4,}|\.{8,}|\[\s*(?:●|•|\*|x+|insert[^\]]*|name|date|amount|address)?\s*\]|\bxxxx+\b/i));

  const arb = find(/\barbitrat(?:ion|or)/i);
  if (arb >= 0 && type !== "will") {
    const a = text.slice(Math.max(0, arb - 200));
    if (!/\bseat\b/i.test(text)) add("miss", "Arbitration seat not named", /\bvenue\b|\bplace of arbitration|held (?:at|in)/i.test(a) ? "Only a venue or place is given. Write “the seat of arbitration shall be …” so the supervising court is certain." : "Write “the seat of arbitration shall be …” so the supervising court is certain.", arb, { caseId: "2019INSC1349", caseName: "BGS SGS Soma v. NHPC" });
    if (!/sole arbitrator|three arbitrators|\b(?:one|1|3)\s*(?:\(\w+\)\s*)?arbitrators?|number of arbitrators|panel of/i.test(text)) add("warn", "Number of arbitrators not stated", "The Act then provides for a sole arbitrator (section 10). Say what you want.", arb);
    const even = find(/\b(?:two|2|four|4)\s*(?:\(\w+\)\s*)?arbitrators\b(?!\s+(?:so|shall (?:appoint|nominate)|appoint))/i);
    if (even >= 0) add("warn", "Even number of arbitrators", "The number of arbitrators cannot be even (section 10).", even);
    const uni = find(/arbitrator[^.]{0,80}(?:appointed|nominated)\s+(?:solely\s+)?by\s+(?:the\s+)?(?:company|lender|lessor|licensor|employer|bank|managing director|chairman|owner|landlord|first party)\b/i);
    if (uni >= 0) add("miss", "One side appoints the arbitrator", "A sole arbitrator chosen by one party alone is open to challenge.", uni, { caseId: "2019INSC1285", caseName: "Perkins Eastman v. HSCC" });
    const may = find(/disputes?[^.]{0,120}\bmay be (?:referred|submitted|settled)[^.]{0,40}arbitrat/i);
    if (may >= 0) add("warn", "Arbitration looks optional", "“May be referred” can be read as no binding agreement. Use “shall”.", may);
  }
  const nc = find(/non-?compet|not (?:directly or indirectly )?(?:engage|carry on|compete)[^.]{0,120}(?:compet|similar|business)/i);
  if (nc >= 0 && ["employment", "nda", "service", "sha", ""].includes(type)) {
    const after = /(?:after|following|post)[- ]?(?:the )?(?:terminat|expir|cessation|resign|employment)/i.test(text.slice(Math.max(0, nc - 250), nc + 450));
    add("warn", after ? "Non-compete after the contract ends" : "Non-compete clause", "A restraint on trade is void to that extent under section 27 of the Contract Act, except on a sale of goodwill. Rely on confidentiality and non-solicitation instead.", nc, { sectionId: "CEN-1872-9:S27" });
  }
  if (type === "poa") {
    const sale = find(/(?:to )?(?:sell|convey|transfer|gift|mortgage)\b[^.]{0,120}(?:property|land|flat|plot|premises)/i);
    if (sale >= 0) add("warn", "Power to sell property", "A power of attorney does not itself pass title. A registered sale deed is still needed.", sale, { caseId: "2011INSC739", caseName: "Suraj Lamp v. State of Haryana" });
  }
  const personal = find(/personal data|aadhaar|\bpan\b(?: card| number| no)|biometric|health records?/i);
  if (personal >= 0 && !["sale", "will", "poa"].includes(type) && !/digital personal data protection|\bdpdp\b/i.test(text)) add("warn", "Personal data, but no data protection clause", "Add duties on notice, consent, security and breach under the Digital Personal Data Protection Act, 2023. Check which provisions are in force.", personal);
  const old = find(/Indian Penal Code|Code of Criminal Procedure|Indian Evidence Act|Companies Act,? 1956|Arbitration Act,? 1940/i);
  if (old >= 0) add("warn", "Refers to a repealed law", "Update the reference, unless it is about events before the change.", old);
  if (type === "employment") {
    const mixed = /independent contractor/i.test(text) && /provident fund|\bepf\b|working hours|casual leave|gratuity/i.test(text);
    if (mixed) add("warn", "Contractor or employee?", "It calls the person an independent contractor but gives employee-style terms. A court looks at the substance.", find(/independent contractor/i));
  }
  const penal = find(/\bpenalty\b|liquidated damages/i);
  if (penal >= 0) add("info", "Penalty or liquidated damages", "The court awards reasonable compensation up to the stated amount (Contract Act, section 74), so show how the figure was reached.", penal, { sectionId: "CEN-1872-9:S74" });
  return out;
}

export function checkDraft(rawText, typeKey) {
  const text = String(rawText || "").replace(/\r/g, "");
  const type = TYPES.find((t) => t.key === typeKey);
  if (!type) return null;
  const all = [...type.items, ...type.common.map((k) => COMMON_ITEMS[k])];
  const found = [], missing = [];
  for (const it of all) {
    const at = text.search(it.re);
    if (at >= 0) found.push({ label: it.label, quote: sentenceAround(text, at) });
    else missing.push({ label: it.label, why: it.why, level: it.level === "must" ? "miss" : "warn" });
  }
  if (!/\bwitness|\bsigned\b|signature|in witness whereof/i.test(text) && type.key !== "arbitration") missing.push({ label: "Signature block", why: "Nothing shows where the parties sign.", level: "miss" });
  const order = { miss: 0, warn: 1, info: 2 };
  return {
    type: type.key, typeLabel: type.label, stamp: type.stamp, registration: type.registration, found,
    missing: missing.sort((a, b) => order[a.level] - order[b.level]),
    risks: risks(text, type.key).sort((a, b) => order[a.level] - order[b.level]),
  };
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MON = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";

/** Dated events in a document, oldest first. Indian order (day/month/year) for number dates. */
export function timeline(rawText) {
  const text = String(rawText || "").replace(/\r/g, "").replace(/(\d)\s*(?:st|nd|rd|th)\b/gi, "$1");
  const out = [], seen = new Set();
  const add = (y, m, d, at, shown) => {
    y = Number(y); m = Number(m); d = Number(d);
    if (y < 100) y += y > 40 ? 1900 : 2000;
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (y < 1850 || y > 2100 || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return;
    const date = dt.toISOString().slice(0, 10), event = dateSentence(text, at);
    const key = date + event.slice(0, 80);
    if (seen.has(key)) return;
    seen.add(key); out.push({ date, shown, event, at });
  };
  const mon = (s) => MONTHS.findIndex((x) => x.startsWith(s.toLowerCase().slice(0, 3))) + 1;
  for (const m of text.matchAll(/(?<![\d/.-])(\d{1,2})\s?([/.-])\s?(\d{1,2})\s?\2\s?(\d{4}|\d{2})(?![\d/-])/g)) add(m[4], m[3], m[1], m.index, m[0]);
  for (const m of text.matchAll(/(?<![\d/.-])(\d{4})-(\d{2})-(\d{2})(?!\d)/g)) add(m[1], m[2], m[3], m.index, m[0]);
  for (const m of text.matchAll(new RegExp(`\\b(\\d{1,2})\\s*(?:day of\\s+)?${MON}\\b\\.?,?\\s*(\\d{4})`, "gi"))) add(m[3], mon(m[2]), m[1], m.index, m[0]);
  for (const m of text.matchAll(new RegExp(`\\b${MON}\\b\\.?\\s+(\\d{1,2}),?\\s+(\\d{4})`, "gi"))) add(m[3], mon(m[1]), m[2], m.index, m[0]);
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at).map(({ at, ...e }) => e);
}

function dateSentence(text, i) {
  // Full stops inside dates and short forms (No., Rs., Dr.) do not end a sentence.
  const isEnd = (k) => text[k] === "\n" ? text[k + 1] === "\n" || k === 0 : text[k] === "." && /\s/.test(text[k + 1] || " ") && !/(?:\b(?:No|Rs|Dr|Mr|Mrs|Ms|Smt|Shri|Sh|vs?|Ltd|Pvt|Adv|dt|Sec|Art|St)|\b[A-Z])$/i.test(text.slice(Math.max(0, k - 5), k)) && !/\d$/.test(text.slice(0, k));
  let a = i, b = i;
  while (a > 0 && i - a < 260 && !isEnd(a - 1)) a--;
  while (b < text.length && b - i < 260 && !isEnd(b)) b++;
  return text.slice(a, b + 1).replace(/\s+/g, " ").replace(/^\W+/, "").trim();
}
