// Pre-filing checklist. Pure module.
//
// Every item: { id, level: "error"|"warn"|"ok", area, text, fix? }
//   error → blocks "Mark ready to file" (the advocate can still open the
//           portal; Lexifyi never blocks the advocate's own work)
//   warn  → worth a look; never blocks
import { getPortal, DOC_GROUPS, docGroupLabel } from "./portals.js";
import { normalizePack, findAadhaarLike } from "./pack.js";

const has = (v) => v !== null && v !== undefined && String(v).trim() !== "";

function partyItems(list, role, roleLabel) {
  const items = [];
  if (!list.length || !list.some((p) => has(p.name))) {
    items.push({ id: `${role}-none`, level: "error", area: "parties", text: `Add at least one ${roleLabel} with a name.` });
    return items;
  }
  list.forEach((p, i) => {
    const who = `${roleLabel} ${i + 1}${has(p.name) ? ` (${p.name})` : ""}`;
    if (!has(p.name)) items.push({ id: `${role}-${i}-name`, level: "error", area: "parties", text: `${who}: name is empty.` });
    if (!has(p.address)) items.push({ id: `${role}-${i}-address`, level: "error", area: "parties", text: `${who}: address is required by the portal.` });
    if (!has(p.state) || !has(p.district))
      items.push({ id: `${role}-${i}-place`, level: "error", area: "parties", text: `${who}: state and district are required.` });
    if (p.kind === "individual" && !has(p.age))
      items.push({ id: `${role}-${i}-age`, level: "warn", area: "parties", text: `${who}: age is usually asked for individuals.` });
    if (p.kind === "individual" && !has(p.relativeName))
      items.push({ id: `${role}-${i}-relative`, level: "warn", area: "parties", text: `${who}: father/husband name is usually asked.` });
    if (has(p.pincode) && !/^\d{6}$/.test(String(p.pincode).trim()))
      items.push({ id: `${role}-${i}-pin`, level: "warn", area: "parties", text: `${who}: PIN code should be 6 digits.` });
    if (has(p.mobile) && !/^(\+?91[\s-]?)?[6-9]\d{9}$/.test(String(p.mobile).replace(/\s/g, "")))
      items.push({ id: `${role}-${i}-mobile`, level: "warn", area: "parties", text: `${who}: mobile number doesn't look like a 10-digit Indian number.` });
    if (has(p.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(p.email).trim()))
      items.push({ id: `${role}-${i}-email`, level: "warn", area: "parties", text: `${who}: email address looks wrong.` });
  });
  return items;
}

/**
 * @param {object} args
 * @param {object} args.pack       filing_pack
 * @param {Array}  args.documents  [{ docGroup, name, size, mimeCategory, label }]
 * @param {string} args.portal     portal key
 */
