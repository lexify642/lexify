// E-filing portal profiles, statuses and document groups.
//
// Pure module (no server-only / no "@/" imports) so it can be used by Route
// Handlers, Client Components and the node:test suite alike.
//
// IMPORTANT — every portal-specific value below (origins, file limits,
// status wording) is marked `verify: true`. They are Lexifyi's best current
// understanding and MUST be checked against the live portal by the firm
// before relying on them. Nothing in Lexifyi depends on a portal API: there
// is no public eCourts e-filing API. Field-level selectors are NOT kept here
// — they live in efiling_mappings rows the firm teaches with the extension.

export const PORTALS = {
  ecourts: {
    key: "ecourts",
    label: "eCourts e-Filing (District, Taluka & participating High Courts)",
    shortLabel: "eCourts e-Filing",
    origin: "https://efiling.ecourts.gov.in",
    extensionSupported: true,
    limits: {
      verify: true,
      acceptedTypes: ["application/pdf"],
      acceptedExtensions: [".pdf"],
      maxFileMB: 10,
      maxFileNameLength: 80,
    },
    // Ordered — first match wins. Patterns are matched case-insensitively
    // against the status text shown on the portal's filing list.
    statusLabels: {
      verify: true,
      rules: [
        { pattern: "deficit|court\\s*fee\\s*(due|short|pending)", status: "deficit_court_fee" },
        { pattern: "defect|objection|returned", status: "defective" },
        { pattern: "re-?filed|re-?submitted|cured", status: "refiled" },
        { pattern: "reject", status: "rejected" },
        { pattern: "withdraw", status: "withdrawn" },
        { pattern: "registered|registration\\s*done|cnr|case\\s*no", status: "registered" },
        { pattern: "scrutiny|under\\s*verification|verification\\s*pending", status: "pending_scrutiny" },
        { pattern: "submitted|filed|pending\\s*(for)?\\s*acceptance", status: "submitted" },
        { pattern: "draft|incomplete|saved", status: "in_progress" },
      ],
    },
    // Regexes used to suggest an e-filing number from acknowledgement text.
    // The advocate always confirms/edits the suggestion before it is saved.
    efilingNoPatterns: [
      "e-?filing\\s*(?:no|number|num)\\.?\\s*[:\\-]?\\s*([A-Z0-9][A-Z0-9/\\-]{5,40})",
      "filing\\s*(?:no|number)\\.?\\s*[:\\-]?\\s*([A-Z0-9][A-Z0-9/\\-]{5,40})",
      "acknowledg(?:e)?ment\\s*(?:no|number)\\.?\\s*[:\\-]?\\s*([A-Z0-9][A-Z0-9/\\-]{5,40})",
    ],
  },
  manual: {
    key: "manual",
    label: "Other portal / physical filing (track manually)",
    shortLabel: "Manual tracking",
    origin: null,
    extensionSupported: false,
    limits: { verify: true, acceptedTypes: [], acceptedExtensions: [], maxFileMB: 25, maxFileNameLength: 200 },
    statusLabels: { verify: true, rules: [] },
    efilingNoPatterns: [],
  },
};

// Development-only portal: the synthetic practice pages served by this app at
// /efiling-test/*.html. Lets the whole flow be exercised without touching a
// real court portal. Hidden from the portal picker.
PORTALS.synthetic = {
  key: "synthetic",
  label: "Synthetic practice portal (development)",
  shortLabel: "Practice portal",
  origin: "http://localhost:3000",
  dev: true,
  extensionSupported: true,
  limits: { verify: false, acceptedTypes: ["application/pdf"], acceptedExtensions: [".pdf"], maxFileMB: 10, maxFileNameLength: 80 },
  statusLabels: { verify: false, rules: PORTALS.ecourts.statusLabels.rules },
  efilingNoPatterns: PORTALS.ecourts.efilingNoPatterns,
};

export const PORTAL_OPTIONS = Object.values(PORTALS)
  .filter((p) => !p.dev)
  .map((p) => ({ value: p.key, label: p.label }));

export function getPortal(key) {
  return PORTALS[key] || PORTALS.ecourts;
}

