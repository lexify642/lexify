// Turns a lawyer's question into database searches without needing AI. Pure functions.

const STOP = new Set(`a an and any are as at be been being but by can could did do does for from had has have he her his how i if in into is it its
may me must my no not of on or our shall she should so such than that the their them then there these they this those to under upon us was we were what when where
whether which while who whom why will with within would you your please tell explain give find show need want case cases law legal india indian court courts
supreme high judgment judgments section sections act article client person someone made make makes get using use used also about after before between`.split(/\s+/));

export function keywords(question, max = 8) {
  const seen = new Set();
  for (const w of String(question || "").toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []) {
    const t = w.replace(/['’]s$/, "");
    if (t.length > 2 && !STOP.has(t) && !/^\d{1,2}$/.test(t)) seen.add(t);
  }
  return [...seen].slice(0, max);
}

const ACT = String.raw`(?:the\s+)?([A-Z][A-Za-z&,()' -]*?(?:Act|Code|Sanhita|Adhiniyam|Constitution)|[A-Z][A-Za-z]{1,9}(?:\s+Act)?)`;
/** "section 34 of the Arbitration Act" → [{ number: "34", act: "Arbitration Act" }] */
export function sectionRefs(question) {
  const out = [];
  const q = String(question || "");
  const add = (kind, number, act) => {
    const n = number.toUpperCase();
    const a = /^art/i.test(kind) ? "COI" : act?.trim();
    if (a && !out.some((x) => x.number === n && x.act === a)) out.push({ number: n, act: a });
  };
  for (const m of q.matchAll(new RegExp(String.raw`\b([Ss]ections?|[Ss]ec\.?|[Ss]s?\.|[Aa]rticles?|[Aa]rt\.?)\s*(\d{1,4}[A-Z]{0,2})(?:\s*\([\w]+\))*(?:\s*(?:of|,)?\s*${ACT})?`, "g"))) add(m[1], m[2], m[3]);
  for (const m of q.matchAll(/\b(\d{1,4}[A-Z]{0,2})\s+(IPC|BNS|BNSS|BSA|CrPC|CPC|NI Act|IEA)\b/g)) add("s", m[1], m[2]);
  return out.slice(0, 6);
}

export const orQuery = (words) => words.map((w) => (/\s/.test(w) ? `"${w}"` : w)).join(" or ");

/** Searches from narrow to wide. */
export function plainSearches(question) {
  const k = keywords(question);
  if (!k.length) return [];
  const out = [k.join(" ")];
  if (k.length > 3) out.push(k.slice(0, 3).join(" "), k.slice(-3).join(" "));
  if (k.length > 1) out.push(orQuery(k));
  return [...new Set(out)];
}
