import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, ArrowLeftRight, ShieldAlert } from "lucide-react";
import { db, inList } from "@/lib/library/db";
import { Crumbs, Card, Empty, OutcomeBadge } from "@/components/library/ui";
import { hrefFor, n } from "@/lib/library/links";
import CopyButton from "@/components/library/CopyButton";

export async function generateMetadata({ params }) {
  const id = decodeURIComponent((await params).id);
  return { title: `${id.split(":").pop()} · LEXIFYI` };
}

export default async function SectionPage({ params }) {
  const id = decodeURIComponent((await params).id);
  const sb = await db();
  const { data: s } = await sb.from("lx_sections").select("*").eq("section_id", id).maybeSingle();
  if (!s) notFound();

  const [actR, prevR, nextR, evR, oldR, newR, jsR, offR, tsR, csR] = await Promise.all([
    sb.from("lx_acts").select("act_id,title,short_code,status,jurisdiction,replaced_by").eq("act_id", s.act_id).maybeSingle(),
    sb.from("lx_sections").select("section_id,number,title").eq("act_id", s.act_id).lt("seq", s.seq).order("seq", { ascending: false }).limit(1).maybeSingle(),
    sb.from("lx_sections").select("section_id,number,title").eq("act_id", s.act_id).gt("seq", s.seq).order("seq").limit(1).maybeSingle(),
    sb.from("lx_section_events").select("*").eq("section_id", id).limit(50),
    sb.from("lx_correspondence").select("*").eq("old_section_id", id),
    sb.from("lx_correspondence").select("*").eq("new_section_id", id),
    sb.from("lx_judgment_sections").select("jid", { count: "exact" }).eq("section_id", id).limit(400),
    sb.from("lx_offences").select("*").eq("section_id", id),
    sb.from("lx_term_sections").select("term_id").eq("section_id", id).limit(60),
    sb.from("lx_clause_sections").select("clause_id,reference").eq("section_id", id).limit(40),
  ]);
  const act = actR.data;
  const isArt = s.kind === "ARTICLE";
  const label = `${isArt ? "Article" : "Section"} ${s.number}`;
  const short = act?.short_code || act?.title;

  // judgments: show the most-cited first
  const jmap = await inList(sb, "lx_judgments", "jid", (jsR.data || []).map((r) => r.jid), "jid,title,citation,year,outcome,times_cited");
  const judgments = [...jmap.values()].sort((a, b) => (b.times_cited || 0) - (a.times_cited || 0)).slice(0, 15);
  const terms = [...(await inList(sb, "lx_terms", "term_id", (tsR.data || []).map((r) => r.term_id), "term_id,term,kind,meaning")).values()];
  const clauses = await inList(sb, "lx_clauses", "clause_id", (csR.data || []).map((r) => r.clause_id), "clause_id,name,category,language");
  const offences = offR.data || [];
  const corrOld = oldR.data || []; // this (old) section → new law
  const corrNew = newR.data || []; // this (new) section ← old law
  const fullText = `${short} — ${label}${s.title ? ` (${s.title})` : ""}\n\n${s.text || ""}`;

  return (
    <>
      <Crumbs items={[{ label: "Research", href: "/library" }, { label: "Bare Acts", href: "/library/acts" }, { label: short, href: hrefFor.act(s.act_id) }, { label }]} />
      <div className="lx-head">
        <div>
          <div className="lx-eyebrow">{act?.title}{s.chapter ? ` · ${s.chapter}` : ""}</div>
          <h1>{label}{s.title ? <span style={{ fontWeight: 400 }}> — {s.title}</span> : null}</h1>
          <div className="lx-chips" style={{ marginTop: 10 }}>
            {act?.status === "repealed" ? <span className="lx-badge red">Repealed Act</span> : <span className="lx-badge green">In force</span>}
            {evR.data?.length > 0 && <span className="lx-badge amber">Amended {evR.data.length}×</span>}
            {jsR.count > 0 && <span className="lx-badge blue">Applied in {n(jsR.count)} SC judgments</span>}
            {offences.length > 0 && <span className="lx-badge violet">Offence</span>}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {prevR.data && <Link className="lx-btn ghost sm" href={hrefFor.section(prevR.data.section_id)}><ArrowLeft size={14} /> {prevR.data.number}</Link>}
          {nextR.data && <Link className="lx-btn ghost sm" href={hrefFor.section(nextR.data.section_id)}>{nextR.data.number} <ArrowRight size={14} /></Link>}
          <CopyButton text={fullText} />
        </div>
      </div>

      <div className="lx-split">
        <div className="lx-grid">
          {(corrOld.length > 0 || corrNew.length > 0) && (
            <div className="lx-note info">
              <ArrowLeftRight size={14} style={{ verticalAlign: -2 }} />{" "}
              {corrOld.length > 0 && <>Now covered by {corrOld.map((c, i) => (
                <span key={i}>{i > 0 && ", "}{c.new_section_id ? <Link href={hrefFor.section(c.new_section_id)} style={{ textDecoration: "underline", fontWeight: 600 }}>{c.new_act} s. {c.new_section}</Link> : <b>{c.new_act} s. {c.new_section}</b>}</span>
              ))}. </>}
              {corrNew.length > 0 && <>Replaces {corrNew.map((c, i) => (
                <span key={i}>{i > 0 && ", "}{c.old_section_id ? <Link href={hrefFor.section(c.old_section_id)} style={{ textDecoration: "underline", fontWeight: 600 }}>{c.old_act} s. {c.old_section}</Link> : <b>{c.old_act} s. {c.old_section}</b>}</span>
              ))}. </>}
              {[...corrOld, ...corrNew].map((c) => c.note).filter(Boolean).slice(0, 2).map((t, i) => <div key={i} style={{ marginTop: 6 }}>{t}</div>)}
            </div>
          )}

          <section className="lx-card lx-card-pad">
            {s.text ? <div className="lx-text">{s.text}</div> : <Empty>No text recorded for this provision.</Empty>}
            {s.footnotes && <div className="lx-foot">{s.footnotes}</div>}
          </section>

          {s.text_as_passed && (
            <details className="lx-card lx-card-pad">
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>Text as originally enacted</summary>
              <div className="lx-text small" style={{ marginTop: 12 }}>{s.text_as_passed}</div>
            </details>
          )}

          {offences.map((o) => (
            <section key={o.element_id} className="lx-card lx-card-pad">
              <h2><ShieldAlert size={16} color="#6d28d9" /> {o.offence}</h2>
              <dl className="lx-kv">
                {o.punishment && <><dt>Punishment</dt><dd>{o.punishment}</dd></>}
                <dt>Classification</dt><dd>{[o.cognizable, o.bailable, o.triable_by && `Triable by ${o.triable_by}`, o.compoundable].filter(Boolean).join(" · ") || "—"}</dd>
                {o.old_equivalent && <><dt>Old law</dt><dd>{o.old_equivalent}</dd></>}
              </dl>
              <div style={{ marginTop: 12 }}><Link className="lx-btn sm" href={hrefFor.offence(o.element_id)}>Ingredients, evidence & defences</Link></div>
            </section>
          ))}

          <Card title="Supreme Court judgments applying this provision" count={jsR.count || 0}>
            {!judgments.length ? <Empty>No judgment in the database is tagged with this provision yet.</Empty> : (
              <>
                <ul className="lx-list">
                  {judgments.map((j) => (
                    <li key={j.jid}>
                      <Link className="lx-row" href={hrefFor.judgment(j.jid)}>
                        <span style={{ minWidth: 0 }}><div className="lx-row-title">{j.title}</div><div className="lx-row-sub">{j.citation} · {j.year}</div></span>
                        <span className="lx-row-meta"><OutcomeBadge outcome={j.outcome} />{j.times_cited > 0 && <div style={{ marginTop: 4 }}>cited {j.times_cited}×</div>}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                {jsR.count > judgments.length && (
                  <Link className="lx-btn ghost sm" href={`/library/judgments?section=${encodeURIComponent(id)}`}>All {n(jsR.count)} judgments →</Link>
                )}
              </>
            )}
          </Card>
        </div>

        <aside className="lx-grid lx-sticky">
          {evR.data?.length > 0 && (
            <Card title="Amendment history" count={evR.data.length}>
              <ul className="lx-list">
                {evR.data.map((e) => (
                  <li key={e.event_id} className="lx-row" style={{ display: "block" }}>
                    <div className="lx-row-title" style={{ fontSize: 13 }}>{e.change || "Amended"}{e.provision ? ` — ${e.provision}` : ""}</div>
                    <div className="lx-row-sub">{[e.amending_act, e.wef && `w.e.f. ${e.wef}`].filter(Boolean).join(" · ")}</div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card title="Dictionary terms" count={terms.length}>
            {!terms.length ? <p className="lx-muted" style={{ margin: 0, fontSize: 13 }}>No defined terms linked.</p> : (
              <div className="lx-chips">{terms.map((t) => <Link key={t.term_id} className="lx-chip" href={hrefFor.term(t.term_id)} title={t.meaning || ""}>{t.term}</Link>)}</div>
            )}
          </Card>
          <Card title="Drafting clauses citing it" count={clauses.size}>
            {!clauses.size ? <p className="lx-muted" style={{ margin: 0, fontSize: 13 }}>No clauses cite this provision.</p> : (
              <ul className="lx-list">
                {[...clauses.values()].map((c) => (
                  <li key={c.clause_id}><Link className="lx-row" href={hrefFor.clause(c.clause_id)}><span><div className="lx-row-title" style={{ fontSize: 13 }}>{c.name || c.clause_id}</div><div className="lx-row-sub">{c.category} · {c.language}</div></span></Link></li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Reference">
            <dl className="lx-kv" style={{ gridTemplateColumns: "90px 1fr" }}>
              <dt>Lexifyi ID</dt><dd className="lx-mono">{s.section_id}</dd>
              <dt>Act</dt><dd><Link href={hrefFor.act(s.act_id)} style={{ color: "#3b5bdb" }}>{act?.title}</Link></dd>
            </dl>
          </Card>
        </aside>
      </div>
    </>
  );
}
