// Official Maharashtra land-record portals that the Lexifyi Filing Assistant extension can help with.
// The advocate always logs in, solves the CAPTCHA and pays on the portal personally. The extension
// only fills the location fields (division / district / taluka / village / survey) and sends the
// document the advocate downloads back to this title search. Keep in sync with extension/config.js.

export const LAND_PORTALS = {
  satbara: {
    key: "satbara",
    label: "7/12, 8A, property card (Mahabhumi Bhulekh — free view)",
    short: "7/12 (free view)",
    url: "https://bhulekh.mahabhumi.gov.in/",
    kinds: ["satbara", "8a", "propertyCard"],
    note: "Free, unsigned view. The portal says it cannot be used for government or legal purposes — use it to read the record, then get the signed copy.",
  },
  dsatbara: {
    key: "dsatbara",
    label: "Digitally signed 7/12, 8A, ferfar, property card (Mahabhumi)",
    short: "Signed 7/12",
    url: "https://digitalsatbara.mahabhumi.gov.in/",
    kinds: ["satbara", "8a", "ferfar", "propertyCard"],
    note: "Paid, digitally signed copy valid for official use. Download each mutation (ferfar) number shown on the 7/12.",
  },
  igr_free: {
    key: "igr_free",
    label: "Index-II free search (IGR Maharashtra)",
    short: "Index-II (free)",
    url: "https://freesearchigrservice.maharashtra.gov.in/",
    kinds: ["index2"],
    note: "Free Index-II search of registered documents. Search year by year across the search period.",
  },
  igr_paid: {
    key: "igr_paid",
    label: "Index-II and document copies — paid eSearch (IGR Maharashtra)",
    short: "Index-II (paid)",
    url: "https://esearchigr.maharashtra.gov.in/portal/esearchlogin.aspx",
    kinds: ["index2"],
    note: "Paid search with copies of the registered documents. Login and payment are yours.",
  },
};

export const DOC_KIND_LABEL = {
  satbara: "7/12 extract", "8a": "8A extract", propertyCard: "Property card", ferfar: "Mutation (ferfar)", index2: "Index-II", other: "Other record",
};

// Revenue divisions — the Bhulekh portal asks for the division (विभाग) before the district.
export const DIVISIONS = {
  Konkan: ["Mumbai City", "Mumbai Suburban", "Thane", "Palghar", "Raigad", "Ratnagiri", "Sindhudurg"],
  Pune: ["Pune", "Satara", "Sangli", "Kolhapur", "Solapur"],
  Nashik: ["Nashik", "Dhule", "Nandurbar", "Jalgaon", "Ahmednagar", "Ahilyanagar"],
  Aurangabad: ["Aurangabad", "Chhatrapati Sambhajinagar", "Jalna", "Beed", "Latur", "Osmanabad", "Dharashiv", "Nanded", "Parbhani", "Hingoli"],
  Amravati: ["Amravati", "Akola", "Washim", "Buldhana", "Yavatmal"],
  Nagpur: ["Nagpur", "Wardha", "Bhandara", "Gondia", "Chandrapur", "Gadchiroli"],
};
export const DIVISION_MR = { Konkan: "कोकण", Pune: "पुणे", Nashik: "नाशिक", Aurangabad: "छत्रपती संभाजीनगर", Amravati: "अमरावती", Nagpur: "नागपूर" };

const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z]/g, "");
export function divisionOf(district) {
  const d = norm(district);
  if (!d) return "";
  for (const [div, list] of Object.entries(DIVISIONS)) if (list.some((x) => norm(x) === d)) return div;
  return "";
}

// What the extension is asked to do on the portal.
export function portalTask({ portal, searchKey, caseNo, p, kind }) {
  const P = LAND_PORTALS[portal];
  if (!P) throw new Error("Unknown portal");
  const division = divisionOf(p.district);
  return {
    v: 1,
    portal,
    url: P.url,
    searchKey,
    caseNo: caseNo || null,
    kind: kind || P.kinds[0],
    fields: {
      division,
      divisionMr: DIVISION_MR[division] || "",
      district: p.district || "",
      districtMr: p.districtMr || "",
      taluka: p.taluka || "",
      talukaMr: p.talukaMr || "",
      village: p.village || "",
      villageMr: p.villageMr || "",
      survey: [p.survey, p.hissa].filter(Boolean).join("/"),
      surveyOnly: p.survey || "",
      owner: String(p.owners || "").split(/[,;\n]/)[0]?.trim() || "",
      year: p.searchYearFrom || "",
    },
  };
}
