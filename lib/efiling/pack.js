// Filing Pack data model: everything the portal forms ask for, built from
// the matter and edited on the Filing Assistant page. Pure module.
//
// Shape (stored in efiling_filings.filing_pack):
// {
//   court:  { state, district, establishment, courtComplex },
//   case:   { caseType, natureOfSuit, causeOfActionDate, valuation, courtFee,
//             reliefSought, urgent, subject, remarks },
//   petitioners: [Party], respondents: [Party],
//   acts:   [{ act, section }],
//   advocate: { name, enrollmentNo, mobile, email },
// }
// Party: { kind: "individual"|"organisation", name, relation, relativeName,
//          age, gender, mobile, email, address, state, district, taluka,
//          pincode, designation }

export const PARTY_FIELDS = [
  { key: "kind", label: "Party type", type: "select", options: [["individual", "Individual"], ["organisation", "Organisation / Govt."]] },
  { key: "name", label: "Full name", required: true },
  { key: "relation", label: "Relation", type: "select", options: [["", "—"], ["S/o", "S/o"], ["D/o", "D/o"], ["W/o", "W/o"], ["H/o", "H/o"], ["C/o", "C/o"]] },
  { key: "relativeName", label: "Father / husband / guardian name" },
  { key: "age", label: "Age" },
  { key: "gender", label: "Gender", type: "select", options: [["", "—"], ["Male", "Male"], ["Female", "Female"], ["Other", "Other"]] },
  { key: "designation", label: "Designation (for organisations)" },
  { key: "mobile", label: "Mobile" },
  { key: "email", label: "Email" },
  { key: "address", label: "Address", type: "textarea", required: true },
  { key: "taluka", label: "Taluka" },
  { key: "district", label: "District", required: true },
  { key: "state", label: "State", required: true },
  { key: "pincode", label: "PIN code" },
];

export const CASE_FIELDS = [
  { key: "caseType", label: "Case type (as named on the portal)", required: true },
  { key: "natureOfSuit", label: "Nature of suit / subject" },
  { key: "causeOfActionDate", label: "Cause of action date", type: "date" },
  { key: "valuation", label: "Valuation (₹)" },
  { key: "courtFee", label: "Court fee (₹)" },
  { key: "reliefSought", label: "Relief sought", type: "textarea" },
  { key: "urgent", label: "Urgent listing requested", type: "checkbox" },
  { key: "remarks", label: "Remarks", type: "textarea" },
];

export const COURT_FIELDS = [
  { key: "state", label: "State", required: true },
  { key: "district", label: "District", required: true },
  { key: "establishment", label: "Court establishment", required: true },
  { key: "courtComplex", label: "Court complex" },
];

export const ADVOCATE_FIELDS = [
  { key: "name", label: "Advocate name", required: true },
  { key: "enrollmentNo", label: "Bar enrolment no.", required: true },
  { key: "mobile", label: "Mobile" },
  { key: "email", label: "Email" },
];

export function emptyParty(overrides = {}) {
  return {
    kind: "individual",
    name: "",
    relation: "",
    relativeName: "",
    age: "",
    gender: "",
    designation: "",
    mobile: "",
    email: "",
    address: "",
    taluka: "",
    district: "",
    state: "",
    pincode: "",
    ...overrides,
  };
}

export function emptyPack() {
  return {
    court: { state: "", district: "", establishment: "", courtComplex: "" },
    case: {
      caseType: "",
      natureOfSuit: "",
      causeOfActionDate: "",
      valuation: "",
      courtFee: "",
      reliefSought: "",
      urgent: false,
      remarks: "",
    },
    petitioners: [emptyParty()],
    respondents: [emptyParty()],
    acts: [],
    advocate: { name: "", enrollmentNo: "", mobile: "", email: "" },
  };
}

const str = (v) => (v === null || v === undefined ? "" : String(v).trim());

