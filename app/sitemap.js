import { getActs, actPath } from "@/lib/public/acts";
import { getPosts } from "@/lib/public/blog";
import { abs, BLOG_CATEGORIES } from "@/lib/public/site";

// /sitemap.xml: home, blog, every published post and every Act.
// Section pages are in /bare-acts-sections/sitemap/<n>.xml (see robots.js).
export const revalidate = 3600;

export default async function sitemap() {
  const [posts, acts] = await Promise.all([getPosts(), getActs()]);
  const now = new Date();
  return [
    { url: abs("/"), lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: abs("/blog"), lastModified: posts[0]?.updated_at || now, changeFrequency: "daily", priority: 0.9 },
    { url: abs("/bare-acts"), changeFrequency: "weekly", priority: 0.9 },
    ...Object.keys(BLOG_CATEGORIES).map((c) => ({ url: abs(`/blog/category/${c}`), changeFrequency: "daily", priority: 0.8 })),
    ...posts.map((p) => ({ url: abs(`/blog/${p.slug}`), lastModified: p.updated_at || p.published_at || undefined, changeFrequency: "weekly", priority: 0.9 })),
    ...acts.map((a) => ({ url: abs(actPath(a)), changeFrequency: "monthly", priority: a.status === "repealed" ? 0.5 : 0.8 })),
  ];
}
