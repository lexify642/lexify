import Link from "next/link";
import { notFound } from "next/navigation";
import { getPost, getPosts, renderMarkdown, readingTime } from "@/lib/public/blog";
import { getActById, sectionHref, actPath, actShort } from "@/lib/public/acts";
import { abs, clip, parseFaqs, categoryLabel, siteUrl, SITE_NAME } from "@/lib/public/site";
import { LOGO_URL } from "@/lib/brand";
import { Breadcrumbs, JsonLd, Faqs, Cta, Disclaimer, fmtDate } from "@/components/public/PublicUi";

export const revalidate = 3600;
export const dynamicParams = true;
export async function generateStaticParams() {
  return []; // built on first visit, then cached (ISR)
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const p = await getPost(slug);
  if (!p) return { title: "Article not found", robots: { index: false } };
  const description = p.description || clip(p.body);
  const url = abs(`/blog/${p.slug}`);
  return {
    title: p.title,
    description,
    keywords: p.keywords || undefined,
    alternates: { canonical: url },
    authors: [{ name: p.author || `${SITE_NAME} Legal Team` }],
    openGraph: {
      type: "article", url, title: p.title, description,
      publishedTime: p.published_at || undefined, modifiedTime: p.updated_at || undefined,
      images: p.cover_image ? [p.cover_image] : undefined,
    },
    twitter: { card: "summary_large_image", title: p.title, description },
  };
}

export default async function BlogPost({ params }) {
  const { slug } = await params;
  const p = await getPost(slug);
  if (!p) notFound();

  const { html, toc } = renderMarkdown(p.body);
  const faqs = parseFaqs(p.faqs);
  const [act, secHref, more] = await Promise.all([
    p.related_act_id ? getActById(p.related_act_id) : null,
    p.related_section_id ? sectionHref(p.related_section_id) : null,
    getPosts({ category: p.category, limit: 7 }),
  ]);
  const related = more.filter((x) => x.slug !== p.slug).slice(0, 5);
  const url = abs(`/blog/${p.slug}`);
  const description = p.description || clip(p.body);

  return (
    <>
      <Breadcrumbs items={[{ label: "Blog", href: "/blog" }, { label: categoryLabel(p.category), href: `/blog/category/${p.category}` }, { label: p.title }]} />
      <div className="pb-article">
        <article>
          <div className="pb-eyebrow">{categoryLabel(p.category)}</div>
          <h1>{p.title}</h1>
          {p.description && <p className="pb-lede">{p.description}</p>}
          <div className="pb-byline">
            By {p.author || `${SITE_NAME} Legal Team`} · {p.updated_at && p.updated_at !== p.published_at ? <>Updated {fmtDate(p.updated_at)}</> : fmtDate(p.published_at)} · {readingTime(p.body)} min read
          </div>
          {(secHref || act) && (
            <div className="pb-note">
              Read the law: {secHref && <Link href={secHref} style={{ fontWeight: 600 }}>the full section text</Link>}
              {secHref && act && " · "}
              {act && <Link href={actPath(act)} style={{ fontWeight: 600 }}>{actShort(act)} bare act</Link>}
            </div>
          )}
          <div className="pb-prose" dangerouslySetInnerHTML={{ __html: html }} />
          <Faqs faqs={faqs} />
          <Disclaimer />
        </article>

        <aside className="pb-aside">
          {toc.length > 2 && (
            <div className="pb-box">
              <h4>On this page</h4>
              <ul>{toc.map((t) => <li key={t.id} className={t.depth === 3 ? "lv3" : ""}><a href={`#${t.id}`}>{t.text}</a></li>)}</ul>
            </div>
          )}
          <Cta />
          {related.length > 0 && (
            <div className="pb-box">
              <h4>Related</h4>
              <ul>{related.map((r) => <li key={r.slug}><Link href={`/blog/${r.slug}`}>{r.title}</Link></li>)}</ul>
            </div>
          )}
        </aside>
      </div>

      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Article",
          mainEntityOfPage: { "@type": "WebPage", "@id": url },
          headline: p.title,
          description,
          keywords: p.keywords || undefined,
          articleSection: categoryLabel(p.category),
          image: p.cover_image || undefined,
          datePublished: p.published_at || undefined,
          dateModified: p.updated_at || p.published_at || undefined,
          inLanguage: "en-IN",
          author: { "@type": "Organization", name: p.author || `${SITE_NAME} Legal Team`, url: abs("/") },
          publisher: { "@type": "Organization", "@id": `${siteUrl()}/#org`, name: SITE_NAME, logo: { "@type": "ImageObject", url: LOGO_URL } },
        }}
      />
    </>
  );
}