// Page keys a mapping can be taught for (see docs/efiling-assistant.md §
// "Teaching a portal page").
export const PAGE_KEYS = [
  { key: "court-selection", label: "Court / establishment selection", kind: "form" },
  { key: "petitioner", label: "Petitioner / plaintiff details", kind: "party", partyRole: "petitioner" },
  { key: "respondent", label: "Respondent / defendant details", kind: "party", partyRole: "respondent" },
  { key: "case-details", label: "Case details", kind: "form" },
  { key: "act-section", label: "Act & section", kind: "act" },
  { key: "advocate", label: "Advocate details", kind: "form" },
  { key: "upload", label: "Document upload", kind: "upload" },
  { key: "fee-summary", label: "Court fee / payment summary (read only)", kind: "readonly" },
  { key: "acknowledgement", label: "Acknowledgement (capture e-filing number)", kind: "ack" },
  { key: "dashboard", label: "My filings list (status sync)", kind: "status" },
  { key: "defect-view", label: "Defects / objections view", kind: "defects" },
  { key: "defect-cure", label: "Defect cure re-upload", kind: "upload" },
];

export const DOC_GROUPS = [
  { key: "main", label: "Plaint / Petition / Main document", requiredByDefault: true },
  { key: "vakalatnama", label: "Vakalatnama / Memo of appearance", requiredByDefault: true },
  { key: "affidavit", label: "Affidavit / Verification", requiredByDefault: false },
  { key: "list_of_documents", label: "List of documents / Index", requiredByDefault: false },
  { key: "annexure", label: "Annexures / Exhibits", requiredByDefault: false },
  { key: "court_fee", label: "Court fee proof / e-stamp", requiredByDefault: false },
  { key: "application", label: "Interim application", requiredByDefault: false },
  { key: "id_proof", label: "Party ID / authority letter", requiredByDefault: false },
  { key: "other", label: "Other", requiredByDefault: false },
];

export function docGroupLabel(key) {
  return DOC_GROUPS.find((g) => g.key === key)?.label || "Other";
}

export const STATUSES = [
  { key: "draft", label: "Draft", tone: "", phase: "prepare" },
  { key: "ready", label: "Ready to file", tone: "blue", phase: "prepare" },
  { key: "in_progress", label: "Filing on portal", tone: "violet", phase: "file" },
  { key: "submitted", label: "Submitted", tone: "teal", phase: "track" },
  { key: "pending_scrutiny", label: "Pending scrutiny", tone: "amber", phase: "track" },
  { key: "defective", label: "Defective", tone: "red", phase: "track" },
  { key: "deficit_court_fee", label: "Deficit court fee", tone: "red", phase: "track" },
  { key: "refiled", label: "Re-filed", tone: "amber", phase: "track" },
  { key: "registered", label: "Registered", tone: "green", phase: "done" },
  { key: "rejected", label: "Rejected", tone: "red", phase: "done" },
  { key: "withdrawn", label: "Withdrawn", tone: "", phase: "done" },
];

export const STATUS_KEYS = STATUSES.map((s) => s.key);

export function statusMeta(key) {
  return STATUSES.find((s) => s.key === key) || STATUSES[0];
}

export const CLOSED_STATUSES = ["registered", "rejected", "withdrawn"];

export function isClosedStatus(key) {
  return CLOSED_STATUSES.includes(key);
}

// Maps a raw portal status label to a Lexifyi status. Returns null when no
// rule matches (the event is still recorded with the raw label, status
// unchanged, so nothing is silently guessed).
export function mapPortalLabel(portalKey, label) {
  const text = String(label || "").trim();
  if (!text) return null;
  const rules = getPortal(portalKey).statusLabels.rules || [];
  for (const rule of rules) {
    if (new RegExp(rule.pattern, "i").test(text)) return rule.status;
  }
  return null;
}

// Suggests an e-filing number from page text. Advocate confirms it.
export function suggestEfilingNo(portalKey, text) {
  const src = String(text || "");
  for (const p of getPortal(portalKey).efilingNoPatterns || []) {
    const m = src.match(new RegExp(p, "i"));
    if (m && m[1]) return m[1].replace(/[\s.]+$/, "");
  }
  return null;
}

// Words that must never be the target of an automated action. Shared with
// the extension's guard.js (kept in sync by tests/efiling/guard.test.mjs).
export const FORBIDDEN_WORDS = [
  "submit", "final", "otp", "verify", "pay", "payment", "e-sign", "esign", "sign",
  "login", "log in", "captcha", "password", "pin", "proceed to pay",
];
