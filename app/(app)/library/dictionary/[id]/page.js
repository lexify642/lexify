import Link from "next/link";
import { notFound } from "next/navigation";
import { db, inList } from "@/lib/library/db";
import { Crumbs, Card, Empty } from "@/components/library/ui";
import { hrefFor } from "@/lib/library/links";

export default async function TermPage({ params }) {
  const id = decodeURIComponent((await params).id);
  const sb = await db();
  const { data: t } = await sb.from("lx_terms").select("*").eq("term_id", id).maybeSingle();
  if (!t) notFound();
  const [{ data: ts }, { data: tj, count: jcount }] = await Promise.all([
    sb.from("lx_term_sections").select("section_id").eq("term_id", id).limit(40),
    sb.from("lx_term_judgments").select("jid,para", { count: "exact" }).eq("term_id", id).limit(200),
  ]);
  const secs = await inList(sb, "lx_sections", "section_id", (ts || []).map((r) => r.section_id), "section_id,number,kind,title,act_id");
  const acts = await inList(sb, "lx_acts", "act_id", [...secs.values()].map((s) => s.act_id), "act_id,short_code,title");
  const js = [...(await inList(sb, "lx_judgments", "jid", (tj || []).map((r) => r.jid), "jid,title,citation,year,times_cited")).values()]
    .sort((a, b) => a.year - b.year);
  const earliest = js.slice(0, 5);
  const most = [...js].sort((a, b) => (b.times_cited || 0) - (a.times_cited || 0)).slice(0, 10);
  const kindLabel = t.kind === "maxim" ? "Maxim / phrase" : t.kind === "concept" ? "Doctrine from judgments" : "Legal word";

  // related entries: same first word
  const first = (t.term || "").split(/[ ,]/)[0];
  const { data: related } = first.length > 3 ? await sb.from("lx_terms").select("term_id,term").ilike("term", `${first}%`).neq("term_id", id).limit(12) : { data: [] };

  return (
    <>
      <Crumbs items={[{ label: "Legal Research", href: "/library" }, { label: "Law Dictionary", href: "/library/dictionary" }, { label: t.term }]} />
      <div className="lx-head">
        <div>
          <div className="lx-eyebrow">{kindLabel}</div>
          <h1 style={{ fontFamily: "var(--font-serif)" }}>{t.term}</h1>
          <div className="lx-chips" style={{ marginTop: 10 }}>
            {t.hindi && <span className="lx-chip">हिंदी: {t.hindi}</span>}
            {t.marathi && <span className="lx-chip">मराठी: {t.marathi}</span>}
            {t.gujarati && <span className="lx-chip">ગુજરાતી: {t.gujarati}</span>}
          </div>
        </div>
      </div>
      <div className="lx-split">
        <div className="lx-grid">
          {t.meaning && (
            <Card title={t.kind === "concept" ? "Also written as" : "Meaning"}>
              <div className="lx-text small">{t.meaning}</div>
              {t.meaning_source && <div className="lx-foot">Source: {t.meaning_source}</div>}
            </Card>
          )}
          <Card title="Explanation">{t.explanation ? <div className="lx-text small">{t.explanation}</div> : <Empty>Explanation is being written for this entry.</Empty>}</Card>
          {t.illustration && <Card title="Illustration"><div className="lx-text small" style={{ fontStyle: "italic" }}>{t.illustration}</div></Card>}
          {t.statutory_definition && (
            <Card title="Statutory definition">
              <div className="lx-text small">{t.statutory_definition}</div>
              {t.defined_in && <div className="lx-foot">Defined in: {t.defined_in}</div>}
            </Card>
          )}
          {(most.length > 0 || t.leading_judgments) && (
            <Card title="Judgments" count={jcount || js.length}>
              {most.length ? (
                <div className="lx-grid c2">
                  <div><div className="lx-eyebrow">Earliest</div><ul className="lx-list">{earliest.map((j) => <li key={j.jid}><Link className="lx-row" href={hrefFor.judgment(j.jid)}><span><div className="lx-row-title" style={{ fontSize: 13.5 }}>{j.title}</div><div className="lx-row-sub">{j.citation} · {j.year}</div></span></Link></li>)}</ul></div>
                  <div><div className="lx-eyebrow">Most cited</div><ul className="lx-list">{most.map((j) => <li key={j.jid}><Link className="lx-row" href={hrefFor.judgment(j.jid)}><span><div className="lx-row-title" style={{ fontSize: 13.5 }}>{j.title}</div><div className="lx-row-sub">{j.citation} · {j.year}{j.times_cited ? ` · cited ${j.times_cited}×` : ""}</div></span></Link></li>)}</ul></div>
                </div>
              ) : <div className="lx-text small">{t.leading_judgments}</div>}
            </Card>
          )}
        </div>
        <aside className="lx-grid lx-sticky">
          <Card title="Where it appears in statutes" count={secs.size}>
            {!secs.size ? <p className="lx-muted" style={{ margin: 0, fontSize: 13 }}>{t.defined_in || "Not linked to a section."}</p> : (
              <ul className="lx-list">{[...secs.values()].map((s) => (
                <li key={s.section_id}><Link className="lx-row" href={hrefFor.section(s.section_id)}><span className="lx-num">{acts.get(s.act_id)?.short_code || ""} {s.number}</span><span className="lx-row-sub" style={{ marginTop: 0 }}>{s.title}</span></Link></li>
              ))}</ul>
            )}
          </Card>
          {related?.length > 0 && <Card title="Related entries"><div className="lx-chips">{related.map((r) => <Link key={r.term_id} className="lx-chip" href={hrefFor.term(r.term_id)}>{r.term}</Link>)}</div></Card>}
          <Card title="Status"><span className="lx-badge amber">{t.status || "Under review"}</span><div className="lx-row-sub">ID {t.term_id}</div></Card>
        </aside>
      </div>
    </>
  );
}
