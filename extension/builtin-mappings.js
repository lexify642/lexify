// Built-in mappings for the SYNTHETIC practice portal only
// (http://localhost:3000/efiling-test/portal.html). They let the whole flow
// be tried end-to-end without a real court portal. Real portal mappings are
// never shipped in the extension: they are taught with "Teach this page"
// and stored in Lexifyi (efiling_mappings).
(function (root) {
  const party = (p) => [
    { key: "party.{i}.kind", target: `id:${p}_type`, kind: "select", label: "Party type" },
    { key: "party.{i}.name", target: `id:${p}_name`, kind: "text", label: "Name" },
    { key: "party.{i}.relation", target: `id:${p}_relation`, kind: "select", label: "Relation", optional: true },
    { key: "party.{i}.relativeName", target: `id:${p}_father`, kind: "text", label: "Father / husband name" },
    { key: "party.{i}.age", target: `id:${p}_age`, kind: "text", label: "Age" },
    { key: "party.{i}.gender", target: `id:${p}_gender`, kind: "select", label: "Gender" },
    { key: "party.{i}.address", target: `id:${p}_address`, kind: "textarea", label: "Address" },
    { key: "party.{i}.state", target: `id:${p}_state`, kind: "select", label: "State" },
    { key: "party.{i}.district", target: `id:${p}_district`, kind: "select", label: "District", waitForOptionsMs: 4000 },
    { key: "party.{i}.taluka", target: `id:${p}_taluka`, kind: "text", label: "Taluka" },
    { key: "party.{i}.pincode", target: `id:${p}_pincode`, kind: "text", label: "PIN code" },
    { key: "party.{i}.mobile", target: `id:${p}_mobile`, kind: "text", label: "Mobile" },
    { key: "party.{i}.email", target: `id:${p}_email`, kind: "text", label: "Email" },
  ];
  const uploadsFor = (fileId, typeId) =>
    [
      ["main", "Plaint"],
      ["vakalatnama", "Vakalatnama"],
      ["affidavit", "Affidavit"],
      ["list_of_documents", "List of Documents"],
      ["annexure", "Annexure"],
      ["court_fee", "Court Fee Receipt"],
      ["application", "Interim Application"],
      ["id_proof", "Other"],
      ["other", "Other"],
    ].map(([docGroup, typeValue]) => ({ docGroup, target: `id:${fileId}`, typeTarget: `id:${typeId}`, typeValue }));

  const S = "synthetic";
  const BUILTIN_MAPPINGS = [
    {
      portal: S,
      pageKey: "court-selection",
      version: "built-in",
      source: "built-in",
      mapping: {
        match: { urlIncludes: ["page=court"], textIncludes: ["Select Court"] },
        fields: [
          { key: "court.state", target: "id:state", kind: "select", label: "State" },
          { key: "court.district", target: "id:district", kind: "select", label: "District", waitForOptionsMs: 4000 },
          { key: "court.establishment", target: "id:establishment", kind: "select", label: "Court establishment", waitForOptionsMs: 4000 },
          { key: "case.caseType", target: "id:case_type", kind: "select", label: "Case type" },
        ],
        uploads: [],
      },
    },
    { portal: S, pageKey: "petitioner", version: "built-in", source: "built-in", mapping: { match: { urlIncludes: ["page=petitioner"], textIncludes: ["Petitioner Details"] }, repeat: "petitioner", fields: party("pet"), uploads: [] } },
    { portal: S, pageKey: "respondent", version: "built-in", source: "built-in", mapping: { match: { urlIncludes: ["page=respondent"], textIncludes: ["Respondent Details"] }, repeat: "respondent", fields: party("res"), uploads: [] } },
    {
      portal: S,
      pageKey: "case-details",
      version: "built-in",
      source: "built-in",
      mapping: {
        match: { urlIncludes: ["page=case"], textIncludes: ["Case Details"] },
        fields: [
          { key: "case.causeOfActionDate", target: "id:cause_date", kind: "date", dateFormat: "dd-mm-yyyy", label: "Cause of action date" },
          { key: "case.valuation", target: "id:valuation", kind: "text", label: "Valuation" },
          { key: "case.courtFee", target: "id:court_fee", kind: "text", label: "Court fee" },
          { key: "case.natureOfSuit", target: "id:subject", kind: "text", label: "Subject" },
          { key: "case.reliefSought", target: "id:relief", kind: "textarea", label: "Relief sought" },
          { key: "case.urgent", target: "id:urgent", kind: "checkbox", label: "Urgent" },
          { key: "case.remarks", target: "id:remarks", kind: "textarea", label: "Remarks", optional: true },
        ],
        uploads: [],
      },
    },
    {
      portal: S,
      pageKey: "act-section",
      version: "built-in",
      source: "built-in",
      mapping: {
        match: { urlIncludes: ["page=acts"], textIncludes: ["Act / Section"] },
        repeat: "act",
        fields: [
          { key: "act.{i}.act", target: "id:act", kind: "select", label: "Act" },
          { key: "act.{i}.section", target: "id:section", kind: "text", label: "Section" },
        ],
        uploads: [],
      },
    },
    {
      portal: S,
      pageKey: "advocate",
      version: "built-in",
      source: "built-in",
      mapping: {
        match: { urlIncludes: ["page=advocate"], textIncludes: ["Advocate Details"] },
        fields: [
          { key: "advocate.name", target: "id:adv_name", kind: "text", label: "Advocate name" },
          { key: "advocate.enrollmentNo", target: "id:adv_enrol", kind: "text", label: "Enrolment no." },
          { key: "advocate.mobile", target: "id:adv_mobile", kind: "text", label: "Mobile" },
          { key: "advocate.email", target: "id:adv_email", kind: "text", label: "Email" },
        ],
        uploads: [],
      },
    },
    { portal: S, pageKey: "upload", version: "built-in", source: "built-in", mapping: { match: { urlIncludes: ["page=upload"], textIncludes: ["Upload Documents"] }, fields: [], uploads: uploadsFor("doc_file", "doc_type") } },
    { portal: S, pageKey: "acknowledgement", version: "built-in", source: "built-in", mapping: { match: { urlIncludes: ["page=ack"], textIncludes: ["Acknowledgement"] }, fields: [], uploads: [], ack: { textSelector: "#ack-box" } } },
    {
      portal: S,
      pageKey: "dashboard",
      version: "built-in",
      source: "built-in",
      mapping: {
        match: { urlIncludes: ["page=list"], textIncludes: ["My e-Filings"] },
        fields: [],
        uploads: [],
        status: { rowSelector: "#filings tbody tr", efilingNoCell: "td:nth-child(2)", statusCell: "td:nth-child(5) .status" },
      },
    },
    { portal: S, pageKey: "defect-view", version: "built-in", source: "built-in", mapping: { match: { urlIncludes: ["page=defects"], textIncludes: ["Defects / Objections"] }, fields: [], uploads: [], defects: { itemSelector: "#defect-list li" } } },
    { portal: S, pageKey: "defect-cure", version: "built-in", source: "built-in", mapping: { match: { urlIncludes: ["page=cure"], textIncludes: ["Re-upload Cured Documents"] }, fields: [], uploads: uploadsFor("cure_file", "cure_doc_type") } },
  ];

  root.LEX_BUILTIN_MAPPINGS = BUILTIN_MAPPINGS;
  if (typeof module !== "undefined" && module.exports) module.exports = { BUILTIN_MAPPINGS };
})(typeof globalThis !== "undefined" ? globalThis : this);