// "Ramesh Patil & Anr. vs State of Maharashtra" → [["Ramesh Patil & Anr."], ["State of Maharashtra"]]
// Splits each side further on " & " / " and " only when it is NOT "& Anr"/"& Ors".
export function splitParties(parties) {
  const text = str(parties);
  if (!text) return { petitioners: [], respondents: [] };
  const parts = text.split(/\s+(?:vs\.?|v\/s\.?|v\.|versus)\s+/i);
  const side = (s) =>
    str(s)
      .replace(/\s*&\s*(anr|ors|others|another)\.?$/i, "")
      .split(/\s*(?:&|\band\b)\s*(?!(?:anr|ors|others|another)\b)/i)
      .map(str)
      .filter(Boolean);
  if (parts.length < 2) return { petitioners: side(parts[0]), respondents: [] };
  return { petitioners: side(parts[0]), respondents: side(parts.slice(1).join(" vs ")) };
}

function splitSections(sections) {
  // "BNS 318, 316; NI Act 138" → [{act:"BNS", section:"318, 316"}, {act:"NI Act", section:"138"}]
  const text = str(sections);
  if (!text) return [];
  return text
    .split(/[;\n]+/)
    .map(str)
    .filter(Boolean)
    .map((chunk) => {
      const m = chunk.match(/^(.*?)(?:\s+(?:s\.|sec\.?|section)?\s*)([\d][\dA-Za-z(),\s/-]*)$/i);
      if (m && m[1]) return { act: str(m[1]).replace(/[,:-]+$/, ""), section: str(m[2]) };
      return { act: chunk, section: "" };
    });
}

/**
 * Builds a starting pack from a matter (DB row shape: display_no, parties,
 * court, city, case_details, ...), its client row and the signed-in
 * advocate. Only pre-fills; the advocate reviews everything before filing.
 */
export function packFromMatter(matter, { client = null, advocate = null, filingSide = "petitioner" } = {}) {
  const pack = emptyPack();
  const cd = (matter && matter.case_details) || {};
  const { petitioners, respondents } = splitParties(matter?.parties);

  const ours = filingSide === "respondent" ? respondents : petitioners;
  const theirs = filingSide === "respondent" ? petitioners : respondents;

  const ourParties = (ours.length ? ours : [""]).map((name) => emptyParty({ name }));
  const theirParties = (theirs.length ? theirs : [""]).map((name) => emptyParty({ name }));

  if (client && ourParties[0]) {
    if (!ourParties[0].name) ourParties[0].name = str(client.name);
    if (str(client.name).toLowerCase() === ourParties[0].name.toLowerCase() || !ours.length) {
      ourParties[0].mobile = str(client.phone);
      ourParties[0].address = str(client.address);
    }
  }
  for (const p of [...ourParties, ...theirParties]) {
    if (/\b(state|govt|government|union of india|municipal|corporation|ltd|limited|llp|bank|company|board|authority)\b/i.test(p.name)) {
      p.kind = "organisation";
    }
  }

  pack.petitioners = filingSide === "respondent" ? theirParties : ourParties;
  pack.respondents = filingSide === "respondent" ? ourParties : theirParties;

  pack.court.district = str(matter?.city);
  pack.court.establishment = str(matter?.court);
  pack.court.courtComplex = str(cd.courtComplex);
  pack.court.state = /maharashtra|mumbai|pune|nagpur|thane|nashik|aurangabad|kolhapur/i.test(`${matter?.city} ${matter?.court} ${cd.jurisdiction}`)
    ? "Maharashtra"
    : "";

  pack.case.caseType = str(cd.caseType);
  pack.case.natureOfSuit = str(cd.natureOfSuit);
  pack.case.causeOfActionDate = str(cd.causeOfActionDate);
  pack.case.valuation = str(cd.suitValuation || cd.complaintValue || cd.marketValue);
  pack.case.courtFee = str(cd.courtFeePaid);
  pack.case.reliefSought = str(cd.reliefSought || cd.reliefClaimed);

  pack.acts = splitSections(cd.sections || cd.constitutionalArticles);

  if (advocate) {
    pack.advocate.name = str(advocate.full_name || cd.assignedAdvocate);
    pack.advocate.email = str(advocate.email);
  } else {
    pack.advocate.name = str(cd.assignedAdvocate);
  }
  return pack;
}

