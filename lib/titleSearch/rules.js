// Chain-of-title builder and issue flags for a Maharashtra title search.
// Each flag cites the rule it rests on (mirrors the Element Library entries) so the advocate can check it.
// Nothing here is a final opinion: every flag must be confirmed, marked N/A or resolved by the advocate.

import { TRANSFER_NATURES, NATURE_LABEL, anyOverlap, comparable, sameParty, areaHectares } from "./parse";

export const RULES = {
  registration: { title: "Compulsory registration", cite: "Registration Act, 1908, s.17 & s.49; Transfer of Property Act, 1882, ss.54, 107, 123", mr: "नोंदणी अधिनियम, १९०८, कलम १७ व ४९; मालमत्ता हस्तांतरण अधिनियम, कलम ५४, १०७, १२३" },
  gift: { title: "Gift must be registered and accepted", cite: "TPA s.122–123 (registered, attested by two witnesses, accepted in donor's lifetime)", mr: "मा.ह.अ. कलम १२२–१२३" },
  will: { title: "Title through will", cite: "Indian Succession Act, 1925, s.63 & s.68 Evidence (BSA s.67); probate where s.213 applies", mr: "भारतीय वारसा अधिनियम, कलम ६३" },
  poa: { title: "Sale through power of attorney / GPA", cite: "Suraj Lamp & Industries v. State of Haryana (2012) 1 SCC 656 — GPA/SA/Will transfers do not convey title", mr: "सुरज लॅम्प प्रकरण (२०१२) १ SCC ६५६" },
  agreement: { title: "Agreement for sale is not a conveyance", cite: "TPA s.54 (contract for sale does not create any interest in property)", mr: "मा.ह.अ. कलम ५४" },
  minor: { title: "Minor's property", cite: "Hindu Minority and Guardianship Act, 1956, s.8(2) — court permission for natural guardian's sale; voidable at minor's instance (Limitation Act Art. 60)", mr: "हिंदू अज्ञानत्व व पालकत्व अधिनियम, कलम ८(२)" },
  tribal: { title: "Tribal (ST) land", cite: "Maharashtra Land Revenue Code, 1966, s.36 & s.36A — transfer by a tribal to a non-tribal void without Collector's previous sanction; Maharashtra Restoration of Lands to Scheduled Tribes Act, 1974", mr: "म.ज.म. संहिता कलम ३६, ३६अ" },
  class2: { title: "Occupancy Class-II / restricted tenure", cite: "MLRC s.29 (Occupant Class-II), s.36 — transfer needs Collector's sanction and payment of nazrana; inam/watan/devasthan/gairan land restrictions", mr: "भोगवटादार वर्ग-२: म.ज.म. संहिता कलम २९, ३६ — जिल्हाधिकारी परवानगी" },
  tenancy: { title: "Tenancy-purchased land / non-agriculturist buyer", cite: "Maharashtra Tenancy and Agricultural Lands Act, 1948, s.43 (transfer of land bought u/s 32G needs Collector's sanction) and s.63 (transfer to a non-agriculturist)", mr: "महाराष्ट्र कुळवहिवाट व शेतजमीन अधिनियम, कलम ४३ व ६३" },
  encumbrance: { title: "Encumbrance / charge", cite: "TPA s.58 & s.100; SARFAESI Act, 2002, s.20–26 (CERSAI); MLRC s.150 entries in 'other rights'", mr: "बोजा — मा.ह.अ. कलम ५८, १००; सरफेसी कलम २०–२६" },
  lisPendens: { title: "Pending litigation (lis pendens)", cite: "TPA s.52 — transfer during a pending suit is subject to the decree; Maharashtra amendment requires notice of pendency to be registered", mr: "मा.ह.अ. कलम ५२ (दावा प्रलंबित असताना हस्तांतरण)" },
  adverse: { title: "Adverse possession / possession not with owner", cite: "Limitation Act, 1963, Art. 65 (12 years from when possession becomes adverse); Art. 64; Ravinder Kaur Grewal v. Manjit Kaur (2019) 8 SCC 729", mr: "मुदत अधिनियम, अनुच्छेद ६५ — १२ वर्षे" },
  mutation: { title: "Mutation not certified", cite: "MLRC s.149–150 — mutation entries must be certified; entries are fiscal and do not by themselves confer title (Sawarni v. Inder Kaur (1996) 6 SCC 223)", mr: "म.ज.म. संहिता कलम १४९–१५०" },
  heirship: { title: "Succession — all heirs including daughters", cite: "Hindu Succession Act, 1956, s.6 (as amended 2005), s.8; Vineeta Sharma v. Rakesh Sharma (2020) 9 SCC 1", mr: "हिंदू वारसा अधिनियम कलम ६, ८; विनीता शर्मा (२०२०)" },
  stamp: { title: "Consideration below market value", cite: "Maharashtra Stamp Act, 1958, s.32A; Bombay Stamp (Determination of True Market Value of Property) Rules, 1995", mr: "महाराष्ट्र मुद्रांक अधिनियम कलम ३२अ" },
  na: { title: "Non-agricultural use", cite: "MLRC s.42–44 (as amended 2017–18: s.42A–42D deemed conversion / conversion tax)", mr: "म.ज.म. संहिता कलम ४२–४४, ४२अ–४२ड" },
  period: { title: "Search period not covered", cite: "Customary bank / institutional requirement: minimum 30 years of title search (13 years for some lenders); Limitation Act Art. 65", mr: "किमान ३० वर्षांचा शोध" },
  chain: { title: "Break in chain of title", cite: "TPA s.7 & s.43 — only a person entitled can transfer; feeding the grant by estoppel", mr: "मा.ह.अ. कलम ७ व ४३" },
  holder: { title: "Current owner does not match 7/12 holder", cite: "MLRC s.148–150; 7/12 entries carry a presumption of correctness (MLRC s.157) until rebutted", mr: "म.ज.म. संहिता कलम १४८–१५७" },
  area: { title: "Area mismatch", cite: "MLRC s.155 (correction of clerical errors), measurement records (Land Records)", mr: "क्षेत्रफळ तफावत — म.ज.म. संहिता कलम १५५" },
  rera: { title: "Project property — RERA", cite: "Real Estate (Regulation and Development) Act, 2016, s.3 & s.4 — check MahaRERA registration for projects/plots offered for sale", mr: "रेरा अधिनियम कलम ३ व ४" },
};

