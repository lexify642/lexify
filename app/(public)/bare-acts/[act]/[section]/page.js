import Link from "next/link";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getActBySlug, getSectionIndex, actPath, sectionPath, actShort, kindLabel, sectionHref } from "@/lib/public/acts";
import { getPostsForSection } from "@/lib/public/blog";
import { publicDb, abs, clip } from "@/lib/public/site";
import { Breadcrumbs, JsonLd, PostCard, Faqs, Cta, Disclaimer } from "@/components/public/PublicUi";

export const revalidate = 86400;
export const dynamicParams = true;
export async function generateStaticParams() {
  return [];
}

// One section, with everything a searcher (or an AI answer engine) wants on one page:
// the text, punishment / bail classification, the old-law or new-law equivalent,
// amendments and our articles about it.
const load = cache(async (actSlug, secSlug) => {
  const act = await getActBySlug(actSlug);
  if (!act) return null;
  const index = await getSectionIndex(act.act_id);
  const i = index.findIndex((s) => s.slug === secSlug);
  if (i < 0) return null;
  const sb = publicDb();
  const { data: sec } = await sb.from("lx_sections").select("*").eq("section_id", index[i].section_id).maybeSingle();
  if (!sec) return null;
  return { act, sec: { ...sec, slug: index[i].slug }, prev: index[i - 1] || null, next: index[i + 1] || null };
});

const label = (sec) => `${kindLabel(sec.kind)} ${sec.number || ""}`.trim();

export async function generateMetadata({ params }) {
  const { act: a, section: s } = await params;
  const d = await load(a, s);
  if (!d) return { title: "Section not found", robots: { index: false } };
  const { act, sec } = d;
  const short = actShort(act);
  const title = `${label(sec)} ${short}${sec.title ? `: ${sec.title}` : ""}`;
  return {
    title,
    description: clip(`${label(sec)} of the ${act.title.replace(/^the\s+/i, "")}${sec.title ? ` (${sec.title})` : ""}. ${sec.text || ""}`),
    alternates: { canonical: abs(sectionPath(act, sec)) },
    openGraph: { type: "article", title, url: abs(sectionPath(act, sec)) },
  };
}

