import Link from "next/link";
import { abs, jsonLd, categoryLabel } from "@/lib/public/site";

export function JsonLd({ data }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(data) }} />;
}

/** Visible breadcrumbs + BreadcrumbList schema (Google shows these in results). */
export function Breadcrumbs({ items }) {
  const all = [{ label: "Home", href: "/" }, ...items];
  return (
    <>
      <nav className="pb-crumbs" aria-label="Breadcrumb">
        {all.map((it, i) => (
          <span key={i}>
            {i > 0 && <span className="pb-sep">/</span>}
            {it.href && i < all.length - 1 ? <Link href={it.href}>{it.label}</Link> : <span aria-current={i === all.length - 1 ? "page" : undefined}>{it.label}</span>}
          </span>
        ))}
      </nav>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: all.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.label, ...(it.href ? { item: abs(it.href) } : {}) })),
        }}
      />
    </>
  );
}

export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");

export function PostCard({ p }) {
  return (
    <Link href={`/blog/${p.slug}`} className="pb-card">
      <span className="pb-tag">{categoryLabel(p.category)}</span>
      <h3>{p.title}</h3>
      {p.description && <p>{p.description}</p>}
      <span className="pb-meta">{fmtDate(p.published_at)}</span>
    </Link>
  );
}

export function Faqs({ faqs, title = "Frequently asked questions" }) {
  if (!faqs?.length) return null;
  return (
    <section className="pb-faq" id="faq">
      <h2>{title}</h2>
      {faqs.map((f, i) => (
        <details key={i} open={i < 3}>
          <summary>{f.q}</summary>
          <p>{f.a}</p>
        </details>
      ))}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
        }}
      />
    </section>
  );
}

export function Cta() {
  return (
    <aside className="pb-cta">
      <b>Draft it in minutes with LEXIFYI</b>
      <p>Court-ready templates, the full bare act, old-law equivalents and case law in one workspace for advocates.</p>
      <Link href="/login" className="pb-btn">Open LEXIFYI</Link>
    </aside>
  );
}

export const Disclaimer = () => (
  <p className="pb-disclaimer">
    This page is for general information and is not legal advice. Laws change; check the current official text and speak to an advocate about your own facts.
  </p>
);
