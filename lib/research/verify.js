// Checks on a written answer. Pure functions: no database, no AI.

const norm = (s) => String(s || "").toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** The most relevant parts of a long text, in their original order. */
export function excerpt(text, terms, max = 2600) {
  const src = String(text || "").trim();
  if (src.length <= max) return src;
  const parts = src.split(/\n+|(?<=[.;:])\s+(?=[A-Z(\d])/).filter((x) => x.trim());
  const low = (terms || []).map((t) => t.toLowerCase());
  const scored = parts.map((p, i) => ({ i, p, s: low.reduce((n, t) => n + (p.toLowerCase().includes(t) ? 1 : 0), 0) + (i === 0 ? 0.5 : 0) }));
  const keep = new Set();
  let len = 0;
  for (const x of [...scored].sort((a, b) => b.s - a.s || a.i - b.i)) {
    if (len + x.p.length > max) { if (!keep.size) return src.slice(0, max); continue; }
    keep.add(x.i); len += x.p.length + 1;
  }
  let out = "", last = -1;
  for (const x of scored) if (keep.has(x.i)) { out += (last >= 0 ? (x.i === last + 1 ? " " : " … ") : "") + x.p.trim(); last = x.i; }
  return out;
}

export function quoteIsReal(quote, sourceText) {
  const pieces = String(quote || "").split(/\s*(?:…|\.\.\.)\s*/).map(norm).filter(Boolean);
  if (!pieces.length || pieces.join(" ").length < 12) return false;
  const hay = ` ${norm(sourceText)} `;
  let at = 0;
  for (const p of pieces) {
    const i = hay.indexOf(` ${p} `, at);
    if (i < 0) return false;
    at = i + p.length;
  }
  return true;
}

const NAME = "[A-Z][\\w.&'’()-]*(?:\\s+(?:of|and|&|the|[A-Z(][\\w.&'’()-]*)){0,6}";
/** Case names written in the text ("A v. B") that none of the sources mention. */
export function unknownCases(text, sources) {
  const hay = norm(sources.map((s) => `${s.title} ${s.text}`).join(" \n "));
  const out = [];
  for (const m of String(text || "").matchAll(new RegExp(`(${NAME})\\s+(?:v|vs|versus)\\.?\\s+(${NAME})`, "g"))) {
    const left = norm(m[1]).split(" ").pop(), right = norm(m[2]).split(" ")[0];
    if (!hay.includes(left) || !hay.includes(right)) out.push(m[0]);
  }
  return out;
}

/**
 * Keep only what the sources support. Every paragraph must point at a real
 * source, and every quotation must appear word for word in the source it names.
 */
export function verifyAnswer(raw, sources) {
  const valid = new Set(sources.map((s) => s.n));
  const paragraphs = (Array.isArray(raw?.answer) ? raw.answer : []).slice(0, 14).map((p) => {
    const text = String(typeof p === "string" ? p : p?.text || "").trim();
    const cites = [];
    // [2], [1, 3] → known numbers only
    const cleaned = text.replace(/\s*\[([\d,\s]+)\]/g, (_, list) => {
      const ok = list.split(",").map((x) => parseInt(x, 10)).filter((x) => valid.has(x));
      cites.push(...ok);
      return ok.length ? ` ${ok.map((x) => `[${x}]`).join("")}` : "";
    }).trim();
    const unknown = unknownCases(cleaned, sources);
    const weak = unknown.length ? `Names a case that is not in the sources: ${unknown.join("; ")}. Check it before use.`
      : cites.length ? null : "No source supports this paragraph. Check it before use.";
    return { text: cleaned, cites: [...new Set(cites)], weak };
  }).filter((p) => p.text);

  const quotes = {};
  let dropped = 0;
  for (const q of (Array.isArray(raw?.quotes) ? raw.quotes : []).slice(0, 20)) {
    const s = sources.find((x) => x.n === Number(q?.source));
    if (!s) { dropped++; continue; }
    if (!quoteIsReal(q.quote, s.text)) { dropped++; continue; }
    (quotes[s.n] ||= []).push(String(q.quote).trim());
  }
  const open = typeof raw?.open === "string" ? raw.open.trim().slice(0, 1200) : "";
  return { paragraphs, quotes, dropped, open };
}