const yearOf = (d) => (d ? Number(String(d).slice(0, 4)) : null);

// docs: [{ id, name, type, fields }]; property: form data
export function buildChain(docs) {
  const links = [];
  for (const d of docs) {
    const f = d.fields || {};
    if (!["index2", "deed", "ferfar"].includes(d.type)) continue;
    if (!f.nature || f.nature === "mortgage" || f.nature === "lease") continue;
    links.push({
      docId: d.id, docName: d.name, date: f.registeredOn || f.date || f.executedOn || "",
      nature: f.nature, natureLabel: NATURE_LABEL[f.nature] || f.natureText || "",
      from: f.from || [], to: f.to || [], docNo: f.docNo || "", sro: f.sro || "",
      registered: f.registered !== false, transfer: TRANSFER_NATURES.has(f.nature),
      consideration: f.consideration ?? null, marketValue: f.marketValue ?? null,
    });
  }
  links.sort((a, b) => String(a.date || "9999").localeCompare(String(b.date || "9999")));
  // continuity: the "from" of each transfer should match the "to" of the previous transfer
  let prevTo = null;
  for (const l of links) {
    if (!l.transfer) { l.continuity = "n/a"; continue; }
    if (prevTo == null) l.continuity = "start";
    else l.continuity = !l.from.length || !prevTo.length || !comparable(l.from, prevTo) ? "unknown" : anyOverlap(l.from, prevTo) ? "ok" : "break";
    if (l.to.length) prevTo = l.to;
  }
  return links;
}

let seq = 0;
function flag(rule, severity, text, extra = {}) {
  const r = RULES[rule];
  return { id: `${rule}-${++seq}`, rule, title: r.title, cite: r.cite, citeMr: r.mr, severity, text, status: "open", note: "", ...extra };
}

