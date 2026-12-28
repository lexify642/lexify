// Title Investigation Report (TIR) — the 15-part legal-opinion format for a purchaser / mortgagee /
// financier, built from the advocate-confirmed title search (documents, chain of title, issue flags).
//
// Structure adapted from the "title-investigation-report-draft" skill of the Wolfgang Rush
// indian-property-drafting plugin (MIT License, (c) 2026 Rushikesh R. Mahajan) — see
// skills/wolfgang-rush/indian-property-drafting/ — with the Maharashtra state settings
// (Index-II eSearch in place of an encumbrance certificate, 7/12 under MLRC 1966, s.63 Tenancy Act,
// CHS transfer, Suraj Lamp). Plain text with CAPS headings, ready for the Drafting Engine / Word export.
//
// Nothing here is a final opinion. Until the reporting advocate approves it (p.tirApproved), the report
// carries a DRAFT banner and the opinion is shown as provisional.

import { DOC_TYPES, NATURE_LABEL } from "./parse";
import { isClear } from "./report";

const fmtDate = (d) => {
  if (!d) return "—";
  const [y, m, dd] = String(d).split("-");
  return dd && m && y ? `${dd}/${m}/${y}` : d;
};
const rs = (n) => (n || n === 0 ? `Rs. ${Number(n).toLocaleString("en-IN")}/-` : "—");
const yearOf = (d) => (d ? Number(String(d).slice(0, 4)) : null);

export const SEVERITY = { high: "CRITICAL", medium: "MATERIAL", low: "MINOR" };
export const OPINIONS = {
  clear: "MARKETABLE TITLE — UNQUALIFIED",
  reserved: "MARKETABLE TITLE — WITH RESERVATIONS",
  not: "NOT MARKETABLE TITLE",
};

// Live flags = those the advocate has not resolved or marked not applicable.
const live = (flags) => flags.filter((f) => f.status === "open" || f.status === "confirmed");

export function tirOpinion(flags) {
  const l = live(flags);
  if (!isClear(flags)) return "not";
  return l.length ? "reserved" : "clear";
}

const CLIENT = { purchaser: "Purchaser", mortgagee: "Mortgagee (lender)", financier: "Financier", other: "Counter-party" };

function H(n, s) { return ["", `${n}. ${s}`.toUpperCase(), ""]; }

