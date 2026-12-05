// One place that turns a knowledge-base id into its page URL, so every page links the same way.
const enc = encodeURIComponent;
export const hrefFor = {
  act: (id) => `/library/acts/${enc(id)}`,
  section: (id) => `/library/sections/${enc(id)}`,
  judgment: (id) => `/library/judgments/${enc(id)}`,
  judge: (id) => `/library/judges/${enc(id)}`,
  term: (id) => `/library/dictionary/${enc(id)}`,
  maxim: (id) => `/library/dictionary/${enc(id)}`,
  concept: (id) => `/library/dictionary/${enc(id)}`,
  template: (id) => `/legal-drafts/template/${enc(id)}`,
  clause: (id) => `/library/clauses/${enc(id)}`,
  offence: (id) => `/library/offences/${enc(id)}`,
};
export const KIND_LABEL = {
  section: "Sections & Articles", act: "Acts", judgment: "Judgments", term: "Dictionary", maxim: "Maxims", concept: "Doctrines",
  template: "Templates", offence: "Offences (Element Library)", clause: "Clauses",
};
export function fmtDate(d) {
  if (!d) return "";
  const x = new Date(d);
  return isNaN(x) ? String(d) : x.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}
export function n(x) { return (x ?? 0).toLocaleString("en-IN"); }
export function shortCategory(c) {
  if (!c) return "";
  const parts = String(c).split("›").map((x) => x.trim());
  return parts[parts.length - 1];
}
