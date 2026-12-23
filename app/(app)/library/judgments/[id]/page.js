import Link from "next/link";
import { notFound } from "next/navigation";
import { db, inList } from "@/lib/library/db";
import { Crumbs, Card, Empty, OutcomeBadge } from "@/components/library/ui";
import { hrefFor, fmtDate, n } from "@/lib/library/links";
import { supremeCourtPdf } from "@/lib/caselaw/courts";
import CopyButton from "@/components/library/CopyButton";

export async function generateMetadata({ params }) {
  const id = decodeURIComponent((await params).id);
  const sb = await db();
  const { data } = await sb.from("lx_judgments").select("title").eq("jid", id).maybeSingle();
  return { title: `${data?.title || id} · LEXIFYI` };
}

export default async function JudgmentPage({ params }) {
  const id = decodeURIComponent((await params).id);
  const sb = await db();
  const { data: j } = await sb.from("lx_judgments").select("*").eq("jid", id).maybeSingle();
  if (!j) notFound();

  const [jjR, jsR, citesR, citedByR, conR] = await Promise.all([
    sb.from("lx_judgment_judges").select("judge_id,is_author").eq("jid", id),
    sb.from("lx_judgment_sections").select("section_id").eq("jid", id).limit(80),
    sb.from("lx_judgment_citations").select("cited_jid").eq("jid", id).limit(200),
    sb.from("lx_judgment_citations").select("jid", { count: "exact" }).eq("cited_jid", id).limit(200),
    sb.from("lx_term_judgments").select("term_id,para").eq("jid", id).limit(40),
  ]);
  const secMap = await inList(sb, "lx_sections", "section_id", (jsR.data || []).map((r) => r.section_id), "section_id,number,kind,title,act_id");
  const actMap = await inList(sb, "lx_acts", "act_id", [...secMap.values()].map((s) => s.act_id), "act_id,title,short_code");
  const cites = [...(await inList(sb, "lx_judgments", "jid", (citesR.data || []).map((r) => r.cited_jid), "jid,title,citation,year")).values()].sort((a, b) => a.year - b.year);
  const citedBy = [...(await inList(sb, "lx_judgments", "jid", (citedByR.data || []).map((r) => r.jid), "jid,title,citation,year")).values()].sort((a, b) => b.year - a.year);
  const judgeNames = await inList(sb, "lx_judges", "judge_id", (jjR.data || []).map((r) => r.judge_id), "judge_id,name");
  const concepts = await inList(sb, "lx_terms", "term_id", (conR.data || []).map((r) => r.term_id), "term_id,term,kind");

  // group the sections by Act
  const byAct = new Map();
  [...secMap.values()].forEach((s) => { if (!byAct.has(s.act_id)) byAct.set(s.act_id, []); byAct.get(s.act_id).push(s); });
  const cite = `${j.title}, ${j.citation || j.neutral_citation || j.jid}${j.decision_date ? ` (decided ${fmtDate(j.decision_date)})` : ""}`;

  return (
    <>
      <Crumbs items={[{ label: "Legal Research", href: "/library" }, { label: "Case Law", href: "/library/case-law" }, { label: j.citation || j.jid }]} />
      <div className="lx-head">
        <div>
          <div className="lx-eyebrow">{j.court} · {fmtDate(j.decision_date) || j.year}</div>
          <h1 style={{ fontFamily: "var(--font-serif)", fontWeight: 600 }}>{j.title}</h1>
          <div className="lx-chips" style={{ marginTop: 10 }}>
            {j.citation && <span className="lx-badge">{j.citation}</span>}
            {j.neutral_citation && <span className="lx-badge">{j.neutral_citation}</span>}
            <OutcomeBadge outcome={j.outcome} />
            {j.subject && <span className="lx-badge teal">{j.subject}</span>}
            {j.is_bail && <span className="lx-badge violet">Bail{j.bail_result ? ` – ${j.bail_result}` : ""}</span>}
            {j.times_cited > 0 && <span className="lx-badge blue">Cited in {n(j.times_cited)} later SC judgments</span>}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {supremeCourtPdf(j) && <a className="lx-btn sm" href={supremeCourtPdf(j)} target="_blank" rel="noopener noreferrer">Read full judgment</a>}
          <CopyButton text={cite} label="Copy citation" />
        </div>
      </div>

      <div className="lx-split">
        <div className="lx-grid">
          <Card title="Headnote">
            {j.headnote ? <div className="lx-text small">{j.headnote}</div> : <Empty>No headnote available.</Empty>}
          </Card>
          {j.catchwords && (
            <details className="lx-card lx-card-pad">
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>Catchwords / statutory notes</summary>
              <div className="lx-text small" style={{ marginTop: 12 }}>{j.catchwords}</div>
            </details>
          )}
          <Card title="Provisions applied" count={secMap.size}>
            {!secMap.size ? <p className="lx-muted" style={{ margin: 0 }}>{j.sections || "No provisions tagged."}</p> : (
              [...byAct.entries()].map(([aid, list]) => (
                <div key={aid} style={{ marginBottom: 10 }}>
                  <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}><Link href={hrefFor.act(aid)}>{actMap.get(aid)?.title || aid}</Link></div>
                  <div className="lx-chips">
                    {list.sort((a, b) => parseInt(a.number) - parseInt(b.number)).map((s) => (
                      <Link key={s.section_id} className="lx-chip" href={hrefFor.section(s.section_id)} title={s.title || ""}>{s.kind === "ARTICLE" ? "Art." : "s."} {s.number}</Link>
                    ))}
                  </div>
                </div>
              ))
            )}
            {j.new_law && <div className="lx-note info" style={{ marginTop: 10 }}>New criminal law equivalent: {j.new_law}</div>}
          </Card>
          <div className="lx-grid c2">
            <Card title="Cases it relies on" count={cites.length}>
              {!cites.length ? <p className="lx-muted" style={{ margin: 0, fontSize: 13 }}>None recorded.</p> : (
                <ul className="lx-list">{cites.slice(0, 40).map((c) => (
                  <li key={c.jid}><Link className="lx-row" href={hrefFor.judgment(c.jid)}><span><div className="lx-row-title" style={{ fontSize: 13.5 }}>{c.title}</div><div className="lx-row-sub">{c.citation} · {c.year}</div></span></Link></li>
                ))}</ul>
              )}
            </Card>
            <Card title="Later cases citing it" count={citedByR.count || 0}>
              {!citedBy.length ? <p className="lx-muted" style={{ margin: 0, fontSize: 13 }}>Not cited by a later judgment in the database.</p> : (
                <ul className="lx-list">{citedBy.slice(0, 40).map((c) => (
                  <li key={c.jid}><Link className="lx-row" href={hrefFor.judgment(c.jid)}><span><div className="lx-row-title" style={{ fontSize: 13.5 }}>{c.title}</div><div className="lx-row-sub">{c.citation} · {c.year}</div></span></Link></li>
                ))}</ul>
              )}
            </Card>
          </div>
        </div>
        <aside className="lx-grid lx-sticky">
          <Card title="Bench">
            <ul className="lx-list">
              {(jjR.data || []).map((b) => (
                <li key={b.judge_id}><Link className="lx-row" href={hrefFor.judge(b.judge_id)}><span className="lx-row-title" style={{ fontSize: 13.5 }}>{judgeNames.get(b.judge_id)?.name || b.judge_id}</span>{b.is_author && <span className="lx-row-meta"><span className="lx-badge blue">Author</span></span>}</Link></li>
              ))}
            </ul>
            {!jjR.data?.length && <p className="lx-muted" style={{ fontSize: 13 }}>{j.bench}</p>}
          </Card>
          <Card title="Case details">
            <dl className="lx-kv" style={{ gridTemplateColumns: "100px 1fr" }}>
              {j.case_type && <><dt>Case type</dt><dd>{j.case_type}</dd></>}
              {j.app_type && j.app_type !== j.case_type && <><dt>Proceeding</dt><dd>{j.app_type}</dd></>}
              {j.disposal && <><dt>Disposal</dt><dd>{j.disposal}</dd></>}
              {j.bench_strength && <><dt>Bench</dt><dd>{j.bench_strength} judges</dd></>}
              {j.articles && <><dt>Articles</dt><dd>{j.articles}</dd></>}
              {j.acts && <><dt>Acts</dt><dd style={{ fontSize: 12.5 }}>{j.acts}</dd></>}
              <dt>Lexifyi ID</dt><dd className="lx-mono">{j.jid}</dd>
              {j.pdf && <><dt>Source file</dt><dd className="lx-mono" style={{ fontSize: 11.5 }}>{j.pdf}</dd></>}
            </dl>
          </Card>
          {concepts.size > 0 && (
            <Card title="Doctrines discussed" count={concepts.size}>
              <div className="lx-chips">{[...concepts.values()].map((t) => <Link key={t.term_id} className="lx-chip" href={hrefFor.term(t.term_id)}>{t.term}</Link>)}</div>
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
