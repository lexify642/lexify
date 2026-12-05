// Drafts the Title Search Report and Title Certificate (English / Marathi) from the advocate-confirmed data.
// Format follows the usual bank / institutional pattern used in Maharashtra. Output is plain text with
// headings marked by lines in CAPS, ready for the Word / print export.

import { DOC_TYPES, NATURE_LABEL as NL_EN, NATURE_LABEL_MR } from "./parse";
let NATURE_LABEL = NL_EN;

const fmtDate = (d) => {
  if (!d) return "—";
  const [y, m, dd] = String(d).split("-");
  return dd && m && y ? `${dd}/${m}/${y}` : d;
};
const rs = (n) => (n || n === 0 ? `Rs. ${Number(n).toLocaleString("en-IN")}/-` : "—");
const MR_DIGITS = "०१२३४५६७८९";
const mrNum = (s) => String(s).replace(/[0-9]/g, (d) => MR_DIGITS[+d]);

function scheduleLines(p, lang) {
  const mr = lang === "mr";
  const L = mr
    ? [["जिल्हा", p.district], ["तालुका", p.taluka], ["गाव / मौजे", p.village], ["सर्व्हे / गट / न.भू. क्र.", p.survey], ["हिस्सा क्र.", p.hissa], ["क्षेत्रफळ", p.area], ["मालमत्तेचे वर्णन", p.description], ["चतुःसीमा", p.boundaries]]
    : [["District", p.district], ["Taluka", p.taluka], ["Village / Mouje", p.village], ["Survey / Gat / CTS No.", p.survey], ["Hissa No.", p.hissa], ["Area", p.area], ["Description", p.description], ["Boundaries", p.boundaries]];
  return L.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
}

function docList(docs, lang) {
  return docs.map((d, i) => {
    const f = d.fields || {};
    const bits = [lang === "mr" ? (DOC_TYPES[d.type] || d.type).replace(/^.*\((.+)\)$/, "$1") : DOC_TYPES[d.type] || d.type];
    if (f.nature) bits.push(NATURE_LABEL[f.nature]);
    if (f.date || f.registeredOn) bits.push((lang === "mr" ? "दि. " : "dated ") + fmtDate(f.registeredOn || f.date));
    if (f.docNo) bits.push((lang === "mr" ? "दस्त क्र. " : "Doc. No. ") + f.docNo + (f.sro ? ", " + f.sro : ""));
    return `${i + 1}. ${bits.filter(Boolean).join(", ")} (${d.name})`;
  });
}

function chainLines(chain, lang) {
  if (!chain.length) return [lang === "mr" ? "हस्तांतरणाचे दस्त उपलब्ध नाहीत." : "No instruments of transfer were produced."];
  return chain.map((l, i) => {
    const by = l.from.join(", ") || "—", to = l.to.join(", ") || "—";
    if (lang === "mr") {
      return `${i + 1}. दि. ${fmtDate(l.date)} रोजी ${by} यांनी ${to} यांच्या नावे ${NATURE_LABEL[l.nature] || l.natureLabel}${l.docNo ? ` (दस्त क्र. ${l.docNo}${l.sro ? ", " + l.sro : ""})` : ""}${l.consideration ? `, मोबदला ${rs(l.consideration)}` : ""} करून दिले${l.registered ? " व ते नोंदणीकृत आहे" : " (नोंदणी तपशील उपलब्ध नाही)"}.`;
    }
    return `${i + 1}. By ${NATURE_LABEL[l.nature] || l.natureLabel} dated ${fmtDate(l.date)}${l.docNo ? ` registered at Sr. No. ${l.docNo}${l.sro ? " in the office of " + l.sro : ""}` : l.registered ? "" : " (registration particulars not available)"}, ${by} transferred the property to ${to}${l.consideration ? ` for a consideration of ${rs(l.consideration)}` : ""}.`;
  });
}