// Accepts anything (client input) and returns a well-formed pack, trimming
// strings and dropping unknown keys. Never throws.
export function normalizePack(input) {
  const base = emptyPack();
  const src = input && typeof input === "object" ? input : {};
  const pick = (template, obj) => {
    const out = {};
    for (const key of Object.keys(template)) {
      const v = obj && typeof obj === "object" ? obj[key] : undefined;
      if (typeof template[key] === "boolean") out[key] = Boolean(v);
      else out[key] = str(v).slice(0, 2000);
    }
    return out;
  };
  const parties = (arr) =>
    (Array.isArray(arr) ? arr : []).slice(0, 50).map((p) => {
      const party = pick(emptyParty(), p);
      if (!["individual", "organisation"].includes(party.kind)) party.kind = "individual";
      return party;
    });
  return {
    court: pick(base.court, src.court),
    case: pick(base.case, src.case),
    petitioners: parties(src.petitioners),
    respondents: parties(src.respondents),
    acts: (Array.isArray(src.acts) ? src.acts : []).slice(0, 50).map((a) => pick({ act: "", section: "" }, a)),
    advocate: pick(base.advocate, src.advocate),
  };
}

/**
 * Flattens a pack into the key space mappings refer to:
 *   court.state, case.caseType, advocate.enrollmentNo,
 *   petitioner.0.name, respondent.1.address, act.0.section,
 *   petitioner.count, respondent.count, act.count
 * Dates are kept as ISO yyyy-mm-dd; the extension formats per field.
 */
export function buildFillValues(pack) {
  const p = normalizePack(pack);
  const out = {};
  for (const [k, v] of Object.entries(p.court)) out[`court.${k}`] = v;
  for (const [k, v] of Object.entries(p.case)) out[`case.${k}`] = typeof v === "boolean" ? (v ? "yes" : "no") : v;
  for (const [k, v] of Object.entries(p.advocate)) out[`advocate.${k}`] = v;
  p.petitioners.forEach((party, i) => {
    for (const [k, v] of Object.entries(party)) out[`petitioner.${i}.${k}`] = v;
  });
  p.respondents.forEach((party, i) => {
    for (const [k, v] of Object.entries(party)) out[`respondent.${i}.${k}`] = v;
  });
  p.acts.forEach((a, i) => {
    out[`act.${i}.act`] = a.act;
    out[`act.${i}.section`] = a.section;
  });
  out["petitioner.count"] = String(p.petitioners.length);
  out["respondent.count"] = String(p.respondents.length);
  out["act.count"] = String(p.acts.length);
  return out;
}

// Every key a mapping may bind to (used by the extension's recorder picker).
export function fillKeyCatalog() {
  const keys = [];
  COURT_FIELDS.forEach((f) => keys.push({ key: `court.${f.key}`, label: `Court · ${f.label}` }));
  CASE_FIELDS.forEach((f) => keys.push({ key: `case.${f.key}`, label: `Case · ${f.label}` }));
  ADVOCATE_FIELDS.forEach((f) => keys.push({ key: `advocate.${f.key}`, label: `Advocate · ${f.label}` }));
  PARTY_FIELDS.forEach((f) => keys.push({ key: `party.{i}.${f.key}`, label: `Party (current) · ${f.label}` }));
  keys.push({ key: "act.{i}.act", label: "Act (current row) · Act name" });
  keys.push({ key: "act.{i}.section", label: "Act (current row) · Section" });
  return keys;
}

// Flags values that look like Aadhaar numbers anywhere in the pack. Lexifyi
// does not keep Aadhaar numbers — the advocate types them on the portal.
export function findAadhaarLike(pack) {
  const hits = [];
  const re = /(^|\D)[2-9]\d{3}\s?\d{4}\s?\d{4}(\D|$)/;
  const visit = (obj, path) => {
    if (obj === null || obj === undefined) return;
    if (typeof obj === "string") {
      if (re.test(obj) && !/^\d{10}$/.test(obj.replace(/\s/g, "")) && !/^\+?91/.test(obj)) hits.push(path);
      return;
    }
    if (Array.isArray(obj)) return obj.forEach((v, i) => visit(v, `${path}.${i}`));
    if (typeof obj === "object") for (const [k, v] of Object.entries(obj)) visit(v, path ? `${path}.${k}` : k);
  };
  visit(pack, "");
  return hits;
}
