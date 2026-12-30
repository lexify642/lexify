// Admin content types. Each field has the label used in the Excel sheets; `col` is the database column,
// and fields without a column are kept in the row's `extra` JSON (so every Excel column is stored and editable).
// Field: [label, col | null (extra key = slug of label), type?]  type: text | long | number | date

const slug = (s) => s.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 60);
const F = (label, col = null, type = "text") => ({ label, col, key: col || slug(label), extra: !col, type });

export const REF = [F("Status", null), F("Reference link(s)", null, "long"), F("Why this reference (source explained)", null, "long")];

export const FEATURES = {
  blog: {
    key: "blog", label: "Blog (public website)", singular: "Blog post", table: "lx_blog_posts", pk: "slug", order: "title",
    title: (r) => r.title || r.slug, sub: (r) => [r.category, r.keywords].filter(Boolean), badge: (r) => r.status, search: ["title", "slug", "keywords", "category"],
    sections: [
      { title: "Post", fields: [F("URL slug (e.g. bail-application-format)", "slug"), F("Title (put the main search phrase first)", "title"),
        F("Category: drafting | bare-acts | law-questions | news", "category"), F("Status: draft | published", "status"),
        F("Meta description (about 150 characters, shown in Google)", "description", "long"), F("Target searches (comma separated)", "keywords", "long"),
        F("Article (Markdown: ## for headings, - for lists)", "body", "long"), F("FAQs (lines starting Q: and A:)", "faqs", "long")] },
      { title: "Links & details", fields: [F("Related Act ID (e.g. CEN-2023-46)", "related_act_id"), F("Related Section ID (e.g. CEN-2023-46:S480)", "related_section_id"),
        F("Cover image URL", "cover_image"), F("Author", "author"), F("Published at (filled in automatically when published)", "published_at")] },
    ],
  },
  acts: {
    key: "acts", label: "Bare Acts", singular: "Act", table: "lx_acts", pk: "act_id", order: "title",
    title: (r) => r.title, sub: (r) => [r.short_code, r.year, r.jurisdiction].filter(Boolean), badge: (r) => r.status,
    search: ["title", "short_code", "act_id"],
    sections: [
      { title: "Act details", fields: [F("Act ID", "act_id"), F("Title", "title"), F("Short code", "short_code"), F("Year", "year", "number"), F("Act No.", "act_no"),
        F("Date of assent", "date_of_assent"), F("Ministry / Department", "ministry"), F("Jurisdiction", "jurisdiction"), F("Status", "status"), F("Status note", "status_note", "long"),
        F("Replaced by", "replaced_by"), F("Number of sections", "section_count", "number"), F("Source PDF", "source_pdf"), F("Marathi PDF", "marathi_pdf")] },
    ],
    children: [{
      key: "sections", label: "Chapters & sections", table: "lx_sections", fk: "act_id", pk: "section_id", order: "seq",
      title: (r) => `${r.number ? `s. ${r.number}` : r.kind || ""} ${r.title || ""}`.trim(), sub: (r) => r.chapter,
      newId: (parent, row) => `${parent.act_id}:S${String(row.number || Date.now()).replace(/[^\w.()-]/g, "")}`,
      fields: [F("Sr / order", "seq", "number"), F("Kind (section / article / schedule)", "kind"), F("Chapter No"), F("Chapter Title", "chapter"), F("Section No", "number"), F("Section Title", "title"),
        F("Heading on Section Page"), F("Section text", "text", "long"), F("Sub-sections / Numbered clauses", null, "long"), F("Clauses (a), (b)…", null, "long"),
        F("Sub-clauses (i), (ii)...", null, "long"), F("Provisos", null, "long"), F("Explanations", null, "long"), F("Exceptions", null, "long"), F("Illustrations", null, "long"),
        F("Footnotes", "footnotes", "long"), F("Side / Margin Notes", null, "long"), F("Text as passed", "text_as_passed", "long"), F("Section ID", "section_id")],
    }],
  },
  elements: {
    key: "elements", label: "Element Library", singular: "Offence", table: "lx_offences", pk: "element_id", order: "element_id",
    title: (r) => r.offence, sub: (r) => [r.act && `${r.act} s. ${r.section}`, r.chapter].filter(Boolean), badge: (r) => r.extra?.status,
    search: ["offence", "section", "element_id", "chapter"],
    sections: [{ title: "Offence", fields: [F("Sr"), F("Act", "act"), F("Act ID", "act_id"), F("Section", "section"), F("Section ID", "section_id"), F("Offence", "offence", "long"), F("Chapter", "chapter"),
      F("Punishment", "punishment", "long"), F("Cognizable?", "cognizable"), F("Bailable?", "bailable"), F("Triable by", "triable_by"), F("Compoundable?", "compoundable"), F("Compoundable by", "compoundable_by"),
      F("Compounding basis"), F("IPC equivalent", "old_equivalent"), F("Key practice points", "practice_points", "long"), F("Related provisions", "related"), F("Classification source", null, "long"),
      F("BNSS First Schedule entry (as printed)", null, "long"), F("Lexifyi ID", "element_id"), ...REF] }],
    children: [
      { key: "ingredients", label: "Ingredients", table: "lx_ingredients", fk: "element_id", pk: "rid", order: "no", title: (r) => `${r.no || ""}. ${r.ingredient || ""}`,
        fields: [F("Ingredient no.", "no", "number"), F("Ingredient (what the prosecution / plaintiff must prove)", "ingredient", "long"), F("Evidence needed", "evidence", "long"), F("Lexifyi ID", "cite"), F("Status", "status"), F("Reference link(s)", null, "long"), F("Why this reference (source explained)", null, "long")] },
      { key: "defences", label: "Defences", table: "lx_defences", fk: "element_id", pk: "rid", order: "rid", title: (r) => r.defence,
        fields: [F("Section"), F("Offence"), F("Defence", "defence", "long"), F("Legal basis", "basis"), F("Status", "status"), F("Reference link(s)", null, "long"), F("Why this reference (source explained)", null, "long")] },
      { key: "presumptions", label: "Presumptions / burden of proof", table: "lx_presumptions", fk: "element_id", pk: "rid", order: "rid", title: (r) => r.presumption,
        fields: [F("Section"), F("Offence"), F("Presumption / burden of proof", "presumption", "long"), F("Statutory basis", "basis"), F("Status", "status"), F("Reference link(s)", null, "long"), F("Why this reference (source explained)", null, "long")] },
    ],
  },
  dictionary: {
    key: "dictionary", label: "Law Dictionary", singular: "Term", table: "lx_terms", pk: "term_id", order: "term",
    title: (r) => r.term, sub: (r) => [r.kind, r.hindi, r.marathi].filter(Boolean), badge: (r) => r.status, search: ["term", "meaning", "term_id"],
    sections: [{ title: "Term", fields: [F("ID", "term_id"), F("Term", "term"), F("Core word"), F("Kind", "kind"), F("Meaning (English)", "meaning", "long"), F("Source of meaning", "meaning_source"), F("Source dictionary ID"),
      F("Hindi", "hindi"), F("Marathi", "marathi"), F("Gujarati", "gujarati"), F("Explanation (Lexifyi)", "explanation", "long"), F("Illustration (Lexifyi)", "illustration", "long"),
      F("Statutory definition (the defining clause, verbatim)", "statutory_definition", "long"), F("Defined in (Act, section)", "defined_in"), F("Used in (Act, section – as printed in the glossaries)", null, "long"),
      F("Judgments mentioning (headnote / keywords)", null, "long"), F("Leading judgments (most cited) – citation and file", "leading_judgments", "long"), F("Glossary page (to verify the translation)"), F("Text check"), F("Status", "status")] }],
  },
  clauses: {
    key: "clauses", label: "Clause Bank", singular: "Clause", table: "lx_clauses", pk: "clause_id", order: "clause_id",
    title: (r) => r.name || r.clause_id, sub: (r) => [r.language, r.category, r.type].filter(Boolean), badge: (r) => r.status, search: ["name", "clause_id", "type", "category"],
    sections: [
      { title: "Clause", fields: [F("clause_id", "clause_id"), F("language", "language"), F("clause_category", "category"), F("clause_type", "type"), F("clause_name", "name"), F("clause_position"), F("clause_domain"),
        F("clause_text", "text", "long"), F("version"), F("risk_level", "risk_level"), F("party_favorability"), F("common_negotiation_point", null, "long"), F("dispute_frequency"), F("case_law_linked", null, "long"),
        F("clause_status", "status"), F("last_update")] },
      { title: "Classification & source", fields: [F("category_abbreviation"), F("clause_type_abbreviation"), F("clause_name_abbreviation"), F("sequence_number"), F("document_type", "document_type"),
        F("source_document"), F("source_folder"), F("law_area", "law_area"), F("used_in_templates", null, "long"), F("clause_no_in_file"), F("duplicate_of"), F("file_path"), F("source_paragraphs"),
        F("total_clauses_in_file"), F("repeat_count"), F("repeated_at"), F("english_source_file"), F("english_source_text", null, "long"), F("English clause ID", "english_clause_id"), F("Court / forum", "court_or_forum"), F("Statutory basis", "statutory_basis")] },
      { title: "Review & corrections", fields: [F("error_found"), F("error_type"), F("error_details", null, "long"), F("corrected_clause_text", null, "long"), F("law_update_note", "law_update_note", "long"),
        F("drafting_checks", null, "long"), F("fit_for_filing"), F("review_colour"), F("review_flags (Lexifyi data check 23-11-2026)", null, "long"), F("builder_document"), F("builder_slot"), F("piece_status"),
        F("merged_into"), F("updated_to"), F("outdated_status"), F("correction_log (24-11-2026)", null, "long"), F("Other IDs with the same text", "also_ids")] },
    ],
  },
  fees: {
    key: "fees", label: "Court Fee", singular: "Fee slab", table: "lx_fee_bands", pk: "band_id", order: "jurisdiction",
    title: (r) => `${r.jurisdiction} — ${r.fee_table}`, sub: (r) => [`Slab ${r.band_no}`, `₹${r.value_from ?? 0} – ${r.value_to ?? "…"}`, `Fee ₹${r.fee_inr}`], badge: (r) => r.status, search: ["jurisdiction", "fee_table"],
    sections: [{ title: "Fee slab", fields: [F("Band ID", "band_id"), F("State / forum", "jurisdiction"), F("Fee table", "fee_table"), F("Slab no.", "band_no", "number"), F("Value from (₹)", "value_from", "number"),
      F("Value up to (₹)", "value_to", "number"), F("Court fee (₹)", "fee_inr", "number"), F("Rule beyond last slab", "beyond_rule", "long"), F("Legal basis", "legal_basis", "long"), F("Status", "status"), F("Source URL", "source_url")] }],
  },
  limitation: {
    key: "limitation", label: "Limitation", singular: "Limitation entry", table: "lx_limitation", pk: "lim_id", order: "category",
    title: (r) => r.proceeding, sub: (r) => [r.category, r.period_text, r.provision].filter(Boolean), badge: (r) => r.status, search: ["proceeding", "provision", "category"],
    sections: [{ title: "Limitation", fields: [F("ID", "lim_id"), F("Scope", "scope"), F("State / UT", "state_ut"), F("Category", "category"), F("Proceeding", "proceeding", "long"), F("Provision", "provision"),
      F("Period (number)", "period_value", "number"), F("Period unit", "period_unit"), F("Period (as written)", "period_text"), F("Time begins from", "time_begins_from", "long"), F("Condonation", "condonation", "long"),
      F("Status", "status"), F("Source", "source", "long")] }],
  },
};

