// Turns the text of an uploaded record (Index-II, 7/12, property card, deed, CERSAI or eCourts printout)
// into structured fields. Deterministic and conservative: anything it cannot read is left blank for the
// advocate to fill in. Works on English and Marathi (Devanagari) text, including OCR output.

const DEV_DIGITS = "०१२३४५६७८९";
export function toAsciiDigits(s) {
  return String(s || "").replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)));
}
const clean = (s) => toAsciiDigits(s).replace(/[ \t]+/g, " ").replace(/‌|‍/g, "").trim();

export const DOC_TYPES = {
  index2: "Index-II (सूची क्र. २)",
  satbara: "7/12 extract (सातबारा)",
  ferfar: "Mutation entry (फेरफार)",
  propertyCard: "Property card (मालमत्ता पत्रक)",
  deed: "Deed / agreement",
  cersai: "CERSAI search report",
  court: "Court case search (eCourts)",
  searchReceipt: "Search receipt / fee challan",
  other: "Other document",
};

// Nature of transaction → our canonical type. Order matters: most specific first.
const NATURE = [
  ["mortgage", /गहाण|mortgage|hypothecat|deposit of title|बोजा|equitable mortgage|memorandum of (entry|deposit)/i],
  ["release", /हक्क\s*सोड|हक्कसोड|release deed|relinquish/i],
  ["gift", /बक्षीस|दान\s*पत्र|दानपत्र|gift deed/i],
  ["partition", /वाटणी|विभाजन|partition/i],
  ["will", /मृत्युपत्र|इच्छापत्र|\bwill\b|probate|letters of administration/i],
  ["poa", /कुलमुखत्यार|मुखत्यारपत्र|power of attorney/i],
  ["agreement", /करारनामा|विक्री\s*करार|agreement (for|to) sale|agreement to sell|साठेखत/i],
  ["lease", /भाडेपट्टा|लीज|lease deed|leave and licen[cs]e|लिव्ह/i],
  ["exchange", /अदलाबदल|exchange deed/i],
  ["conveyance", /खरेदी\s*खत|खरेदीखत|विक्रीपत्र|sale deed|conveyance|deed of sale/i],
  ["heirship", /वारस|heirship|succession|varas/i],
  ["court", /हुकूमनामा|decree|court order|न्यायालय/i],
];
export function natureOf(text) {
  const t = String(text || "");
  for (const [k, re] of NATURE) if (re.test(t)) return k;
  return "";
}
export const NATURE_LABEL_MR = {
  conveyance: "खरेदीखत", gift: "बक्षीसपत्र", release: "हक्कसोड पत्र", partition: "वाटणीपत्र", will: "मृत्युपत्र", poa: "कुलमुखत्यारपत्र",
  agreement: "विक्रीचा करारनामा", lease: "भाडेपट्टा", exchange: "अदलाबदल पत्र", mortgage: "गहाणखत / बोजा", heirship: "वारस नोंद", court: "न्यायालयीन हुकूमनामा", "": "—",
};
export const NATURE_LABEL = {
  conveyance: "Sale deed / conveyance", gift: "Gift deed", release: "Release / relinquishment deed", partition: "Partition",
  will: "Will / probate", poa: "Power of attorney", agreement: "Agreement for sale", lease: "Lease / licence", exchange: "Exchange",
  mortgage: "Mortgage / charge", heirship: "Heirship / succession mutation", court: "Court decree / order", "": "—",
};
// Natures that pass ownership (used to build the chain of title).
export const TRANSFER_NATURES = new Set(["conveyance", "gift", "release", "partition", "will", "heirship", "court", "exchange"]);