export function buildChecklist({ pack, documents = [], portal = "ecourts" }) {
  const p = normalizePack(pack);
  const profile = getPortal(portal);
  const items = [];

  // Court & case
  if (!has(p.court.establishment)) items.push({ id: "court-est", level: "error", area: "case", text: "Choose the court establishment you are filing in." });
  if (!has(p.court.state) || !has(p.court.district)) items.push({ id: "court-place", level: "error", area: "case", text: "Court state and district are required." });
  if (!has(p.case.caseType)) items.push({ id: "case-type", level: "error", area: "case", text: "Enter the case type exactly as the portal names it (e.g. “R.C.S.” / “Regular Civil Suit”)." });
  if (!has(p.case.courtFee) && !has(p.case.valuation))
    items.push({
      id: "case-fee",
      level: "warn",
      area: "case",
      text: "No valuation or court fee entered — work it out in Court Fee & Limitation before paying on the portal.",
      fix: "/library/fees",
    });

  // Parties
  items.push(...partyItems(p.petitioners, "petitioner", "Petitioner"));
  items.push(...partyItems(p.respondents, "respondent", "Respondent"));

  // Acts
  if (!p.acts.length || !p.acts.some((a) => has(a.act)))
    items.push({ id: "acts-none", level: "warn", area: "acts", text: "No Act/section added — most case types ask for at least one." });
  p.acts.forEach((a, i) => {
    if (has(a.act) && !has(a.section)) items.push({ id: `act-${i}-section`, level: "warn", area: "acts", text: `Act row ${i + 1} (${a.act}): section is empty.` });
  });

  // Advocate
  if (!has(p.advocate.name)) items.push({ id: "adv-name", level: "warn", area: "advocate", text: "Advocate name is empty." });
  if (!has(p.advocate.enrollmentNo)) items.push({ id: "adv-enrol", level: "warn", area: "advocate", text: "Bar enrolment number is empty." });

  // Privacy
  const aadhaar = findAadhaarLike(p);
  if (aadhaar.length)
    items.push({
      id: "privacy-aadhaar",
      level: "error",
      area: "privacy",
      text: "A field looks like an Aadhaar number. Remove it — Lexifyi doesn't keep Aadhaar numbers; type it directly on the portal.",
    });

  // Documents
  const groupsPresent = new Set(documents.map((d) => d.docGroup));
  for (const g of DOC_GROUPS.filter((g) => g.requiredByDefault)) {
    if (!groupsPresent.has(g.key))
      items.push({
        id: `doc-missing-${g.key}`,
        level: g.key === "main" ? "error" : "warn",
        area: "documents",
        text: `Filing pack has no “${g.label}”.`,
      });
  }
  const limits = profile.limits || {};
  documents.forEach((d, i) => {
    const label = d.label || d.name || `Document ${i + 1}`;
    const lowerName = String(d.name || "").toLowerCase();
    if (limits.acceptedExtensions?.length && !limits.acceptedExtensions.some((ext) => lowerName.endsWith(ext)) && d.mimeCategory !== "pdf")
      items.push({ id: `doc-${i}-type`, level: "error", area: "documents", text: `${label}: the portal accepts ${limits.acceptedExtensions.join(", ")} only — convert it to PDF first.` });
    if (limits.maxFileMB && d.size > limits.maxFileMB * 1024 * 1024)
      items.push({
        id: `doc-${i}-size`,
        level: "error",
        area: "documents",
        text: `${label}: ${(d.size / 1048576).toFixed(1)} MB is over the ${limits.maxFileMB} MB per-file limit — split or compress it before attaching.`,
      });
    if (limits.maxFileNameLength && String(d.name || "").length > limits.maxFileNameLength)
      items.push({ id: `doc-${i}-name`, level: "warn", area: "documents", text: `${label}: file name is long; some portals reject names over ${limits.maxFileNameLength} characters.` });
    if (/[^a-zA-Z0-9._\-() ]/.test(String(d.name || "")))
      items.push({ id: `doc-${i}-chars`, level: "warn", area: "documents", text: `${label}: file name has special characters; rename if the portal rejects it.` });
  });
  if (!documents.length) items.push({ id: "doc-none", level: "error", area: "documents", text: "Filing pack is empty — add the documents to upload." });

  if (limits.verify)
    items.push({
      id: "verify-limits",
      level: "warn",
      area: "portal",
      text: `Portal file limits used here (${limits.maxFileMB} MB, ${(limits.acceptedExtensions || []).join(", ") || "any type"}) are Lexifyi's defaults — confirm them on the portal.`,
    });

  const errors = items.filter((i) => i.level === "error").length;
  const warnings = items.filter((i) => i.level === "warn").length;
  return { ready: errors === 0, errors, warnings, items };
}

export function summarizeDocuments(documents = []) {
  const byGroup = {};
  for (const d of documents) {
    (byGroup[d.docGroup] ||= []).push(d);
  }
  return Object.entries(byGroup).map(([group, docs]) => ({ group, label: docGroupLabel(group), count: docs.length }));
}
