// Portal field mappings — the format the extension executes and the firm
// teaches with the recorder. Pure module; the extension carries an
// equivalent copy in extension/mapping-core.js (kept in sync by tests).
//
// {
//   "match":   { "urlIncludes": ["/efiling/party"], "textIncludes": ["Petitioner Details"] },
//   "repeat":  "petitioner" | "respondent" | "act" | null,
//   "fields":  [{ "key": "party.{i}.name", "target": "css:#pet_name", "kind": "text" }],
//   "uploads": [{ "docGroup": "main", "target": "css:#file_main", "typeTarget": "id:doc_type", "typeValue": "Plaint" }],
//              (docGroup "any" = one slot used for every document)
//   "status":  { "rowSelector": "table tbody tr", "efilingNoCell": "td:nth-child(2)", "statusCell": "td:nth-child(6)" },
//   "defects": { "itemSelector": ".defects li" },
//   "ack":     { "textSelector": "#ack" }
// }
//
// target syntax: "css:<selector>" | "name:<name attr>" | "label:<visible label text>" | "id:<id>"
import { PAGE_KEYS } from "./portals.js";

// Targets that look like credential fields. Same expression as
// extension/guard.js SECRET_FIELD_RE.
export const SECRET_FIELD_RE = /(password|passwd|captcha|mpin|otp(?![a-z])|(^|[^a-z])pin(?![a-z]|[_\- ]?code)|aadhaar|aadhar)/i;

export const FIELD_KINDS = ["text", "textarea", "select", "radio", "checkbox", "date"];
export const DATE_FORMATS = ["dd-mm-yyyy", "dd/mm/yyyy", "yyyy-mm-dd", "dd.mm.yyyy"];
const TARGET_RE = /^(css|name|label|id):.{1,300}$/;

export function validateMapping(pageKey, mapping) {
  const errors = [];
  const m = mapping && typeof mapping === "object" ? mapping : {};
  if (!PAGE_KEYS.some((p) => p.key === pageKey)) errors.push(`Unknown page key “${pageKey}”.`);

  const match = m.match || {};
  const urlIncludes = Array.isArray(match.urlIncludes) ? match.urlIncludes.map(String).filter(Boolean) : [];
  const textIncludes = Array.isArray(match.textIncludes) ? match.textIncludes.map(String).filter(Boolean) : [];
  if (!urlIncludes.length && !textIncludes.length) errors.push("match needs at least one urlIncludes or textIncludes entry so the page can be recognised.");

  const repeat = ["petitioner", "respondent", "act"].includes(m.repeat) ? m.repeat : null;

  const fields = (Array.isArray(m.fields) ? m.fields : []).map((f, i) => {
    const field = {
      key: String(f?.key || ""),
      target: String(f?.target || ""),
      kind: FIELD_KINDS.includes(f?.kind) ? f.kind : "text",
      label: f?.label ? String(f.label).slice(0, 120) : undefined,
      dateFormat: DATE_FORMATS.includes(f?.dateFormat) ? f.dateFormat : undefined,
      waitForOptionsMs: Number.isFinite(f?.waitForOptionsMs) ? Math.min(Math.max(f.waitForOptionsMs, 0), 15000) : undefined,
      optional: Boolean(f?.optional),
    };
    if (!/^[a-zA-Z]+(\.(\{i\}|\d+))?\.[a-zA-Z]+$/.test(field.key)) errors.push(`fields[${i}]: key “${field.key}” is not a Lexifyi field key.`);
    if (!TARGET_RE.test(field.target)) errors.push(`fields[${i}]: target “${field.target}” must start with css:, name:, label: or id:.`);
    if (field.key.includes("{i}") && !repeat && !field.key.startsWith("party.")) errors.push(`fields[${i}]: {i} used but the mapping has no repeat list.`);
    if (SECRET_FIELD_RE.test(field.target))
      errors.push(`fields[${i}]: target looks like a password/OTP/CAPTCHA field — Lexifyi never fills those.`);
    return field;
  });

  const uploads = (Array.isArray(m.uploads) ? m.uploads : []).map((u, i) => {
    const up = { docGroup: String(u?.docGroup || "any"), target: String(u?.target || ""), label: u?.label ? String(u.label).slice(0, 120) : undefined };
    if (!TARGET_RE.test(up.target)) errors.push(`uploads[${i}]: target must start with css:, name:, label: or id:.`);
    // Optional "document type" dropdown that must be set before attaching
    // (e.g. a single upload box with a type selector). typeValue may be a
    // fixed option text, or omitted to use the doc's portal label.
    if (u?.typeTarget) {
      up.typeTarget = String(u.typeTarget);
      if (!TARGET_RE.test(up.typeTarget)) errors.push(`uploads[${i}]: typeTarget must start with css:, name:, label: or id:.`);
      if (u.typeValue) up.typeValue = String(u.typeValue).slice(0, 120);
    }
    return up;
  });

  const out = { match: { urlIncludes, textIncludes }, repeat, fields, uploads };
  if (m.status && typeof m.status === "object") {
    out.status = {
      rowSelector: String(m.status.rowSelector || ""),
      efilingNoCell: String(m.status.efilingNoCell || ""),
      statusCell: String(m.status.statusCell || ""),
    };
    if (!out.status.rowSelector || !out.status.efilingNoCell || !out.status.statusCell)
      errors.push("status needs rowSelector, efilingNoCell and statusCell.");
  }
  if (m.defects && typeof m.defects === "object") out.defects = { itemSelector: String(m.defects.itemSelector || "") };
  if (m.ack && typeof m.ack === "object") out.ack = { textSelector: String(m.ack.textSelector || "body") };

  return { ok: errors.length === 0, errors, mapping: out };
}

/**
 * Resolves a mapping key for the current repeat index:
 *   resolveKey("party.{i}.name", { role: "respondent", index: 1 }) → "respondent.1.name"
 *   resolveKey("act.{i}.section", { index: 0 }) → "act.0.section"
 */
export function resolveKey(key, { role = "petitioner", index = 0 } = {}) {
  let k = String(key);
  if (k.startsWith("party.")) k = `${role}.${k.slice(6)}`;
  return k.replace("{i}", String(index));
}

// Formats an ISO yyyy-mm-dd date for a portal field.
export function formatDate(iso, format = "dd-mm-yyyy") {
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