function revenueLines(docs, lang) {
  const out = [];
  for (const d of docs.filter((x) => x.type === "satbara" || x.type === "propertyCard")) {
    const f = d.fields || {};
    if (lang === "mr") {
      out.push(`${d.name}: भोगवटादार — ${(f.holders || []).join(", ") || "—"}; भूधारणा — ${f.tenure || "—"}; क्षेत्र — ${f.area || "—"}; कुळ — ${f.tenant || "नाही"}; इतर अधिकार — ${f.otherRights || "नाही"}${(f.mutations || []).length ? `; फेरफार क्र. ${f.mutations.join(", ")}` : ""}.`);
    } else {
      out.push(`${d.name}: Holder(s) — ${(f.holders || []).join(", ") || "—"}; tenure — ${f.tenure || "—"}; area — ${f.area || "—"}; tenant — ${f.tenant || "nil"}; other rights — ${f.otherRights || "nil"}${(f.mutations || []).length ? `; mutation entries ${f.mutations.join(", ")}` : ""}.`);
    }
  }
  return out.length ? out : [lang === "mr" ? "७/१२ उतारा / मालमत्ता पत्रक सादर केलेले नाही." : "No 7/12 extract / property card was produced."];
}

function searchLines(p, docs, lang) {
  const mr = lang === "mr";
  const lines = [];
  lines.push(mr
    ? `दुय्यम निबंधक कार्यालय${p.sro ? " (" + p.sro + ")" : ""} येथील नोंदींचा शोध मागील ${mrNum(p.searchYears || 30)} वर्षांसाठी${p.searchFrom ? ` (${p.searchFrom} ते ${p.searchTo || "आजपर्यंत"})` : ""} घेतला.`
    : `Search of the records of the Sub-Registrar${p.sro ? ", " + p.sro : ""} was taken for the last ${p.searchYears || 30} years${p.searchFrom ? ` (${p.searchFrom} to ${p.searchTo || "date"})` : ""}${p.searchReceipt ? `, vide receipt ${p.searchReceipt}` : ""}.`);
  const c = docs.find((d) => d.type === "cersai");
  lines.push(c ? (mr ? `CERSAI शोध: ${c.fields?.found ? "बोजा आढळला — " + (c.fields.lenders || []).join(", ") : "कोणताही बोजा नोंद नाही"}.` : `CERSAI search: ${c.fields?.found ? "security interest found — " + (c.fields.lenders || []).join(", ") : "no security interest registered"}.`)
    : (mr ? "CERSAI शोध अहवाल सादर नाही." : "CERSAI search report: not produced."));
  const ct = docs.filter((d) => d.type === "court");
  lines.push(ct.length ? (mr ? `न्यायालयीन शोध (eCourts): ${ct.map((d) => d.fields?.found ? (d.fields.caseNos || d.fields.cnrs || []).join(", ") || "प्रकरण आढळले" : "प्रकरण आढळले नाही").join("; ")}.` : `Litigation search (eCourts): ${ct.map((d) => d.fields?.found ? (d.fields.caseNos || []).concat(d.fields.cnrs || []).join(", ") || "case(s) found" : "no case found").join("; ")}.`)
    : (mr ? "न्यायालयीन शोध अहवाल सादर नाही." : "Litigation search: not produced."));
  return lines;
}

function observationLines(flags, lang) {
  const keep = flags.filter((f) => f.status === "confirmed" || f.status === "open");
  if (!keep.length) return [lang === "mr" ? "कोणतीही प्रतिकूल बाब आढळली नाही." : "No adverse observation."];
  return keep.map((f, i) => `${i + 1}. ${f.text}${f.note ? " " + f.note : ""} [${lang === "mr" ? f.citeMr || f.cite : f.cite}]${f.status === "open" ? (lang === "mr" ? " (तपासणी बाकी)" : " (to be verified)") : ""}`);
}
function resolvedLines(flags, lang) {
  return flags.filter((f) => f.status === "resolved").map((f) => `- ${f.title}: ${f.note || (lang === "mr" ? "निरसन झाले" : "resolved")}.`);
}

export function isClear(flags) {
  return !flags.some((f) => (f.status === "confirmed" || f.status === "open") && f.severity === "high");
}

