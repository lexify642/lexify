import "server-only";
import { cache } from "react";
import { marked } from "marked";
import { publicDb, readAll } from "./site";

const LIST_COLS = "slug,title,category,description,keywords,cover_image,author,published_at,updated_at,related_act_id,related_section_id";

export const getPosts = cache(async ({ category, limit } = {}) => {
  const sb = publicDb();
  if (!sb) return [];
  const build = () => {
    let q = sb.from("lx_blog_posts").select(LIST_COLS).eq("status", "published").order("published_at", { ascending: false, nullsFirst: false });
    if (category) q = q.eq("category", category);
    return q;
  };
  if (limit) {
    const { data } = await build().limit(limit);
    return data || [];
  }
  return readAll(build);
});

export const getPost = cache(async (slug) => {
  const sb = publicDb();
  if (!sb) return null;
  const { data } = await sb.from("lx_blog_posts").select("*").eq("slug", slug).eq("status", "published").maybeSingle();
  return data || null;
});

export const getPostsForSection = cache(async (sectionId, actId) => {
  const sb = publicDb();
  if (!sb) return [];
  const { data } = await sb
    .from("lx_blog_posts")
    .select(LIST_COLS)
    .eq("status", "published")
    .or(`related_section_id.eq.${sectionId},and(related_act_id.eq.${actId},related_section_id.is.null)`)
    .order("published_at", { ascending: false })
    .limit(6);
  return data || [];
});

export const getPostsForAct = cache(async (actId) => {
  const sb = publicDb();
  if (!sb) return [];
  const { data } = await sb.from("lx_blog_posts").select(LIST_COLS).eq("status", "published").eq("related_act_id", actId).order("published_at", { ascending: false }).limit(12);
  return data || [];
});

/**
 * Markdown → HTML, plus a table of contents from the ## headings.
 * Posts are written by admins only, but raw HTML is still dropped so a
 * pasted snippet can never inject scripts into the public site.
 */
export function renderMarkdown(md) {
  const toc = [];
  const used = new Set();
  const renderer = new marked.Renderer();
  renderer.html = () => "";
  renderer.heading = function ({ tokens, depth }) {
    const text = this.parser.parseInline(tokens);
    const plain = text.replace(/<[^>]+>/g, "");
    let id = plain.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "section";
    while (used.has(id)) id += "-x";
    used.add(id);
    if (depth === 2 || depth === 3) toc.push({ id, text: plain, depth });
    return `<h${depth} id="${id}">${text}</h${depth}>\n`;
  };
  renderer.link = function ({ href, title, tokens }) {
    const text = this.parser.parseInline(tokens);
    const safe = /^(https?:|\/|#|mailto:)/i.test(href || "") ? href : "#";
    const ext = /^https?:/i.test(safe);
    return `<a href="${String(safe).replace(/"/g, "%22")}"${title ? ` title="${String(title).replace(/"/g, "&quot;")}"` : ""}${ext ? ' target="_blank" rel="noopener"' : ""}>${text}</a>`;
  };
  const html = marked.parse(String(md || ""), { renderer, gfm: true, breaks: false, async: false });
  return { html, toc };
}

/** Minutes to read, for the article header. */
export const readingTime = (md) => Math.max(1, Math.round(String(md || "").split(/\s+/).length / 220));
