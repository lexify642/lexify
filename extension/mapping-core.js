// Lexifyi Filing Assistant — pure mapping helpers shared by the content
// script and the side panel. Mirrors lib/efiling/mapping.js in the app.
(function (root) {
  function resolveKey(key, ctx) {
    const c = ctx || {};
    let k = String(key);
    if (k.startsWith("party.")) k = `${c.role || "petitioner"}.${k.slice(6)}`;
    return k.replace("{i}", String(c.index || 0));
  }

  function formatDate(iso, format) {
    const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return String(iso || "");
    const [, y, mo, d] = m;
    switch (format) {
      case "yyyy-mm-dd":
        return `${y}-${mo}-${d}`;
      case "dd/mm/yyyy":
        return `${d}/${mo}/${y}`;
      case "dd.mm.yyyy":
        return `${d}.${mo}.${y}`;
      default:
        return `${d}-${mo}-${y}`;
    }
  }

  function norm(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  // options: [{ value, text }] → index of best match for wanted, or -1.
  function bestOptionIndex(options, wanted) {
    const w = norm(wanted);
    if (!w) return -1;
    let idx = options.findIndex((o) => norm(o.value) === w || norm(o.text) === w);
    if (idx >= 0) return idx;
    const starts = options
      .map((o, i) => ({ i, t: norm(o.text) }))
      .filter((o) => o.t && (o.t.startsWith(w) || w.startsWith(o.t)) && o.t.length > 1);
    if (starts.length === 1) return starts[0].i;
    const contains = options
      .map((o, i) => ({ i, t: norm(o.text) }))
      .filter((o) => o.t && o.t.length > 1 && (o.t.includes(w) || w.includes(o.t)));
    if (!contains.length && starts.length) return starts.sort((a, b) => a.t.length - b.t.length)[0].i;
    if (!contains.length) return -1;
    return contains.sort((a, b) => Math.abs(a.t.length - w.length) - Math.abs(b.t.length - w.length))[0].i;
  }

  function isPlaceholderOption(o) {
    if (!o) return true;
    const v = String(o.value ?? "").trim();
    return v === "" || v === "0" || v === "-1" || /^(-+\s*)?(select|choose|--)/i.test(String(o.text || "").trim());
  }

  // Scores how well a mapping's "match" fits the page. 0 = no match.
  function matchScore(mapping, page) {
    const m = (mapping && mapping.match) || {};
    const url = String(page.url || "").toLowerCase();
    const text = String(page.text || "").toLowerCase();
    const urls = (m.urlIncludes || []).map((s) => String(s).toLowerCase());
    const texts = (m.textIncludes || []).map((s) => String(s).toLowerCase());
    if (!urls.length && !texts.length) return 0;
    if (urls.length && !urls.some((u) => url.includes(u))) return 0;
    if (texts.length && !texts.every((t) => text.includes(t))) return 0;
    return urls.length + texts.length * 2;
  }

  // mappings: [{ pageKey, version, mapping }] → best { pageKey, version, mapping } or null
  function detectPage(mappings, page) {
    let best = null;
    let bestScore = 0;
    for (const m of mappings || []) {
      const s = matchScore(m.mapping, page);
      if (s > bestScore) {
        best = m;
        bestScore = s;
      }
    }
    return best;
  }

  // Finds the e-filing number in acknowledgement text (advocate confirms it).
  const EFILING_NO_PATTERNS = [
    /e-?filing\s*(?:no|number|num)\.?\s*[:\-]?\s*([A-Z0-9][A-Z0-9/\-]{5,40})/i,
    /filing\s*(?:no|number)\.?\s*[:\-]?\s*([A-Z0-9][A-Z0-9/\-]{5,40})/i,
    /acknowledg(?:e)?ment\s*(?:no|number)\.?\s*[:\-]?\s*([A-Z0-9][A-Z0-9/\-]{5,40})/i,
  ];
  function suggestEfilingNo(text) {
    for (const re of EFILING_NO_PATTERNS) {
      const m = String(text || "").match(re);
      if (m && m[1]) return m[1].replace(/[\s.]+$/, "");
    }
    return null;
  }

  const api = { resolveKey, formatDate, norm, bestOptionIndex, isPlaceholderOption, matchScore, detectPage, suggestEfilingNo };
  root.LexMapping = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
