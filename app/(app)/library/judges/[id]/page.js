import Link from "next/link";
import { notFound } from "next/navigation";
import { db, inList } from "@/lib/library/db";
import { Crumbs, Head, Card, OutcomeBadge } from "@/components/library/ui";
import { hrefFor, n } from "@/lib/library/links";

export default async function JudgePage({ params }) {
  const id = decodeURIComponent((await params).id);
  const sb = await db();
  const { data: judge } = await sb.from("lx_judges").select("*").eq("judge_id", id).maybeSingle();
  if (!judge) notFound();
  const [{ data: stats }, { data: authored }] = await Promise.all([
    sb.from("lx_judge_stats").select("*").eq("judge_id", id).order("decided", { ascending: false }),
    sb.from("lx_judgment_judges").select("jid").eq("judge_id", id).eq("is_author", true).limit(300),
  ]);
  const top = [...(await inList(sb, "lx_judgments", "jid", (authored || []).map((r) => r.jid), "jid,title,citation,year,outcome,times_cited")).values()]
    .sort((a, b) => (b.times_cited || 0) - (a.times_cited || 0)).slice(0, 15);
  const dims = {};
  (stats || []).forEach((s) => { (dims[s.dimension] ||= []).push(s); });
  const all = dims.All?.[0];

  return (
    <>
      <Crumbs items={[{ label: "Research", href: "/library" }, { label: "Judges", href: "/library/judges" }, { label: judge.name }]} />
      <Head eyebrow="Supreme Court of India" title={`Justice ${judge.name}`} sub={`Judgments on record ${judge.first_year}–${judge.last_year}`}>
        <Link className="lx-btn" href={`/library/judgments?judge=${encodeURIComponent(id)}`}>All judgments on the bench</Link>
      </Head>
      <div className="lx-grid c4" style={{ marginBottom: 18 }}>
        <div className="lx-card lx-stat"><div className="n">{n(judge.judgments)}</div><div className="l">Judgments on the bench</div></div>
        <div className="lx-card lx-stat"><div className="n">{n(judge.authored)}</div><div className="l">Judgments authored</div></div>
        <div className="lx-card lx-stat"><div className="n">{all ? `${Math.round(all.success_rate_pct || 0)}%` : "—"}</div><div className="l">Appeals allowed (fully)</div></div>
        <div className="lx-card lx-stat"><div className="n">{all ? n((all.bail_granted || 0) + (all.bail_refused || 0)) : "—"}</div><div className="l">Bail matters ({all ? `${n(all.bail_granted)} granted` : "—"})</div></div>
      </div>
      <div className="lx-note info" style={{ marginBottom: 18 }}>Figures are counted from the headnotes and disposal lines of the judgments in the Lexifyi database. Use them as a research pointer, not as a prediction of any case.</div>
      <div className="lx-split">
        <div className="lx-grid">
          {["Subject", "Criminal relief", "Case type"].filter((d) => dims[d]).map((d) => (
            <Card key={d} title={`By ${d.toLowerCase()}`}>
              <table className="lx-table">
                <thead><tr><th>{d}</th><th>Decided</th><th>Allowed</th><th>Partly</th><th>Dismissed</th><th>Allowed %</th></tr></thead>
                <tbody>{dims[d].slice(0, 15).map((s) => (
                  <tr key={s.category}>
                    <td>{s.category}</td><td>{s.decided}</td><td>{s.appellant_succeeded}</td><td>{s.partly}</td><td>{s.failed}</td>
                    <td><div style={{ display: "flex", alignItems: "center", gap: 8 }}><div style={{ flex: 1, height: 6, background: "#eef2f7", borderRadius: 4, minWidth: 50 }}><div style={{ width: `${Math.min(100, s.success_rate_pct || 0)}%`, height: 6, background: "#3b5bdb", borderRadius: 4 }} /></div>{Math.round(s.success_rate_pct || 0)}%</div></td>
                  </tr>
                ))}</tbody>
              </table>
            </Card>
          ))}
        </div>
        <Card title="Most cited judgments authored" count={top.length}>
          <ul className="lx-list">{top.map((j) => (
            <li key={j.jid}><Link className="lx-row" href={hrefFor.judgment(j.jid)}><span><div className="lx-row-title" style={{ fontSize: 13.5 }}>{j.title}</div><div className="lx-row-sub">{j.citation} · {j.year} {j.times_cited ? `· cited ${j.times_cited}×` : ""}</div></span><span className="lx-row-meta"><OutcomeBadge outcome={j.outcome} /></span></Link></li>
          ))}</ul>
        </Card>
      </div>
    </>
  );
}