export const FEATURE_LIST = Object.values(FEATURES);

// Excel header → field (by label, column name or slug).
export function fieldForHeader(fields, header) {
  const h = String(header || "").trim().toLowerCase();
  const sh = slug(header || "");
  return fields.find((f) => f.label.toLowerCase() === h || (f.col && f.col.toLowerCase() === h) || f.key === sh) || null;
}

// A row read from Excel → { column: value, extra: {...} } (unknown headers are kept in extra too).
export function rowFromSheet(fields, obj, base = {}) {
  const out = { ...base };
  const extra = { ...(base.extra || {}) };
  for (const [h, v] of Object.entries(obj)) {
    const f = fieldForHeader(fields, h);
    const empty = v === undefined || v === null || v === "";
    if (f && f.col) out[f.col] = empty ? null : v; // same columns on every row, so a batch upsert never blanks other data
    else if (!empty) extra[f ? f.key : slug(h) || h] = v;
  }
  if (Object.keys(extra).length) out.extra = extra;
  return out;
}

export const getVal = (row, f) => (f.col ? row?.[f.col] : row?.extra?.[f.key]);
export function setVal(row, f, v) {
  if (f.col) return { ...row, [f.col]: v };
  return { ...row, extra: { ...(row.extra || {}), [f.key]: v } };
}
export const allFields = (feature) => feature.sections.flatMap((s) => s.fields);
