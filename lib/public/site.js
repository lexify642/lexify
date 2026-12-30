import "server-only";
import { createClient } from "@supabase/supabase-js";

// The public website (blog + bare acts) that Google and AI search tools read.
// It uses a cookie-less anon client so pages can be cached and served fast
// to crawlers; RLS (migration 0013) limits it to public law and published posts.

export const SITE_NAME = "LEXIFYI";
export const SITE_TAGLINE = "Bare acts, legal drafts and plain-English law for India";

/** Absolute site origin, no trailing slash. Set NEXT_PUBLIC_SITE_URL to your real domain. */
export function siteUrl() {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) ||
    "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}
export const abs = (path = "/") => `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;

let client;
export function publicDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  if (!client) client = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  return client;
}

/** Read every row of a query in pages of 1000 (PostgREST's row cap). */
export async function readAll(build, { max = 200000, step = 1000 } = {}) {
  const out = [];
  for (let from = 0; from < max; from += step) {
    const { data, error } = await build().range(from, from + step - 1);
    if (error || !data?.length) break;
    out.push(...data);
    if (data.length < step) break;
  }
  return out;
}

export const BLOG_CATEGORIES = {
  drafting: { label: "Legal Drafts & Formats", blurb: "Ready formats with step-by-step drafting guides: bail applications, legal notices, affidavits, agreements and more." },
  "bare-acts": { label: "Bare Acts Explained", blurb: "Sections of Indian law explained in plain English, with punishment, bail and the old-law equivalent." },
  "law-questions": { label: "Law Questions Answered", blurb: "Short, clear answers to the legal questions people search for most." },
  news: { label: "Legal Updates", blurb: "New laws, amendments and important judgments, explained." },
};
export const categoryLabel = (c) => BLOG_CATEGORIES[c]?.label || "Articles";

/** Plain text for meta descriptions. */
export function clip(text, n = 155) {
  const s = String(text || "").replace(/[#*_`>\[\]]/g, "").replace(/\s+/g, " ").trim();
  if (s.length <= n) return s;
  const cut = s.slice(0, n);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), n - 20))}…`;
}

/** "Q: …\nA: …" blocks → [{ q, a }]. */
export function parseFaqs(text) {
  const out = [];
  let cur = null;
  for (const line of String(text || "").split(/\r?\n/)) {
    const q = line.match(/^\s*Q[:.)]\s*(.+)$/i);
    const a = line.match(/^\s*A[:.)]\s*(.*)$/i);
    if (q) { cur = { q: q[1].trim(), a: "" }; out.push(cur); }
    else if (a && cur) cur.a = a[1].trim();
    else if (cur && line.trim()) cur.a = `${cur.a}${cur.a ? "\n" : ""}${line.trim()}`;
  }
  return out.filter((f) => f.q && f.a);
}

/** <script type="application/ld+json"> safe string. */
export const jsonLd = (obj) => JSON.stringify(obj).replace(/</g, "\\u003c");
