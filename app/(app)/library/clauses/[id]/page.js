import Link from "next/link";
import { notFound } from "next/navigation";
import { db, inList } from "@/lib/library/db";
import { Crumbs, Card, StatusBadge } from "@/components/library/ui";
import { hrefFor } from "@/lib/library/links";
import CopyButton from "@/components/library/CopyButton";

export default async function ClausePage({ params }) {
  const id = decodeURIComponent((await params).id);
  const sb = await db();
  let { data: c } = await sb.from("lx_clauses").select("*").eq("clause_id", id).maybeSingle();
  if (!c) {
    // old clause-bank id that was merged into an identical clause
    const { data: alias } = await sb.from("lx_clauses").select("*").ilike("also_ids", `%${id}%`).limit(1);
    c = alias?.[0];
  }
  if (!c) notFound();
  const [{ data: used, count }, { data: cs }, { data: translations }] = await Promise.all([
    sb.from("lx_templates").select("template_id,name,language", { count: "exact" }).contains("clause_ids", [c.clause_id]).is("duplicate_of", null).limit(40),
    sb.from("lx_clause_sections").select("section_id,reference").eq("clause_id", c.clause_id),
    sb.from("lx_clauses").select("clause_id,language,name").eq("english_clause_id", c.clause_id).limit(10),
  ]);
  const secs = await inList(sb, "lx_sections", "section_id", (cs || []).map((r) => r.section_id), "section_id,number,title,act_id");
  const english = c.english_clause_id ? (await sb.from("lx_clauses").select("clause_id,name").eq("clause_id", c.english_clause_id).maybeSingle()).data : null;

  return (
    <>
      <Crumbs items={[{ label: "Legal Research", href: "/library" }, { label: "Clause Bank", href: `/library/clauses?lang=${c.language}` }, { label: c.clause_id }]} />
      <div className="lx-head">
        <div>
          <div className="lx-eyebrow">{c.language} · {c.category}{c.type ? ` · ${c.type}` : ""}</div>
          <h1>{c.name || c.type || c.clause_id}</h1>
          <div className="lx-chips" style={{ marginTop: 10 }}>
            {c.law_area && <span className="lx-badge teal">{c.law_area}</span>}
            {c.document_type && <span className="lx-badge">{c.document_type}</span>}
            {c.risk_level && <span className="lx-badge amber">{c.risk_level} risk</span>}
            <StatusBadge status={c.status} />
          </div>
        </div>
        <CopyButton text={c.text} label="Copy clause" />
      </div>
      {id !== c.clause_id && <div className="lx-note info" style={{ marginBottom: 16 }}>Clause {id} has exactly the same text as {c.clause_id}, so they are shown together.</div>}
      <div className="lx-split">
        <div className="lx-grid">
          <section className="lx-card lx-card-pad"><div className="lx-text">{c.text}</div></section>
          {c.law_update_note && <div className="lx-note"><b>Law update:</b> {c.law_update_note}</div>}
          <Card title="Templates that use this clause" count={count || 0}>
            {!used?.length ? <p className="lx-muted" style={{ margin: 0 }}>Not used in a template.</p> : (
              <ul className="lx-list">{used.map((t) => <li key={t.template_id}><Link className="lx-row" href={hrefFor.template(t.template_id)}><span className="lx-row-title" style={{ fontSize: 13.5 }}>{t.name}</span><span className="lx-row-meta lx-mono">{t.template_id}</span></Link></li>)}</ul>
            )}
          </Card>
        </div>
        <aside className="lx-grid lx-sticky">
          <Card title="Other languages">
            <div className="lx-chips">
              {english && <Link className="lx-chip" href={hrefFor.clause(english.clause_id)}>English</Link>}
              {(translations || []).map((t) => <Link key={t.clause_id} className="lx-chip" href={hrefFor.clause(t.clause_id)}>{t.language}</Link>)}
              {!english && !translations?.length && <span className="lx-muted" style={{ fontSize: 13 }}>None linked.</span>}
            </div>
          </Card>
          {secs.size > 0 && (
            <Card title="Law it relies on">
              <ul className="lx-list">{[...secs.values()].map((s) => <li key={s.section_id}><Link className="lx-row" href={hrefFor.section(s.section_id)}><span className="lx-num">s. {s.number}</span><span className="lx-row-sub" style={{ marginTop: 0 }}>{s.title}</span></Link></li>)}</ul>
            </Card>
          )}
          {(c.court_or_forum || c.statutory_basis) && (
            <Card title="Filing">
              <dl className="lx-kv" style={{ gridTemplateColumns: "80px 1fr" }}>
                {c.court_or_forum && <><dt>Forum</dt><dd>{c.court_or_forum}</dd></>}
                {c.statutory_basis && <><dt>Basis</dt><dd>{c.statutory_basis}</dd></>}
              </dl>
            </Card>
          )}
          <Card title="IDs"><div className="lx-mono">{c.clause_id}</div>{c.also_ids && <div className="lx-row-sub">Same text as: {c.also_ids.split(",").slice(0, 12).join(", ")}{c.also_ids.split(",").length > 12 ? "…" : ""}</div>}</Card>
        </aside>
      </div>
    </>
  );
}