export function detectType(text, fileName = "") {
  const t = String(text || "") + " " + fileName;
  if (/सूची\s*क्र(\.|मांक)?\s*[2२]|index\s*-?\s*(ii|2)\b|दुय्यम निबंधक/i.test(t) && /(दस्त|document)/i.test(t)) return "index2";
  if (/cersai|central registry of securitisation|security interest/i.test(t)) return "cersai";
  if (/cnr|case status|ecourts|petitioner|respondent|याचिकाकर्ता|next hearing/i.test(t) && !/७\/१२|7\s*\/\s*12/.test(t)) return "court";
  if (/(गाव\s*नमुना\s*(सात|7|७))|(7\s*\/\s*12|७\s*\/\s*१२)|सातबारा|अधिकार\s*अभिलेख|भोगवटादाराचे नाव|occupant/i.test(t)) return "satbara";
  if (/गाव\s*नमुना\s*(सहा|6|६)|फेरफार\s*(नोंद|क्र)|mutation entry/i.test(t)) return "ferfar";
  if (/मालमत्ता\s*पत्रक|property card|city survey|नगर भूमापन/i.test(t)) return "propertyCard";
  if (/challan|चलन|receipt no|पावती/i.test(t) && t.length < 1500) return "searchReceipt";
  if (natureOf(t)) return "deed";
  return "other";
}