function sigBlock(p, lang) {
  const mr = lang === "mr";
  return [
    "",
    `${mr ? "ठिकाण" : "Place"}: ${p.place || p.taluka || "—"}`,
    `${mr ? "दिनांक" : "Date"}: ${fmtDate(p.reportDate || new Date().toISOString().slice(0, 10))}`,
    "",
    "",
    `(${p.advocateName || (mr ? "वकिलाचे नाव" : "Advocate")})`,
    mr ? "वकील" : "Advocate",
    p.enrolment ? `${mr ? "सनद क्र." : "Enrolment No."} ${p.enrolment}` : "",
    p.advocateAddress || "",
  ].filter((x, i, a) => x !== "" || a[i - 1] !== "");
}

export function buildReport({ property: p = {}, docs = [], chain = [], flags = [], lang = "en" }) {
  const mr = lang === "mr";
  NATURE_LABEL = mr ? NATURE_LABEL_MR : NL_EN;
  const clear = isClear(flags);
  const H = (s) => ["", s.toUpperCase(), ""];
  const lines = [];
  if (mr) {
    lines.push(`प्रति,`, p.addressee || "—", "", `विषय: ${p.village || ""} येथील ${p.survey ? "स.नं./गट नं. " + p.survey : "मिळकत"} या मिळकतीचा मालकी हक्क शोध अहवाल${p.owners ? " — मालक: " + p.owners : ""}`, p.reference ? `संदर्भ: ${p.reference}` : "");
    lines.push("", `महोदय,`, `आपल्या विनंतीनुसार खालील मिळकतीच्या मालकी हक्काची तपासणी मी केली असून माझा अहवाल पुढीलप्रमाणे आहे.`);
    lines.push(...H("१. मिळकतीचे वर्णन"), ...scheduleLines(p, lang));
    lines.push(...H("२. तपासलेली कागदपत्रे"), ...docList(docs, lang));
    lines.push(...H("३. शोध"), ...searchLines(p, docs, lang));
    lines.push(...H("४. मालकी हक्काची साखळी"), ...chainLines(chain, lang));
    lines.push(...H("५. महसूल अभिलेख"), ...revenueLines(docs, lang));
    lines.push(...H("६. निरीक्षणे"), ...observationLines(flags, lang));
    const r = resolvedLines(flags, lang); if (r.length) lines.push("", "निरसन झालेल्या बाबी:", ...r);
    lines.push(...H("७. अभिप्राय"));
    lines.push(clear
      ? `वरील कागदपत्रे व शोधाच्या आधारे, माझ्या मते ${p.owners || "वर नमूद मालक"} यांचा वरील मिळकतीवर स्पष्ट, विक्रीयोग्य व बोजारहित मालकी हक्क आहे${p.purpose ? ` आणि ${p.purpose} साठी मिळकत स्वीकारण्यास हरकत नाही` : ""}.`
      : `वरील निरीक्षणांतील बाबींचे निरसन झाल्यावरच ${p.owners || "मालक"} यांचा मालकी हक्क स्पष्ट व विक्रीयोग्य मानता येईल. तोपर्यंत अभिप्राय सशर्त आहे.`);
    lines.push(...H("८. मर्यादा"), "हा अहवाल सादर केलेल्या कागदपत्रांच्या प्रती व उपलब्ध सार्वजनिक नोंदींवर आधारित आहे. मूळ कागदपत्रांची पडताळणी, प्रत्यक्ष स्थळ पाहणी व मोजणी केलेली नाही. नोंदी फाटलेल्या / उपलब्ध नसल्यास त्याची जबाबदारी लेखकावर नाही.");
  } else {
    lines.push("To,", p.addressee || "—", "", `Sub: Report on title in respect of ${p.survey ? "Survey / Gat / CTS No. " + p.survey : "the property"}${p.village ? " at village " + p.village : ""}${p.taluka ? ", Tq. " + p.taluka : ""}${p.district ? ", Dist. " + p.district : ""}${p.owners ? " — owner(s): " + p.owners : ""}`, p.reference ? `Ref: ${p.reference}` : "");
    lines.push("", "Sir / Madam,", "As requested, I have investigated the title of the property described below on the basis of the documents produced and the searches taken. My report is as follows.");
    lines.push(...H("1. Description of the property"), ...scheduleLines(p, lang));
    lines.push(...H("2. Documents perused"), ...docList(docs, lang));
    lines.push(...H("3. Searches taken"), ...searchLines(p, docs, lang));
    lines.push(...H("4. Flow of title"), ...chainLines(chain, lang));
    lines.push(...H("5. Revenue / municipal records"), ...revenueLines(docs, lang));
    lines.push(...H("6. Observations"), ...observationLines(flags, lang));
    const r = resolvedLines(flags, lang); if (r.length) lines.push("", "Points resolved:", ...r);
    lines.push(...H("7. Opinion"));
    lines.push(clear
      ? `On the basis of the documents perused and the searches taken, I am of the opinion that ${p.owners || "the owner(s) named above"} ${/,|and/.test(p.owners || "") ? "have" : "has"} a clear and marketable title to the said property, free from encumbrances${p.purpose ? `, and the property may be accepted for ${p.purpose}` : ""}.`
      : `The title of ${p.owners || "the owner(s)"} can be treated as clear and marketable only after compliance with the observations above. Until then this opinion is conditional.`);
    lines.push(...H("8. Limitations"), "This report is based on copies of documents produced and on public records available at the time of search. Originals have not been verified, and no site inspection or measurement has been made. The advocate is not responsible for entries in torn, missing or unavailable records.");
  }
  lines.push(...sigBlock(p, lang));
  return lines.filter((x) => x !== undefined).join("\n").replace(/\n{3,}/g, "\n\n");
}

