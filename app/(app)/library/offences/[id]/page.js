import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Shield, Scale as ScaleIcon } from "lucide-react";
import { db, inList } from "@/lib/library/db";
import { Crumbs, Card, Empty } from "@/components/library/ui";
import { hrefFor, n } from "@/lib/library/links";

export default async function OffencePage({ params }) {
  const id = decodeURIComponent((await params).id);
  const sb = await db();
  const { data: o } = await sb.from("lx_offences").select("*").eq("element_id", id).maybeSingle();
  if (!o) notFound();
  const [{ data: ing }, { data: def }, { data: pre }, { data: sec }, jsR] = await Promise.all([
    sb.from("lx_ingredients").select("*").eq("element_id", id).order("no"),
    sb.from("lx_defences").select("*").eq("element_id", id),
    sb.from("lx_presumptions").select("*").eq("element_id", id),
    o.section_id ? sb.from("lx_sections").select("section_id,number,title,text").eq("section_id", o.section_id).maybeSingle() : { data: null },
    o.section_id ? sb.from("lx_judgment_sections").select("jid", { count: "exact" }).eq("section_id", o.section_id).limit(300) : { data: [], count: 0 },
  ]);
  const top = [...(await inList(sb, "lx_judgments", "jid", (jsR.data || []).map((r) => r.jid), "jid,title,citation,year,times_cited")).values()]
    .sort((a, b) => (b.times_cited || 0) - (a.times_cited || 0)).slice(0, 8);
  const { data: corr } = o.section_id ? await sb.from("lx_correspondence").select("*").eq("new_section_id", o.section_id) : { data: [] };

  return (
    <>
      <Crumbs items={[{ label: "Research", href: "/library" }, { label: "Element Library", href: "/library/offences" }, { label: `${o.act} ${o.section}` }]} />
      <div className="lx-head">
        <div>
          <div className="lx-eyebrow">{o.act} s. {o.section}{o.chapter ? ` · ${o.chapter}` : ""}</div>
          <h1>{o.offence}</h1>
          <div className="lx-chips" style={{ marginTop: 10 }}>
            {o.cognizable && <span className={`lx-badge ${/^non/i.test(o.cognizable) ? "" : "red"}`}>{o.cognizable}</span>}
            {o.bailable && <span className={`lx-badge ${/^non/i.test(o.bailable) ? "red" : "green"}`}>{o.bailable}</span>}
            {o.triable_by && <span className="lx-badge">Triable by {o.triable_by}</span>}
            {o.compoundable && <span className="lx-badge teal">{o.compoundable}{o.compoundable_by ? ` – ${o.compoundable_by}` : ""}</span>}
          </div>
        </div>
        {o.section_id && <Link className="lx-btn ghost" href={hrefFor.section(o.section_id)}>Read the section</Link>}
      </div>
      <div className="lx-split">
        <div className="lx-grid">
          {o.punishment && <Card title="Punishment"><div className="lx-text small">{o.punishment}</div></Card>}
          <Card title="Ingredients to prove" count={ing?.length || 0}>
            {!ing?.length ? <Empty>Ingredients not recorded yet.</Empty> : (
              <ol style={{ margin: 0, paddingLeft: 0, listStyle: "none" }}>
                {ing.map((i) => (
                  <li key={i.no} style={{ display: "flex", gap: 12, padding: "12px 0", borderTop: "1px solid var(--line-soft)" }}>
                    <span style={{ flex: "none", width: 26, height: 26, borderRadius: 8, background: "#eef2ff", color: "#3b5bdb", display: "grid", placeItems: "center", fontWeight: 600, fontSize: 13 }}>{i.no}</span>
                    <div>
                      <div style={{ color: "#0f172a", lineHeight: 1.55 }}>{i.ingredient}</div>
                      {i.evidence && <div className="lx-row-sub"><b>Evidence:</b> {i.evidence}</div>}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
          <div className="lx-grid c2">
            <Card title={<><Shield size={15} /> Defences</>} count={def?.length || 0}>
              {!def?.length ? <p className="lx-muted" style={{ margin: 0 }}>None recorded.</p> : (
                <ul className="lx-list">{def.map((d, k) => <li key={k} className="lx-row" style={{ display: "block" }}><div style={{ lineHeight: 1.5 }}>{d.defence}</div>{d.basis && <div className="lx-row-sub">{d.basis}</div>}</li>)}</ul>
              )}
            </Card>
            <Card title={<><ScaleIcon size={15} /> Presumptions</>} count={pre?.length || 0}>
              {!pre?.length ? <p className="lx-muted" style={{ margin: 0 }}>No statutory presumption.</p> : (
                <ul className="lx-list">{pre.map((d, k) => <li key={k} className="lx-row" style={{ display: "block" }}><div style={{ lineHeight: 1.5 }}>{d.presumption}</div>{d.basis && <div className="lx-row-sub">{d.basis}</div>}</li>)}</ul>
              )}
            </Card>
          </div>
          {o.practice_points && <Card title={<><CheckCircle2 size={15} /> Practice points</>}><div className="lx-text small">{o.practice_points}</div></Card>}
        </div>
        <aside className="lx-grid lx-sticky">
          {(o.old_equivalent || corr?.length > 0) && (
            <Card title="Old law">
              {corr?.length ? corr.map((c, k) => (
                <div key={k}>{c.old_section_id ? <Link className="lx-chip" href={hrefFor.section(c.old_section_id)}>{c.old_act} s. {c.old_section}</Link> : <span className="lx-chip">{c.old_act} s. {c.old_section}</span>}</div>
              )) : <div>{o.old_equivalent}</div>}
            </Card>
          )}
          <Card title="Leading SC judgments" count={jsR.count || 0}>
            {!top.length ? <p className="lx-muted" style={{ margin: 0, fontSize: 13 }}>None tagged.</p> : (
              <ul className="lx-list">{top.map((j) => <li key={j.jid}><Link className="lx-row" href={hrefFor.judgment(j.jid)}><span><div className="lx-row-title" style={{ fontSize: 13 }}>{j.title}</div><div className="lx-row-sub">{j.citation} · {j.year}</div></span></Link></li>)}</ul>
            )}
            {jsR.count > top.length && <Link className="lx-btn ghost sm" href={`/library/judgments?section=${encodeURIComponent(o.section_id)}`}>All {n(jsR.count)} →</Link>}
          </Card>
          {o.related && <Card title="Related provisions"><div className="lx-row-sub" style={{ marginTop: 0 }}>{o.related}</div></Card>}
          <Card title="Status"><span className="lx-badge amber">{ing?.[0]?.status || "Under Review"}</span></Card>
        </aside>
      </div>
    </>
  );
}
