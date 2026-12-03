import "server-only";
import ELEMENTS from "./data/elements.json";
import { THESAURUS, TRIGGERS } from "./data/lexicon";

// JavaScript port of LEGAL INTELLIGENCE/matcher.py — deterministic fact matching
// against the per-Act element library (offences and civil causes of action).

const STOPW = new Set(`a an the and or of to in on at by for with from into is was were be been being are am has have had do does did not no nor but if then than
that this these those there their them they he she him her his hers it its we our you your i me my mine as so such which who whom whose what when where while
why how all any both each few more most other some own same very can will just should would could may might must shall also only over under again further
once here about against between through during before after above below up down out off said says told one two three any whoever person shall section
sub-section clause act code under provided case court thereof such any other`.split(/\s+/));
export const MAHA = /\b(maharashtra|akola|mumbai|bombay|pune|nagpur|nashik|aurangabad|chhatrapati sambhajinagar|amravati|thane|kolhapur|solapur|latur|jalgaon|nanded|buldhana|washim|yavatmal|wardha|chandrapur|satara|sangli|ratnagiri|raigad|palghar|ahmednagar|dhule|nandurbar|beed|parbhani|hingoli|jalna|osmanabad|gondia|bhandara|gadchiroli|sindhudurg|7\/12|satbara|sat-bara|ferfar|talathi|tahsildar|mamlatdar|gairan|mahareral?)\b/i;
const HINDU_RITES = /\b(temple|saptapadi|pheras?|mangalsutra|hindu|vivah)\b/i;
const MAHA_ACTS = new Set(["MRCA", "MCSA", "MLRC", "MCFA"]);
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function stem(w) {
  for (const suf of ["ings", "ing", "edly", "ed", "es", "s", "ly"]) {
    if (w.length > suf.length + 3 && w.endsWith(suf)) { w = w.slice(0, -suf.length); break; }
  }
  if (w.length > 4 && w.endsWith("e")) w = w.slice(0, -1);
  return w;
}
export function words(t) {
  return ((t || "").toLowerCase().match(/[a-z][a-z'\/-]{1,}/g) || []).filter((w) => !STOPW.has(w) && w.length > 2).map(stem);
}

let CACHE = null;
function build() {
  const th = [];
  for (const l of THESAURUS.split(/\r?\n/)) {
    if (!l.trim() || l.startsWith("#")) continue;
    const i = l.indexOf("|"); if (i < 0) continue;
    const a = l.slice(0, i).trim().toLowerCase();
    const pat = "(?<![a-z])" + reEsc(a) + (a.includes(" ") ? "(?![a-z])" : "[a-z]*");
    th.push([new RegExp(pat), a, words(l.slice(i + 1))]);
  }
  const trig = {};
  for (const l of TRIGGERS.split(/\r?\n/)) {
    if (!l.includes("|") || l.startsWith("#")) continue;
    const i = l.indexOf("|"); const eid = l.slice(0, i).trim();
    for (let p of l.slice(i + 1).split(";")) {
      p = p.trim().toLowerCase();
      if (p) (trig[eid] ||= []).push([p, new RegExp("(?<![a-z0-9])" + reEsc(p) + "(?![a-z])")]);
    }
  }
  const E = ELEMENTS.elements.map((el) => {
    const doc = new Map(); const add = (w, n) => doc.set(w, (doc.get(w) || 0) + n);
    words(el.name).forEach((w) => add(w, 3));
    el.rows.forEach((x) => words(x.offence).forEach((w) => add(w, 2)));
    el.ingredients.forEach((g) => { words(g.ingredient).forEach((w) => add(w, 1)); words(g.evidence).forEach((w) => add(w, 0.4)); });
    const gen = ELEMENTS.general[`EL:${el.act}:GEN`] || { defences: [], presumptions: [] };
    let size = 0; doc.forEach((v) => (size += v));
    return { ...el, doc, size, ingWords: el.ingredients.map((g) => new Set(words(g.ingredient))), generalDefences: gen.defences, generalPresumptions: gen.presumptions };
  });
  const df = new Map(); E.forEach((el) => el.doc.forEach((_, w) => df.set(w, (df.get(w) || 0) + 1)));
  const idf = new Map(); df.forEach((c, w) => idf.set(w, Math.log(1 + E.length / c)));
  CACHE = { th, trig, E, idf };
  return CACHE;
}
const get = () => CACHE || build();

export function expand(facts) {
  const { th } = get();
  const ft = " " + facts.toLowerCase().replace(/\s+/g, " ") + " ";
  const base = words(facts); const extra = []; const hits = [];
  for (const [pat, lay, terms] of th) if (pat.test(ft)) { extra.push(...terms); hits.push(lay); }
  return { base, extra, hits };
}

export function match(facts, { kinds = ["offence", "civil"], topEach = 5, location = "" } = {}) {
  const { trig, E, idf } = get();
  const { base, extra, hits } = expand(facts);
  const q = new Map(); base.forEach((w) => q.set(w, (q.get(w) || 0) + 1)); extra.forEach((w) => q.set(w, (q.get(w) || 0) + 1.5));
  const maha = MAHA.test(facts + " " + (location || ""));
  const low = " " + facts.toLowerCase() + " ";
  const I = (w) => idf.get(w) ?? 1;
  const res = [];
  for (const el of E) {
    if (!kinds.includes(el.kind)) continue;
    if (MAHA_ACTS.has(el.act) && !maha) continue;
    let s = 0;
    q.forEach((qw, w) => { if (el.doc.has(w)) s += qw * I(w) * Math.log(1 + el.doc.get(w)); });
    const thits = [...new Set((trig[el.id] || []).filter(([, rx]) => rx.test(low)).map(([p]) => p))];
    if (s <= 0 && !thits.length) continue;
    s = s / (1 + 0.15 * Math.log(1 + el.size));
    if (maha && MAHA_ACTS.has(el.act)) s *= 1.25;
    if (el.act === "SMA" && HINDU_RITES.test(facts) && !/special marriage|court marriage|registered marriage|inter-?(religion|faith)/i.test(facts)) s *= 0.35;
    if (/death|murder|suicide|homicide/i.test(el.name) && !/\b(died|dead|death|killed|murder\w*|suicide|deceased|hanged|burnt to death)\b/i.test(facts)) s *= 0.3;
    if (["HMA", "HSA", "HAMA"].includes(el.act) && /\b(muslim|nikah|christian|parsi)\b/i.test(facts)) s *= 0.35;
    const qs = new Set(q.keys());
    const cov = el.ingredients.map((g, k) => {
      const common = [...el.ingWords[k]].filter((w) => qs.has(w)).sort((a, b) => I(b) - I(a));
      const strong = common.filter((w) => I(w) > 1.2);
      return { g, common: strong.length >= 1 && common.length >= 2 ? common.slice(0, 6) : [] };
    });
    const covered = cov.filter((c) => c.common.length).length;
    const frac = cov.length ? covered / cov.length : 0;
    s *= 0.6 + frac;
    s += 45 * thits.length;
    if (!thits.length && s < 25) continue;
    res.push({ score: s, el, coverage: cov, covered, triggers: thits });
  }
  let out = [];
  for (const k of kinds) {
    let rk = res.filter((r) => r.el.kind === k).sort((a, b) => b.score - a.score);
    if (rk.length) { const top = rk[0].score; rk = rk.filter((r) => r.score >= 0.3 * top).slice(0, topEach); }
    out = out.concat(rk);
  }
  return { found: out, lay: hits, maha, base, extra };
}
