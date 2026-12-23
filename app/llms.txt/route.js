import { getActs, actPath, actShort } from "@/lib/public/acts";
import { getPosts } from "@/lib/public/blog";
import { abs, BLOG_CATEGORIES, SITE_NAME, SITE_TAGLINE } from "@/lib/public/site";

// /llms.txt: a plain-Markdown map of the site for AI assistants and answer
// engines (llmstxt.org), pointing them at our best pages first.
export const revalidate = 3600;

export async function GET() {
  const [acts, posts] = await Promise.all([getActs(), getPosts()]);
  const live = acts.filter((a) => a.status !== "repealed");
  const lines = [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_TAGLINE}. Full text of Indian bare acts section by section (BNS, BNSS, BSA, IPC, CrPC, CPC, the Constitution and more) with punishment, bail classification and old-law ↔ new-law equivalents, plus legal draft formats with drafting guides and plain-English answers to legal questions.`,
    "",
    "Section pages follow one pattern: /bare-acts/<act-name-year>/section-<number> (articles of the Constitution use article-<number>).",
    "",
    "## Main pages",
    `- [Bare Acts of India](${abs("/bare-acts")}): every Act, linked to each of its sections`,
    `- [Blog](${abs("/blog")}): all articles`,
    ...Object.entries(BLOG_CATEGORIES).map(([k, c]) => `- [${c.label}](${abs(`/blog/category/${k}`)}): ${c.blurb}`),
    "",
  ];
  for (const [k, c] of Object.entries(BLOG_CATEGORIES)) {
    const ps = posts.filter((p) => p.category === k);
    if (!ps.length) continue;
    lines.push(`## ${c.label}`, ...ps.map((p) => `- [${p.title}](${abs(`/blog/${p.slug}`)})${p.description ? `: ${p.description}` : ""}`), "");
  }
  lines.push("## Bare acts", ...live.map((a) => `- [${a.title}${a.short_code ? ` (${actShort(a)})` : ""}](${abs(actPath(a))})`), "");
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