export default async function SectionPage({ params }) {
  const { act: a, section: s } = await params;
  const d = await load(a, s);
  if (!d) notFound();
  const { act, sec, prev, next } = d;
  const sb = publicDb();
  const short = actShort(act);
  const name = label(sec);

  const [evR, oldR, newR, factsR, posts] = await Promise.all([
    sb.from("lx_section_events").select("*").eq("section_id", sec.section_id).limit(50),
    sb.from("lx_correspondence").select("*").eq("old_section_id", sec.section_id),
    sb.from("lx_correspondence").select("*").eq("new_section_id", sec.section_id),
    sb.rpc("lx_public_section_facts", { p_section_id: sec.section_id }),
    getPostsForSection(sec.section_id, act.act_id),
  ]);
  const events = evR.data || [];
  const offences = factsR.data?.offences || [];
  const judgments = factsR.data?.judgments || 0;
  const withHref = async (rows, idKey) => Promise.all((rows || []).map(async (c) => ({ ...c, href: await sectionHref(c[idKey]) })));
  const nowCovered = await withHref(oldR.data, "new_section_id"); // this (old) section → new law
  const replaces = await withHref(newR.data, "old_section_id"); // this (new) section ← old law

  // Questions people search about a section, answered from the data on this page.
  const faqs = [];
  if (sec.text) faqs.push({ q: `What is ${name} of ${short}?`, a: `${name} of the ${act.title.replace(/^the\s+/i, "")}${sec.title ? ` deals with "${sec.title}"` : ""}. ${clip(sec.text, 400)}` });
  offences.forEach((o) => {
    if (o.punishment) faqs.push({ q: `What is the punishment under ${name} ${short}?`, a: o.punishment });
    if (o.bailable) faqs.push({ q: `Is ${name} ${short} bailable?`, a: [`Bailable: ${o.bailable}`, o.cognizable && `Cognizable: ${o.cognizable}`, o.triable_by && `Triable by: ${o.triable_by}`, o.compoundable && `Compoundable: ${o.compoundable}`].filter(Boolean).join(". ") + "." });
  });
  replaces.forEach((c) => faqs.push({ q: `Which ${c.old_act} section is ${name} ${short}?`, a: `${name} of ${short} corresponds to Section ${c.old_section} of the ${c.old_act}.${c.note ? ` ${c.note}` : ""}` }));
  nowCovered.forEach((c) => faqs.push({ q: `What is ${name} ${short} in the ${c.new_act}?`, a: `${name} of ${short} is now covered by Section ${c.new_section} of the ${c.new_act}.${c.note ? ` ${c.note}` : ""}` }));

  const seenQ = new Set();
  const faqList = faqs.filter((f) => !seenQ.has(f.q) && seenQ.add(f.q)).slice(0, 8);

  return (
    <>
      <Breadcrumbs items={[{ label: "Bare Acts", href: "/bare-acts" }, { label: short, href: actPath(act) }, { label: name }]} />
      <div className="pb-article">
        <article>
          <div className="pb-eyebrow">{act.title}{sec.chapter ? ` · ${sec.chapter}` : ""}</div>
          <h1>{name} {short}{sec.title ? `: ${sec.title}` : ""}</h1>

          {act.status === "repealed" && <div className="pb-note warn"><b>{act.title} is repealed.</b> {act.status_note}</div>}
          {(nowCovered.length > 0 || replaces.length > 0) && (
            <div className="pb-note">
              {nowCovered.length > 0 && <>Now covered by {nowCovered.map((c, i) => <span key={i}>{i > 0 && ", "}{c.href ? <Link href={c.href} style={{ fontWeight: 600 }}>{c.new_act} Section {c.new_section}</Link> : <b>{c.new_act} Section {c.new_section}</b>}</span>)}. </>}
              {replaces.length > 0 && <>Replaces {replaces.map((c, i) => <span key={i}>{i > 0 && ", "}{c.href ? <Link href={c.href} style={{ fontWeight: 600 }}>{c.old_act} Section {c.old_section}</Link> : <b>{c.old_act} Section {c.old_section}</b>}</span>)}. </>}
            </div>
          )}

          <h2 className="pb-h2" style={{ marginTop: 18 }}>Text of {name}</h2>
          {sec.text ? <div className="pb-law">{sec.text}</div> : <p>The text of this provision has not been added yet.</p>}
          {sec.footnotes && <div className="pb-foot-note">{sec.footnotes}</div>}

          {offences.map((o, i) => (
            <section key={i}>
              <h2 className="pb-h2">Punishment and bail: {o.offence || name}</h2>
              <dl className="pb-facts">
                {o.punishment && <><dt>Punishment</dt><dd>{o.punishment}</dd></>}
                {o.cognizable && <><dt>Cognizable</dt><dd>{o.cognizable}</dd></>}
                {o.bailable && <><dt>Bailable</dt><dd>{o.bailable}</dd></>}
                {o.triable_by && <><dt>Triable by</dt><dd>{o.triable_by}</dd></>}
                {o.compoundable && <><dt>Compoundable</dt><dd>{o.compoundable}</dd></>}
                {o.old_equivalent && <><dt>Old law</dt><dd>{o.old_equivalent}</dd></>}
              </dl>
            </section>
          ))}

          {events.length > 0 && (
            <section>
              <h2 className="pb-h2">Amendments to {name}</h2>
              <ul>{events.map((e) => <li key={e.event_id}>{[e.change || "Amended", e.provision, e.amending_act, e.wef && `w.e.f. ${e.wef}`].filter(Boolean).join(" · ")}</li>)}</ul>
            </section>
          )}

          {posts.length > 0 && (
            <section>
              <h2 className="pb-h2">{name} {short} explained</h2>
              <div className="pb-grid">{posts.map((p) => <PostCard key={p.slug} p={p} />)}</div>
            </section>
          )}

          <Faqs faqs={faqList} title={`${name} ${short}: common questions`} />

          <nav className="pb-prevnext">
            {prev ? <Link href={sectionPath(act, prev)}><small>Previous</small>{kindLabel(prev.kind)} {prev.number} {prev.title}</Link> : <span />}
            {next ? <Link href={sectionPath(act, next)}><small>Next</small>{kindLabel(next.kind)} {next.number} {next.title}</Link> : <span />}
          </nav>
          <Disclaimer />
        </article>
        <aside className="pb-aside">
          <div className="pb-box">
            <h4>About this provision</h4>
            <ul>
              <li><Link href={actPath(act)}>{act.title}: all sections</Link></li>
              {judgments > 0 && <li>Applied in {judgments.toLocaleString("en-IN")} Supreme Court judgments in LEXIFYI</li>}
              {act.source_pdf && /^https?:/.test(act.source_pdf) && <li><a href={act.source_pdf} target="_blank" rel="noopener">Official PDF</a></li>}
            </ul>
          </div>
          <Cta />
        </aside>
      </div>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Legislation",
          name: `${name} ${short}${sec.title ? `: ${sec.title}` : ""}`,
          legislationIdentifier: `${act.short_code || act.act_id} ${name}`,
          legislationJurisdiction: act.jurisdiction === "maharashtra" ? "Maharashtra, India" : "India",
          legislationLegalForce: act.status === "repealed" ? "https://schema.org/NotInForce" : "https://schema.org/InForce",
          isPartOf: { "@type": "Legislation", name: act.title, url: abs(actPath(act)) },
          text: sec.text || undefined,
          inLanguage: "en-IN",
          url: abs(sectionPath(act, sec)),
        }}
      />
    </>
  );
}
