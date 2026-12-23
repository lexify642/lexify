// Pure matching helpers for High Court search (no network), kept apart so they can be tested.

/** 'arbitrator "public policy" -tax' → { all: [...], not: [...] } in lower case. */
export function parseQuery(q) {
  const all = [], not = [];
  for (const m of String(q || "").toLowerCase().matchAll(/(-?)(?:"([^"]+)"|([^\s"]+))/g)) {
    const term = (m[2] ?? m[3]).replace(/\s+/g, " ").trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}.)]+$/gu, "");
    if (!term || (!m[2] && ["and", "the", "of", "in", "vs", "v", "v.", "versus"].includes(term))) continue;
    (m[1] ? not : all).push(term);
  }
  return { all: [...new Set(all)].slice(0, 12), not: [...new Set(not)].slice(0, 6) };
}

const NONE = { all: false, score: 0 };
const isWord = (c) => c !== undefined && /[\p{L}\p{N}]/u.test(c);

/** True when `term` starts at a word boundary, so "rent" finds "rental" but not "current". */
export function hasTerm(text, term) {
  for (let i = text.indexOf(term); i >= 0; i = text.indexOf(term, i + 1)) {
    if (!isWord(text[i - 1]) || !isWord(term[0])) return true;
  }
  return false;
}

// Court records rarely say "arbitration" or "writ". The case number does: ARB.P., O.M.P., WP, BA.
const CASE_TYPES = [
  [/^arbitrat/, /^(?:c?arb|carap|o\.?\s?m\.?\s?p\b)/],
  [/^(?:bail|bails)$/, /^(?:bail|ba|aba|abail|cr\.?ba)\b/],
  [/^anticipatory/, /^(?:aba|abail)\b/],
  [/^writs?$/, /^(?:w\.?\s?p|c\.?w\.?p|o\.?w\.?p|writ)/],
  [/^contempt/, /^(?:cont|conp|ccp|coc[p]?\b)/],
  [/^revisions?$/, /^(?:.{0,5}rev|crr\b|c\.?r\.?p\b)/],
];
const typeMatches = (term, title) => CASE_TYPES.some(([word, code]) => word.test(term) && code.test(title));

/** How well a row fits: { all: every word found, score }. Score 0 = no match; more when words are in the case title. */
export function scoreRow(row, query, judge) {
  const title = (row.title || "").toLowerCase();
  const judgeText = (row.judge || "").toLowerCase();
  if (judge && !judge.toLowerCase().split(/\s+/).filter(Boolean).every((t) => hasTerm(judgeText, t))) return NONE;
  const body = `${title} ${(row.description || "").toLowerCase()} ${judgeText} ${(row.disposal_nature || "").toLowerCase()}`.replace(/\s+/g, " ");
  if (query.not.some((t) => hasTerm(body, t))) return NONE;
  let found = 0, score = 0;
  for (const t of query.all) {
    const ofType = typeMatches(t, title);
    if (!ofType && !hasTerm(body, t)) continue;
    found++;
    score += ofType || hasTerm(title, t) ? 3 : 1;
  }
  if (!query.all.length) return { all: true, score: 1 };
  return { all: found === query.all.length, score };
}

/** Split text into pieces so the page can highlight matches without raw HTML. */
export function highlight(text, terms) {
  const src = String(text || "");
  const esc = (terms || []).filter(Boolean).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!esc.length) return [{ t: src, on: false }];
  return src.split(new RegExp(`(${esc.join("|")})`, "gi")).filter(Boolean).map((t) => ({ t, on: esc.some((e) => new RegExp(`^${e}$`, "i").test(t)) }));
}

const BENCH = /^[a-zA-Z0-9_-]{1,40}$/;
const FILE = /^[A-Za-z0-9_.-]{1,160}\.pdf$/i;

export const pdfFileName = (link) => {
  const f = String(link || "").split("#")[0].split("/").pop();
  return FILE.test(f) && !f.includes("..") ? f : null;
};

/** Path of a judgment PDF inside the open-data bucket, or null when any part is not well formed. */
export function hcPdfPath({ year, court, bench, file }) {
  if (!/^(19|20)\d{2}$/.test(String(year)) || !/^\d{1,2}_\d{1,2}$/.test(court || "") || !BENCH.test(bench || "") || pdfFileName(file) !== file) return null;
  return `data/pdf/year=${year}/court=${court}/bench=${bench}/${file}`;
}
