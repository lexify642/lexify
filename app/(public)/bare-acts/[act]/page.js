import Link from "next/link";
import { notFound } from "next/navigation";
import { getActBySlug, getActById, getSectionIndex, actPath, sectionPath, actShort, kindLabel } from "@/lib/public/acts";
import { getPostsForAct } from "@/lib/public/blog";
import { abs } from "@/lib/public/site";
import { Breadcrumbs, JsonLd, PostCard, Cta } from "@/components/public/PublicUi";

export const revalidate = 86400;
export const dynamicParams = true;
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }) {
  const { act: slug } = await params;
  const act = await getActBySlug(slug);
  if (!act) return { title: "Act not found", robots: { index: false } };
  const short = actShort(act);
  const abbr = act.short_code ? ` (${act.short_code})` : "";
  return {
    title: `${act.title}${abbr}: Bare Act, All Sections`,
    description: `Read the ${act.title}${abbr} bare act free: all ${act.section_count || ""} sections with full text, chapter-wise index, amendments${act.status === "repealed" ? " and the law that replaced it" : ""}. Search any section of ${short}.`.replace(/\s+/g, " "),
    alternates: { canonical: abs(actPath(act)) },
  };
}

export default async function ActPage({ params }) {
  const { act: slug } = await params;
  const act = await getActBySlug(slug);
  if (!act) notFound();
  const [secs, posts, replacedBy] = await Promise.all([getSectionIndex(act.act_id), getPostsForAct(act.act_id), act.replaced_by ? getActById(act.replaced_by) : null]);
  const short = actShort(act);

  const groups = [];
  secs.forEach((s) => {
    const ch = s.chapter || "";
    if (!groups.length || groups[groups.length - 1].ch !== ch) groups.push({ ch, items: [] });
    groups[groups.length - 1].items.push(s);
  });

  return (
    <>
      <Breadcrumbs items={[{ label: "Bare Acts", href: "/bare-acts" }, { label: short }]} />
      <div className="pb-hero">
        <div className="pb-eyebrow">{act.jurisdiction === "maharashtra" ? "Maharashtra" : act.jurisdiction === "constitution" ? "Constitution" : "Central Act"}{act.year ? ` · ${act.year}` : ""}</div>
        <h1>{act.title}{act.short_code ? ` (${act.short_code})` : ""}</h1>
        <p>{[act.act_no, act.date_of_assent && `Enacted ${act.date_of_assent}`, act.ministry, secs.length && `${secs.length} provisions`].filter(Boolean).join(" · ")}</p>
      </div>
      {act.status === "repealed" && (
        <div className="pb-note warn">
          <b>This Act has been repealed.</b> {act.status_note}{" "}
          {replacedBy && <>Read the current law: <Link href={actPath(replacedBy)} style={{ fontWeight: 600 }}>{replacedBy.title}</Link>.</>}
        </div>
      )}
      <div className="pb-article">
        <div>
          {groups.map((g, i) => (
            <section key={i}>
              {g.ch && <h2 className="pb-toc-ch">{g.ch}</h2>}
              <ul className="pb-toc">
                {g.items.map((s) => (
                  <li key={s.section_id}>
                    <Link href={sectionPath(act, s)}>
                      <span>{kindLabel(s.kind)} {s.number}</span>
                      <span>{s.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {posts.length > 0 && (
            <>
              <h2 className="pb-h2">{short} explained</h2>
              <div className="pb-grid">{posts.map((p) => <PostCard key={p.slug} p={p} />)}</div>
            </>
          )}
        </div>
        <aside className="pb-aside">
          {act.source_pdf && /^https?:/.test(act.source_pdf) && (
            <div className="pb-box"><h4>Official text</h4><a href={act.source_pdf} target="_blank" rel="noopener">Official PDF (Government of India)</a></div>
          )}
          <Cta />
        </aside>
      </div>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Legislation",
          name: act.title,
          alternateName: act.short_code || undefined,
          legislationIdentifier: act.act_no || act.act_id,
          legislationDate: act.year ? String(act.year) : undefined,
          legislationJurisdiction: act.jurisdiction === "maharashtra" ? "Maharashtra, India" : "India",
          legislationLegalForce: act.status === "repealed" ? "https://schema.org/NotInForce" : "https://schema.org/InForce",
          inLanguage: "en-IN",
          url: abs(actPath(act)),
          hasPart: secs.slice(0, 500).map((s) => ({ "@type": "Legislation", name: `${kindLabel(s.kind)} ${s.number}${s.title ? ` ${s.title}` : ""}`, url: abs(sectionPath(act, s)) })),
        }}
      />
    </>
  );
}