// ---------- dates, money, names ----------
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
export function parseDate(s) {
  const t = toAsciiDigits(s);
  let m = t.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})\b/);
  if (m) return iso(+m[3], +m[2], +m[1]);
  m = t.match(/\b(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})\b/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = t.match(/\b(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})\b/);
  if (m && MONTHS[m[2].toLowerCase()]) return iso(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);
  return "";
}
function iso(y, mo, d) {
  if (y < 1850 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return "";
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
export function parseMoney(s) {
  const m = toAsciiDigits(s).replace(/,/g, "").match(/(\d{3,13})(\.\d+)?/);
  return m ? Number(m[1]) : null;
}
const HONORIFIC = /^(श्री(मती)?|सौ|कु|मे|मेसर्स|शेठ|स्व|कै|डॉ|shri|smt|mr|mrs|ms|m\/s|late|dr|kum)\.?\s+/i;
export function splitNames(s) {
  return clean(s)
    .replace(/[-–]\s*-\s*/g, " ")
    .split(/\s*(?:\n|;|\d+\)\s*|\(\d+\)|\band\b|\s+व\s+|,(?=\s*(?:श्री|सौ|कु|shri|smt|mr|mrs|m\/s)))\s*/i)
    .map((x) => x.replace(/वय\s*[:\-]?\s*\d+.*$/, "").replace(/(पत्ता|address|पॅन|pan)[\s\S]*$/i, "").replace(/[-:–]+$/, "").trim())
    .filter((x) => x.length > 2 && !/^(नाव|name|पक्षकार)/i.test(x));
}
// Name comparison that tolerates honorifics, initials and order ("Patil Ramesh Ganpat" ~ "Ramesh G. Patil").
export function nameKey(n) {
  return clean(n).toLowerCase().replace(HONORIFIC, "").replace(/[.\-,()]/g, " ").split(/\s+/).filter((w) => w.length > 1).sort();
}
export function sameParty(a, b) {
  const A = nameKey(a), B = nameKey(b);
  if (!A.length || !B.length) return false;
  const hit = A.filter((w) => B.includes(w)).length;
  return hit >= Math.min(2, Math.min(A.length, B.length));
}
const isDev = (s) => /[ऀ-ॿ]/.test(s || "");
// Names in different scripts (Marathi record vs English deed) cannot be compared reliably.
export function comparable(listA = [], listB = []) {
  return listA.some((a) => listB.some((b) => isDev(a) === isDev(b)));
}
export function anyOverlap(listA = [], listB = []) {
  return listA.some((a) => listB.some((b) => sameParty(a, b)));
}

// ---------- Index-II ----------
// Standard layout: (1) विलेखाचा प्रकार (2) मोबदला (3) बाजारभाव (4) भू-मापन… (5) क्षेत्रफळ (6) आकारणी
// (7) करून देणाऱ्याचे नाव (8) करून घेणाऱ्याचे नाव (9) करून दिल्याचा दिनांक (10) नोंदणीचा दिनांक
// (11) अनुक्रमांक, खंड व पृष्ठ (12) मुद्रांक शुल्क (13) नोंदणी शुल्क
function between(t, a, b) {
  const re = new RegExp(`\\(\\s*${a}\\s*\\)([\\s\\S]*?)(?=\\(\\s*${b}\\s*\\)|$)`);
  const m = t.match(re);
  return m ? m[1].replace(/^[^:：]*[:：]\s*/, "").trim() : "";
}
export function parseIndex2(raw) {
  const t = toAsciiDigits(raw);
  const out = { type: "index2" };
  const g = (re) => (t.match(re) || [])[1]?.trim() || "";
  out.sro = g(/दुय्यम\s*निबंधक\s*[:：]?\s*([^\n]+)/) || g(/sub\s*registrar\s*[:：]?\s*([^\n]+)/i);
  out.docNo = g(/दस्त\s*क्र(?:मांक)?\.?\s*[:：]?\s*([0-9]{1,6}\s*\/\s*[0-9]{4})/) || g(/document\s*no\.?\s*[:：]?\s*([0-9]{1,6}\s*\/\s*[0-9]{4})/i) || g(/\b([0-9]{1,6}\/(19|20)[0-9]{2})\b/);
  out.village = g(/गावाचे\s*नाव\s*[:：]?\s*([^\n(]+)/) || g(/village\s*[:：]?\s*([^\n(]+)/i);
  const nature = between(t, 1, 2);
  out.natureText = nature.split("\n")[0].slice(0, 120);
  out.nature = natureOf(nature) || natureOf(t.slice(0, 800));
  out.consideration = parseMoney(between(t, 2, 3));
  out.marketValue = parseMoney(between(t, 3, 4));
  out.property = clean(between(t, 4, 5)).slice(0, 600);
  out.area = clean(between(t, 5, 6)).slice(0, 160);
  out.from = splitNames(between(t, 7, 8));
  out.to = splitNames(between(t, 8, 9));
  out.executedOn = parseDate(between(t, 9, 10));
  out.registeredOn = parseDate(between(t, 10, 11));
  out.volumePage = clean(between(t, 11, 12)).slice(0, 80);
  out.stampDuty = parseMoney(between(t, 12, 13));
  out.regFee = parseMoney(between(t, 13, 14));
  out.surveyNos = surveyNumbers(out.property || t);
  out.registered = true;
  out.date = out.registeredOn || out.executedOn || parseDate(t);
  return out;
}

// ---------- 7/12 ----------
export function surveyNumbers(t) {
  const s = toAsciiDigits(t);
  const set = new Set();
  for (const re of [/(?:भू\s*-?\s*मापन|सर्व्हे|स\.?\s*नं|गट)\s*(?:क्र(?:मांक)?|नं|नंबर)?\.?\s*[:：]?\s*([0-9]+(?:\s*\/\s*[0-9A-Za-zअ-ह]+)*)/g,
    /(?:survey|s\.?\s*no|gat|cts|city survey)\s*(?:no\.?|number)?\s*[:：]?\s*([0-9]+(?:\s*\/\s*[0-9A-Za-z]+)*)/gi]) {
    let m; while ((m = re.exec(s))) set.add(m[1].replace(/\s+/g, ""));
  }
  return [...set].slice(0, 8);
}
export function parseSatbara(raw) {
  const t = toAsciiDigits(raw);
  const g = (re) => (t.match(re) || [])[1]?.trim() || "";
  const out = { type: "satbara" };
  const STOP = "(?=\\s+(?:तालुका|जिल्हा|गाव|ता\\.|जि\\.|taluka|district|village)\\s*[:：]|\\s*[,\\n]|$)";
  const lab = (l) => g(new RegExp(`${l}\\s*[:：]\\s*([^\\n,]+?)${STOP}`, "i"));
  out.village = lab("गाव") || lab("village");
  out.taluka = lab("तालुका") || lab("taluka");
  out.district = lab("जिल्हा") || lab("district");
  out.surveyNos = surveyNumbers(t);
  const tenure = g(/भूधारणा\s*पद्धती\s*[:：]?\s*([^\n]+)/) || g(/(भोगवटादार\s*वर्ग\s*-?\s*[12][^\n]*)/) || g(/(occupant\s*class\s*-?\s*[12i]+)/i);
  out.tenure = tenure.slice(0, 80);
  out.tenureClass = /वर्ग\s*-?\s*2|class\s*-?\s*(2|ii)\b/i.test(tenure || t) ? 2 : /वर्ग\s*-?\s*1|class\s*-?\s*(1|i)\b/i.test(tenure || t) ? 1 : null;
  const holderBlock = g(/भोगवटादाराचे\s*नाव\s*[:：]?\s*([\s\S]{0,700}?)(?:कुळाचे|खंड|इतर\s*अधिकार|सीमा|$)/) || g(/occupant'?s?\s*name\s*[:：]?\s*([\s\S]{0,500}?)(?:tenant|other rights|$)/i);
  out.holders = splitNames(holderBlock.replace(/\(\s*\d+\s*\)/g, "\n").replace(/[0-9.]+\s*(हे|आर|चौ|आर\.?\s*चौ)[^\n]*/g, "")).slice(0, 20);
  out.tenant = clean(g(/कुळाचे\s*नाव[ \t]*[:：]?[ \t]*([^\n]*)/) || g(/tenant'?s?\s*name[ \t]*[:：]?[ \t]*([^\n]*)/i)).replace(/^[-–—]+$|^(नाही|nil|none)$/i, "");
  const area = t.match(/(\d+(?:\.\d+)?)\s*(हे(?:क्टर)?\.?\s*-?\s*आर|हे\.?|hectare|ha\b)/i) || t.match(/क्षेत्र\s*[:：]?\s*([0-9.]+)/);
  out.area = area ? area[0].trim() : "";
  out.areaHa = areaHectares(out.area);
  out.otherRights = clean(g(/इतर\s*अधिकार\s*[:：]?\s*([\s\S]{0,900}?)(?:\n\s*फेरफार\s*क्र|सीमा\s*आणि|गाव\s*नमुना\s*(बारा|12)|पिकाखालील|$)/) || g(/other\s*rights\s*[:：]?\s*([\s\S]{0,700}?)(?:boundar|crop|$)/i));
  const mut = new Set(); let m; const re = /(?:फेरफार|mutation)\s*(?:क्र(?:मांक)?|no)?\.?\s*[:：]?\s*\(?\s*([0-9]{1,6})/gi;
  while ((m = re.exec(t))) mut.add(m[1]);
  out.mutations = [...mut].slice(0, 30);
  out.encumbranceWords = (out.otherRights.match(/बोजा|कर्ज|गहाण|बँक|बॅंक|सोसायटी|पतसंस्था|loan|mortgage|charge|bank|society|tagai|तगाई/gi) || []);
  out.litigationWords = (t.match(/न्यायप्रविष्ट|दावा\s*क्र|वाद\s*क्र|stay|स्थगिती|lis pendens|court/gi) || []);
  out.tribalWords = (t.match(/आदिवासी|अनुसूचित\s*जमात|tribal|36\s*-?\s*अ|36A|कलम\s*36/gi) || []);
  out.restrictionWords = (t.match(/नवीन\s*शर्त|नियंत्रित\s*सत्ता\s*प्रकार|इनाम|वतन|महार\s*वतन|देवस्थान|सरकारी|शासकीय|गायरान|पुनर्वसन|restricted|inam|watan|government land|new tenure/gi) || []);
  out.minorWords = (t.match(/अज्ञान|अ\.?\s*पा\.?\s*क|अज्ञानपालक|minor|guardian/gi) || []);
  out.naWords = (t.match(/बिनशेती|अकृषिक|non[-\s]?agricultural|N\.?A\.?\s*(permission|order)/gi) || []);
  out.date = parseDate(g(/(?:दिनांक|date)\s*[:：]?\s*([0-9\/\-.]{8,10})/i)) || "";
  return out;
}
export function areaHectares(a) {
  const t = toAsciiDigits(a || "");
  let m = t.match(/(\d+)\s*[.\-]\s*(\d{1,2})\s*[.\-]\s*(\d{1,2})/); // 1.20.50 = 1 ha 20 R 50 sq.m
  if (m && /हे|ha|hect/i.test(t)) return +m[1] + +m[2] / 100 + +m[3] / 10000;
  m = t.match(/(\d+(?:\.\d+)?)\s*(हे|ha|hect)/i);
  if (m) return +m[1];
  m = t.match(/(\d+(?:\.\d+)?)\s*(चौ\.?\s*मी|sq\.?\s*m)/i);
  if (m) return +m[1] / 10000;
  m = t.match(/(\d+(?:\.\d+)?)\s*(चौ\.?\s*फूट|sq\.?\s*f)/i);
  if (m) return +m[1] * 0.0929 / 10000;
  return null;
}

// ---------- deeds, CERSAI, court ----------
export function parseDeed(raw) {
  const t = toAsciiDigits(raw);
  const out = { type: "deed" };
  out.nature = natureOf(t.slice(0, 1500)) || natureOf(t);
  out.natureText = NATURE_LABEL[out.nature] || "";
  out.date = parseDate(t.slice(0, 1500)) || parseDate(t);
  out.docNo = (t.match(/(?:दस्त\s*क्र(?:मांक)?|document\s*no\.?|registration\s*no\.?)\s*[:：]?\s*([0-9]{1,6}\s*\/\s*[0-9]{4})/i) || [])[1] || "";
  out.registered = !!out.docNo || /नोंदणी\s*क्र|registered\s*(at|before|with)|sub[-\s]?registrar|दुय्यम\s*निबंधक/i.test(t);
  out.consideration = parseMoney((t.match(/(?:मोबदला|किंमत|consideration|price)\s*(?:रु\.?|rs\.?|₹)?\s*([0-9,]{4,})/i) || [])[1] || "");
  out.surveyNos = surveyNumbers(t);
  const by = t.match(/(?:लिहून\s*देणार|विक्री\s*करणार|vendor|seller|donor|executant|transferor|releasor)s?\s*[:：\-]?\s*([\s\S]{0,300}?)(?:\n\n|लिहून\s*घेणार|खरेदी\s*करणार|purchaser|buyer|donee|transferee|releasee)/i);
  const to = t.match(/(?:लिहून\s*घेणार|खरेदी\s*करणार|purchaser|buyer|donee|transferee|releasee)s?\s*[:：\-]?\s*([\s\S]{0,300}?)(?:\n\n|ज्या\s*अर्थी|whereas|$)/i);
  out.from = by ? splitNames(by[1]).slice(0, 8) : [];
  out.to = to ? splitNames(to[1]).slice(0, 8) : [];
  out.minorWords = (t.match(/अज्ञान|minor|अ\.?\s*पा\.?\s*क|guardian/gi) || []);
  out.poaWords = (t.match(/कुलमुखत्यार|power of attorney|constituted attorney|through (his|her) attorney/gi) || []);
  return out;
}
export function parseCersai(raw) {
  const t = toAsciiDigits(raw);
  const none = /no\s*(records?|security interest)\s*(found|exist)|nil|record not found/i.test(t);
  const ids = [...new Set((t.match(/\b\d{12,}\b/g) || []))].slice(0, 10);
  const lenders = [...new Set((t.match(/([A-Z][A-Za-z&.\s]{2,60}(Bank|Finance|Housing|Financial|Co-?operative|Credit)[A-Za-z.\s]{0,30})/g) || []).map((x) => x.trim()))].slice(0, 6);
  return { type: "cersai", found: !none && (ids.length > 0 || lenders.length > 0), ids, lenders, date: parseDate(t) };
}
export function parseCourt(raw) {
  const t = toAsciiDigits(raw);
  const cnrs = [...new Set((t.match(/\b[A-Z]{4}\d{12}\b/g) || []))].slice(0, 10);
  const pending = /pending|प्रलंबित|next (hearing|date)/i.test(t);
  const none = /no\s*(records?|cases?)\s*found|record not found/i.test(t);
  const caseNos = [...new Set((t.match(/\b(?:R\.?C\.?S|S\.?C\.?S|Spl\.?\s*C\.?S|C\.?S|R\.?C\.?A|W\.?P|M\.?A|O\.?S)\.?\s*(?:No\.?)?\s*\d+\s*\/\s*\d{4}/gi) || []))].slice(0, 10);
  return { type: "court", found: !none && (cnrs.length > 0 || caseNos.length > 0), pending, cnrs, caseNos, date: parseDate(t) };
}

export function parseByType(type, text, fileName) {
  const tpe = type || detectType(text, fileName);
  switch (tpe) {
    case "index2": return parseIndex2(text);
    case "satbara": return parseSatbara(text);
    case "propertyCard": return { ...parseSatbara(text), type: "propertyCard" };
    case "ferfar": return { type: "ferfar", nature: natureOf(text), date: parseDate(text), mutations: parseSatbara(text).mutations, text: clean(text).slice(0, 500) };
    case "deed": return parseDeed(text);
    case "cersai": return parseCersai(text);
    case "court": return parseCourt(text);
    default: return { type: tpe, date: parseDate(text) };
  }
}