export function buildCertificate({ property: p = {}, chain = [], flags = [], lang = "en" }) {
  const mr = lang === "mr";
  NATURE_LABEL = mr ? NATURE_LABEL_MR : NL_EN;
  const clear = isClear(flags);
  const last = [...chain].reverse().find((l) => l.transfer && l.to.length);
  const lines = [];
  if (mr) {
    lines.push("मालकी हक्क प्रमाणपत्र", "", "मी याद्वारे प्रमाणित करतो/करते की, खालील परिशिष्टात वर्णन केलेल्या मिळकतीच्या मालकी हक्काची तपासणी मी सादर कागदपत्रे व मागील " + mrNum(p.searchYears || 30) + " वर्षांच्या शोधाच्या आधारे केली आहे.");
    if (last) lines.push("", `मिळकत ${last.to.join(", ")} यांनी दि. ${fmtDate(last.date)} रोजीच्या ${NATURE_LABEL[last.nature]}${last.docNo ? " (दस्त क्र. " + last.docNo + ")" : ""} द्वारे संपादित केली.`);
    lines.push("", clear ? `माझ्या मते ${p.owners || "मालक"} यांचा सदर मिळकतीवर स्पष्ट, विक्रीयोग्य व बोजारहित मालकी हक्क आहे.` : `माझ्या शोध अहवालातील निरीक्षणांचे निरसन झाल्यानंतरच ${p.owners || "मालक"} यांचा मालकी हक्क स्पष्ट मानता येईल.`);
    lines.push("", "परिशिष्ट", ...scheduleLines(p, lang));
  } else {
    lines.push("TITLE CERTIFICATE", "", `I hereby certify that I have investigated the title of the property described in the Schedule below on the basis of the documents produced and searches taken for the last ${p.searchYears || 30} years.`);
    if (last) lines.push("", `The property was acquired by ${last.to.join(", ")} under ${NATURE_LABEL[last.nature]} dated ${fmtDate(last.date)}${last.docNo ? " registered at Sr. No. " + last.docNo + (last.sro ? ", " + last.sro : "") : ""}.`);
    lines.push("", clear
      ? `In my opinion the title of ${p.owners || "the owner(s)"} to the said property is clear and marketable and free from encumbrances${p.purpose ? `, and the property can be accepted for ${p.purpose}` : ""}.`
      : `In my opinion the title of ${p.owners || "the owner(s)"} will be clear and marketable only upon compliance with the observations in my search report of even date.`);
    lines.push("", "THE SCHEDULE ABOVE REFERRED TO", ...scheduleLines(p, lang));
  }
  lines.push(...sigBlock(p, lang));
  return lines.join("\n");
}