export function runRules({ property = {}, docs = [], chain = buildChain(docs), today = new Date().toISOString().slice(0, 10) }) {
  seq = 0;
  const out = [];
  const period = Number(property.searchYears) || 30;
  const fromYear = yearOf(today) - period;
  const transfers = chain.filter((l) => l.transfer);
  const satbaras = docs.filter((d) => d.type === "satbara" || d.type === "propertyCard").map((d) => ({ ...d.fields, _name: d.name }));
  const all = docs.map((d) => d.fields || {});
  const has = (k) => all.some((f) => (f[k] || []).length);

  // 1. Period coverage
  const earliest = chain.map((l) => yearOf(l.date)).filter(Boolean).sort()[0];
  if (!chain.length) out.push(flag("period", "high", `No deed or Index-II has been read yet. A ${period}-year chain of title cannot be traced.`));
  else if (earliest > fromYear) out.push(flag("period", "high", `Earliest document traced is of ${earliest}; the ${period}-year search period starts in ${fromYear}. Obtain the earlier root of title (Index-II / mutation entries / old 7/12 (ferfar) from ${fromYear}).`));

  // 2. Chain breaks
  for (const l of transfers.filter((x) => x.continuity === "break"))
    out.push(flag("chain", "high", `${l.natureLabel} dated ${l.date || "—"} is by ${l.from.join(", ") || "—"}, who do not appear as transferees in the previous document. Explain how they acquired title.`, { docId: l.docId }));

  // 3. Current holder vs 7/12
  const last = [...transfers].reverse().find((l) => l.to.length);
  const holders = satbaras.flatMap((s) => s.holders || []);
  const owners = (property.owners || "").split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);
  if (last && holders.length && comparable(last.to, holders) && !anyOverlap(last.to, holders))
    out.push(flag("holder", "high", `Last transferee (${last.to.join(", ")}) is not shown as holder on the 7/12 / property card (${holders.slice(0, 4).join(", ")}). Check whether the mutation was effected.`));
  if (owners.length && holders.length && comparable(owners, holders) && !anyOverlap(owners, holders))
    out.push(flag("holder", "medium", `Owner/seller named in the matter (${owners.join(", ")}) does not match the record holder(s) ${holders.slice(0, 4).join(", ")}.`));

  // 4. Registration & nature-specific
  for (const l of chain) {
    if (["conveyance", "gift", "release", "exchange", "partition"].includes(l.nature) && !l.registered)
      out.push(flag("registration", "high", `${l.natureLabel} dated ${l.date || "—"} (${l.docName}) does not show registration details. An unregistered conveyance does not pass title (s.49).`, { docId: l.docId }));
    if (l.nature === "gift") out.push(flag("gift", "medium", `Gift dated ${l.date || "—"}: verify attestation by two witnesses and acceptance by the donee.`, { docId: l.docId }));
    if (l.nature === "will") out.push(flag("will", "medium", `Title through a will (${l.date || "—"}): obtain the will, death certificate, probate/letters of administration if required, and check consent / no-objection of other heirs.`, { docId: l.docId }));
    if (l.nature === "agreement") out.push(flag("agreement", "medium", `Agreement for sale dated ${l.date || "—"} does not convey title. Check whether a conveyance followed, and whether the agreement is a subsisting claim.`, { docId: l.docId }));
    if (l.nature === "heirship") out.push(flag("heirship", "medium", `Succession entry ${l.date ? "of " + l.date : ""}: confirm all legal heirs (including married daughters) were brought on record or have released their share by registered deed.`, { docId: l.docId }));
    if (l.consideration && l.marketValue && l.consideration < l.marketValue * 0.9)
      out.push(flag("stamp", "low", `Consideration ₹${l.consideration.toLocaleString("en-IN")} is below the market value ₹${l.marketValue.toLocaleString("en-IN")} adopted for stamp duty (${l.date || "—"}). Check for adjudication / deficit stamp.`, { docId: l.docId }));
  }
  for (const d of docs) {
    const f = d.fields || {};
    if ((f.poaWords || []).length || d.type === "deed" && f.nature === "poa")
      out.push(flag("poa", "high", `${d.name}: executed through a power of attorney. Obtain the registered PoA, confirm it was in force and the principal alive on the date of execution.`, { docId: d.id }));
    if ((f.minorWords || []).length)
      out.push(flag("minor", "high", `${d.name}: a minor's interest is mentioned. Check for court permission (HMGA s.8) or that the minor, on attaining majority, has ratified.`, { docId: d.id }));
  }

  // 5. Revenue record issues
  for (const s of satbaras) {
    if ((s.tribalWords || []).length) out.push(flag("tribal", "high", `${s._name}: entry suggests tribal ownership / s.36A restriction. Transfer to a non-tribal needs prior Collector sanction.`));
    if (s.tenureClass === 2 || (s.restrictionWords || []).length) out.push(flag("class2", "high", `${s._name}: tenure is ${s.tenure || "restricted (" + (s.restrictionWords || []).join(", ") + ")"}. Obtain Collector's permission and nazrana receipt for each transfer.`));
    if (s.tenant) out.push(flag("tenancy", "high", `${s._name}: tenant (कुळ) shown — ${s.tenant}. Check tenancy proceedings (s.32G) and any s.43 restriction.`));
    if ((s.encumbranceWords || []).length) out.push(flag("encumbrance", "high", `${s._name}: 'other rights' column shows ${[...new Set(s.encumbranceWords)].join(", ")}. Obtain discharge / no-dues and get the entry deleted.`, { quote: (s.otherRights || "").slice(0, 300) }));
    if ((s.litigationWords || []).length) out.push(flag("lisPendens", "high", `${s._name}: record mentions ${[...new Set(s.litigationWords)].join(", ")}. Check the case status.`));
    if ((s.naWords || []).length === 0 && /residential|commercial|plot|flat|building|bungalow|NA\b/i.test(property.purpose + " " + property.description))
      out.push(flag("na", "medium", `${s._name}: no NA / conversion entry found though the property is described as non-agricultural. Obtain the NA order or s.42B/42C conversion proof.`));
  }
  if (property.tribal === "yes" && !satbaras.some((s) => (s.tribalWords || []).length)) out.push(flag("tribal", "high", "Marked as tribal land in the property details. Obtain Collector's sanction under MLRC s.36A for each transfer."));

  // 6. Area
  const deedArea = areaHectares(property.area || "");
  const recArea = satbaras.map((s) => s.areaHa).find((x) => x);
  if (deedArea && recArea && Math.abs(deedArea - recArea) / recArea > 0.05)
    out.push(flag("area", "medium", `Area in the matter (${property.area}) differs from the record (${recArea.toFixed(4)} ha) by more than 5%.`));

  // 7. CERSAI / court
  for (const d of docs) {
    const f = d.fields || {};
    if (d.type === "cersai" && f.found) out.push(flag("encumbrance", "high", `CERSAI search (${d.name}) shows a security interest${f.lenders?.length ? " in favour of " + f.lenders.join(", ") : ""}. Obtain the lender's closure / satisfaction and CERSAI release.`, { docId: d.id }));
    if (d.type === "court" && f.found) out.push(flag("lisPendens", f.pending ? "high" : "medium", `Court search (${d.name}) shows ${(f.caseNos || []).concat(f.cnrs || []).join(", ") || "case(s)"}${f.pending ? " — pending" : ""}. Obtain pleadings and check whether the property is involved.`, { docId: d.id }));
  }
  if (!docs.some((d) => d.type === "cersai")) out.push(flag("encumbrance", "medium", "No CERSAI search report uploaded. Run a property-based CERSAI search and attach it."));
  if (!docs.some((d) => d.type === "court")) out.push(flag("lisPendens", "medium", "No court search uploaded. Search eCourts by party name for each owner in the chain (civil and revenue courts)."));
  if (!satbaras.length) out.push(flag("holder", "medium", "No current 7/12 extract or property card uploaded."));

  // 8. Mutations and possession — always to be checked by the advocate
  if (transfers.length && satbaras.length && !satbaras.some((s) => (s.mutations || []).length))
    out.push(flag("mutation", "low", "Mutation (फेरफार) numbers were not read from the 7/12. Obtain the mutation entries for each transfer and confirm they are certified."));
  out.push(flag("adverse", "low", "Confirm by site inspection or the owner's declaration that the owner is in possession and that no third party has been in open, continuous possession for 12 years or more."));

  return out;
}

export function summarise(flags) {
  const open = flags.filter((f) => f.status === "open");
  return {
    total: flags.length,
    open: open.length,
    high: open.filter((f) => f.severity === "high").length,
    confirmed: flags.filter((f) => f.status === "confirmed").length,
    resolved: flags.filter((f) => f.status === "resolved" || f.status === "na").length,
  };
}

export { sameParty };