export function buildTir({ property: p = {}, docs = [], chain = [], flags = [], portalLog = [] }) {
  const lines = [];
  const opinion = tirOpinion(flags);
  const period = Number(p.searchYears) || 30;
  const today = p.reportDate || new Date().toISOString().slice(0, 10);
  const fromYear = yearOf(today) - period;
  const transfers = chain.filter((l) => l.transfer);
  const satbaras = docs.filter((d) => d.type === "satbara" || d.type === "propertyCard");
  const index2 = docs.filter((d) => d.type === "index2");

  if (!p.tirApproved) lines.push("DRAFT — NOT YET APPROVED BY THE REPORTING ADVOCATE. NOT FOR ISSUE.", "");
  lines.push("TITLE INVESTIGATION REPORT", "");
  lines.push(`Ref: TIR/${p.reference || "—"}    Date: ${fmtDate(today)}`);

  // 1. Engagement
  lines.push(...H(1, "Engagement details"));
  lines.push(
    `Instructing client: ${p.addressee || "—"} (${CLIENT[p.clientType] || CLIENT.other})`,
    `Reported owner(s) / vendor(s) / mortgagor(s): ${p.owners || "—"}`,
    `Purpose: ${p.purpose || "title investigation before the proposed transaction"}`,
    `Date of instruction: ${fmtDate(p.engagementDate)}    Date of report: ${fmtDate(today)}`,
    `Fee basis: ${p.feeBasis || "as agreed in the engagement letter"}`,
  );

  // 2. Property
  lines.push(...H(2, "Description of the property (Schedule)"));
  const sched = [["District", p.district], ["Taluka", p.taluka], ["Village / Mouje", p.village], ["LGD village code", p.villageCode], ["PIN code", p.pincode],
    ["Survey / Gat / CTS No.", p.survey], ["Hissa No.", p.hissa], ["Area", p.area], ["Description", p.description], ["Boundaries", p.boundaries]];
  lines.push(...sched.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`));

  // 3. Documents examined
  lines.push(...H(3, "Documents examined"));
  if (!docs.length) lines.push("No document has been examined yet.");
  docs.forEach((d, i) => {
    const f = d.fields || {};
    const bits = [DOC_TYPES[d.type] || d.type];
    if (f.nature) bits.push(NATURE_LABEL[f.nature]);
    if (f.registeredOn || f.date) bits.push(`dated ${fmtDate(f.registeredOn || f.date)}`);
    if (f.docNo) bits.push(`Doc. No. ${f.docNo}${f.sro ? ", " + f.sro : ""}`);
    const how = d.portal ? ` — obtained from the official portal (${d.portal === "satbara" ? "unsigned free view" : "downloaded by the advocate"})` : d.confirmed ? " — copy furnished / verified" : " — copy furnished, reading to be verified";
    lines.push(`${i + 1}. ${bits.filter(Boolean).join(", ")} (${d.name})${how}.`);
  });

  // 4. Methodology
  lines.push(...H(4, "Methodology"));
  lines.push(
    `Search period: ${period} years (${fromYear} to ${yearOf(today)}).`,
    `Registration records: Index-II extracts of registered documents searched on IGR Maharashtra eSearch${p.sro ? " for the office of " + p.sro : ""}${p.searchReceipt ? ", receipt " + p.searchReceipt : ""}. In Maharashtra the encumbrance search is made through these Index-II extracts; there is no single encumbrance certificate.`,
    `Revenue records: 7/12 extract, 8A and mutation (ferfar) entries from Mahabhumi, read with the Maharashtra Land Revenue Code, 1966.`,
    `Charges: CERSAI ${docs.some((d) => d.type === "cersai") ? "search report examined" : "search — not yet produced"}.`,
    `Litigation: ${docs.some((d) => d.type === "court") ? "eCourts party-name search examined" : "eCourts / High Court / NCLT / DRT search — not yet produced"}.`,
  );
  if (portalLog.length) lines.push(`Portal records obtained through Lexifyi on: ${portalLog.map((x) => `${x.name} (${fmtDate(String(x.at || "").slice(0, 10))})`).join("; ")}.`);

  // 5. Title chain
  lines.push(...H(5, `Title chain (${period}-year search)`));
  if (!chain.length) lines.push("No instrument of transfer has been read yet. The chain of title cannot be traced.");
  chain.forEach((l, i) => {
    const mark = l.continuity === "break" ? " [LINK DOUBTFUL — transferor not shown as previous owner]" : l.continuity === "unknown" ? " [continuity to be verified]" : "";
    lines.push(`${i + 1}. ${fmtDate(l.date)} — ${NATURE_LABEL[l.nature] || l.natureLabel}${l.docNo ? `, registered at Sr. No. ${l.docNo}${l.sro ? ", " + l.sro : ""}` : l.registered ? "" : " (registration particulars not available)"}: ${l.from.join(", ") || "—"} to ${l.to.join(", ") || "—"}${l.consideration ? `, consideration ${rs(l.consideration)}` : ""}.${mark}`);
  });
  const earliest = chain.map((l) => yearOf(l.date)).filter(Boolean).sort()[0];
  if (chain.length && earliest > fromYear) lines.push(`The earliest document traced is of ${earliest}; the root of title before ${earliest} (back to ${fromYear}) is still to be traced.`);

  // 6. Encumbrances
  lines.push(...H(6, "Encumbrance analysis"));
  const enc = live(flags).filter((f) => f.rule === "encumbrance");
  const mortgages = index2.filter((d) => d.fields?.nature === "mortgage");
  mortgages.forEach((d) => lines.push(`- Mortgage / charge registered: ${d.name}${d.fields?.registeredOn ? ", " + fmtDate(d.fields.registeredOn) : ""}. Release / reconveyance to be shown.`));
  enc.forEach((f) => lines.push(`- ${f.text}`));
  if (!mortgages.length && !enc.length) lines.push("No subsisting encumbrance is disclosed by the Index-II extracts, the 7/12 'other rights' column or the CERSAI search examined.");

  // 7. Revenue records
  lines.push(...H(7, "Mutation entries and revenue records"));
  if (!satbaras.length) lines.push("No current 7/12 extract / property card has been examined.");
  for (const d of satbaras) {
    const f = d.fields || {};
    lines.push(`${d.name}: holder(s) ${(f.holders || []).join(", ") || "—"}; tenure ${f.tenure || "—"}; area ${f.area || "—"}; tenant ${f.tenant || "nil"}; other rights ${f.otherRights || "nil"}${(f.mutations || []).length ? `; mutation entries ${f.mutations.join(", ")}` : ""}.`);
  }
  if (p.societyDetails) lines.push(`Co-operative housing society: ${p.societyDetails}.`);
  lines.push("Revenue entries are fiscal and do not by themselves confer title; they are read with the registered chain above.");

  // 8. Litigation
  lines.push(...H(8, "Litigation search"));
  const court = docs.filter((d) => d.type === "court");
  if (court.length) court.forEach((d) => lines.push(`- ${d.name}: ${d.fields?.found ? (d.fields.caseNos || []).concat(d.fields.cnrs || []).join(", ") || "case(s) found" : "no case found"}${d.fields?.pending ? " (pending)" : ""}.`));
  else lines.push("Party-name searches on eCourts (district courts), the High Court, NCLT and DRT are to be added by the reporting advocate.");
  if (p.litigationNotes) lines.push(p.litigationNotes);

  // 9. Dues
  lines.push(...H(9, "Statutory and other dues"));
  lines.push(p.duesStatus || "Latest receipts for property tax, water, electricity and society dues (with society NOC for transfer, where applicable) are to be produced before completion.");

  // 10. RERA
  lines.push(...H(10, "RERA compliance"));
  lines.push(p.reraNo ? `MahaRERA registration: ${p.reraNo}. Carpet area, possession date and promoter compliance to be checked against the registration.` : "Not applicable / no RERA registration stated. If the property is in a project offered for sale, the MahaRERA registration must be verified.");

  // 11. Society / apartment
  lines.push(...H(11, "Apartment ownership / co-operative housing society"));
  lines.push(p.societyDetails ? `Share certificate, allotment and society NOC for transfer: ${p.societyDetails}.` : "Not applicable, or details not furnished.");

  // 12. Opinion
  lines.push(...H(12, "Opinion"));
  lines.push(`${OPINIONS[opinion]}${p.tirApproved ? "" : " (PROVISIONAL — subject to the reporting advocate's approval)"}`);
  if (opinion === "clear") lines.push(`On the documents examined and the searches taken, ${p.owners || "the reported owner(s)"} hold(s) a clear and marketable title to the scheduled property, free from encumbrances.`);
  else if (opinion === "reserved") lines.push(`The title of ${p.owners || "the reported owner(s)"} is marketable subject to compliance with the risk flags and reservations below. The client may proceed with documented protection (undertakings, indemnity, release of charges before completion).`);
  else lines.push("Material defects or open critical points have been identified. The client should NOT proceed until they are investigated and cured.");

  // 13. Risk flags
  lines.push(...H(13, "Risk flags"));
  const l = live(flags);
  if (!l.length) lines.push("No risk flag remains open.");
  for (const sev of ["high", "medium", "low"]) {
    l.filter((f) => f.severity === sev).forEach((f, i) => lines.push(`${SEVERITY[sev]} ${i + 1}. ${f.text}${f.note ? " " + f.note : ""} [${f.cite}]${f.status === "open" ? " (to be verified)" : ""}`));
  }
  const res = flags.filter((f) => f.status === "resolved");
  if (res.length) lines.push("", "Resolved:", ...res.map((f) => `- ${f.title}: ${f.note || "resolved"}.`));

  // 14. Reservations
  lines.push(...H(14, "Reservations"));
  lines.push(
    "1. This opinion is based on the documents furnished and the searches taken within the time and scope of this engagement. Originals have not been examined unless stated.",
    "2. It does not cover claims that do not appear in the records searched — such as possession or adverse possession by third parties, unregistered family arrangements, oral wakf or trust claims.",
    "3. It does not cover acquisition or reservation proceedings by Government or local authorities that were not revealed by the records searched.",
    "4. Free-view 7/12 extracts are not valid for official use; certified / digitally signed copies must be relied on for completion.",
    "5. It speaks as of the date of this report; later events may affect the title.",
    "6. The reporting advocate's liability is limited to professional negligence and is subject to the terms of engagement.",
  );

  // 15. Signature
  lines.push(...H(15, "Reporting advocate"));
  lines.push(`Place: ${p.place || p.taluka || "—"}`, `Date: ${fmtDate(today)}`, "", "", `(${p.advocateName || "Advocate"})`, "Advocate", p.enrolment ? `Bar Council enrolment No. ${p.enrolment}` : "Bar Council enrolment No. —", p.advocateAddress || "");
  return lines.filter((x) => x !== undefined && x !== null).join("\n").replace(/\n{3,}/g, "\n\n");
}

// Before the advocate approves the report: the minimum the reporting advocate confirms personally.
export const APPROVAL_CHECKS = [
  { key: "docsVerified", label: "I have read every document listed and confirmed or corrected the fields Lexifyi read." },
  { key: "chainChecked", label: "I have checked the chain of title and every flagged link." },
  { key: "litigationDone", label: "I have run (or recorded why I did not run) the litigation searches." },
  { key: "signedCopies", label: "The opinion relies on certified / digitally signed records, not on free-view copies." },
];

// Plain text with CAPS headings → Tiptap / ProseMirror document for the Drafting Engine.
export function textToDoc(text) {
  const content = [];
  for (const raw of String(text || "").split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) continue;
    const isHead = line.length < 120 && /[A-Z]/.test(line) && line === line.toUpperCase() && !/^[-\d.\s]*$/.test(line);
    content.push(isHead
      ? { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: line }] }
      : { type: "paragraph", content: [{ type: "text", text: line }] });
  }
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}
