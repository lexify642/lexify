import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { publicDb, readAll } from "./site";

// Readable, keyword-rich URLs for the public bare-act pages:
//   /bare-acts/bharatiya-nyaya-sanhita-2023
//   /bare-acts/bharatiya-nyaya-sanhita-2023/section-103
// These are what people type into Google ("section 103 bns"), so the words
// belong in the URL rather than ids like CEN-2023-45:S103.

export const slugify = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

function actBaseSlug(a) {
  let s = slugify(a.title).replace(/^the-/, "");
  if (a.year && !s.includes(String(a.year))) s = `${s}-${a.year}`;
  return s || slugify(a.act_id);
}

const KIND_WORD = { SECTION: "section", ARTICLE: "article", RULE: "rule", ORDER: "order", SCHEDULE: "schedule", REGULATION: "regulation" };
export const kindWord = (kind) => KIND_WORD[String(kind || "SECTION").toUpperCase()] || "provision";
export const kindLabel = (kind) => {
  const w = kindWord(kind);
  return w.charAt(0).toUpperCase() + w.slice(1);
};

/** All acts with their slugs, in-force first. */
// Cached across requests for a day (tag "public-acts"): crawlers can hit
// thousands of section pages, and the act list rarely changes.
const loadActs = unstable_cache(async () => {
  const sb = publicDb();
  if (!sb) return [];
  const rows = await readAll(() =>
    sb.from("lx_acts").select("act_id,title,year,short_code,jurisdiction,status,status_note,replaced_by,section_count,act_no,date_of_assent,ministry,source_pdf").order("title"),
  );
  const seen = new Map();
  return rows.map((a) => {
    let slug = actBaseSlug(a);
    if (seen.has(slug)) slug = `${slug}-${slugify(a.act_id)}`;
    seen.set(slug, true);
    return { ...a, slug };
  });
}, ["public-acts-v1"], { revalidate: 86400, tags: ["public-acts"] });
export const getActs = cache(() => loadActs());

export const getActBySlug = cache(async (slug) => (await getActs()).find((a) => a.slug === slug) || null);
export const getActById = cache(async (id) => (await getActs()).find((a) => a.act_id === id) || null);

/** Sections of an act (no text) with their slugs, in order. */
const loadSectionIndex = unstable_cache(async (actId) => {
  const sb = publicDb();
  if (!sb) return [];
  const rows = await readAll(() => sb.from("lx_sections").select("section_id,seq,kind,number,title,chapter").eq("act_id", actId).order("seq"));
  return withSectionSlugs(rows);
}, ["public-section-index-v1"], { revalidate: 86400, tags: ["public-acts"] });
export const getSectionIndex = cache((actId) => loadSectionIndex(actId));

export function withSectionSlugs(rows) {
  const seen = new Set();
  return rows.map((s) => {
    const word = kindWord(s.kind);
    // "Schedule" / "Article 21" → drop the repeated kind word from the number
    const num = slugify(String(s.number || "").replace(new RegExp(`^\\s*${word}\\b\\.?`, "i"), ""));
    let slug = num ? `${word}-${num}` : word;
    if (seen.has(slug)) slug = `${slug}-${s.seq ?? slugify(s.section_id)}`;
    seen.add(slug);
    return { ...s, slug };
  });
}

export const actPath = (act) => `/bare-acts/${act.slug}`;
export const sectionPath = (act, sec) => `/bare-acts/${act.slug}/${sec.slug}`;

/** Public URL for a section id (used by blog posts and old↔new law links). */
export async function sectionHref(sectionId) {
  if (!sectionId) return null;
  const actId = String(sectionId).split(":")[0];
  const act = await getActById(actId);
  if (!act) return null;
  const sec = (await getSectionIndex(actId)).find((s) => s.section_id === sectionId);
  return sec ? sectionPath(act, sec) : actPath(act);
}

/** "BNS" / "Bharatiya Nyaya Sanhita" — the name people use in searches. */
export const actShort = (act) => act?.short_code || String(act?.title || "").replace(/^The\s+/i, "").replace(/,\s*\d{4}$/, "");
