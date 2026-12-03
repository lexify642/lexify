import Link from "next/link";
import { db, pageOf } from "@/lib/library/db";
import { Crumbs, Head, Pager, Empty, Marked, OutcomeBadge } from "@/components/library/ui";
import { hrefFor, fmtDate, n } from "@/lib/library/links";

export const metadata = { title: "Judgments · LEXIFYI" };
const OUTCOMES = ["Allowed", "Dismissed", "Partly allowed", "Disposed of", "Remanded"];

export default async function JudgmentsPage({ searchParams }) {
  const sp = await searchParams;
  const { page, per, from } = pageOf(sp, 20);
  const sb = await db();
  const args = {
    p_q: sp.q || null, p_yr_from: sp.from ? Number(sp.from) : null, p_yr_to: sp.to ? Number(sp.to) : null,
    p_judge: sp.judge || null, p_section: sp.section || null, p_outcome: sp.outcome || null, p_lim: per, p_off: from,
  };
  const { data: rows, error } = await sb.rpc("lx_search_judgments", args);
  const total = rows?.[0]?.total || 0;
  const [{ data: sec }, { data: judge }] = await Promise.all([
    sp.section ? sb.from("lx_sections").select("section_id,number,act_id,lx_acts(short_code,title)").eq("section_id", sp.section).maybeSingle() : { data: null },
    sp.judge ? sb.from("lx_judges").select("judge_id,name").eq("judge_id", sp.judge).maybeSingle() : { data: null },
  ]);
  const params = { q: sp.q, from: sp.from, to: sp.to, judge: sp.judge, section: sp.section, outcome: sp.outcome };

  return (
    <>
      <Crumbs items={[{ label: "Research", href: "/library" }, { label: "Judgments" }]} />
      <Head eyebrow="Case law" title="Supreme Court judgments"
        sub="Search headnotes, titles, subjects and citations. Use quotes for exact phrases (“legitimate expectation”), OR for alternatives, and - to exclude a word." />
      <form className="lx-search" action="/library/judgments">
        <input className="lx-input grow" name="q" defaultValue={sp.q || ""} placeholder='e.g. "anticipatory bail" cheque dishonour, or a party name / citation' />
        <input className="lx-input" style={{ width: 92 }} name="from" defaultValue={sp.from || ""} placeholder="From yr" inputMode="numeric" />
        <input className="lx-input" style={{ width: 92 }} name="to" defaultValue={sp.to || ""} placeholder="To yr" inputMode="numeric" />
        <select className="lx-select" name="outcome" defaultValue={sp.outcome || ""}>
          <option value="">Any outcome</option>{OUTCOMES.map((o) => <option key={o}>{o}</option>)}
        </select>
        {sp.section && <input type="hidden" name="section" value={sp.section} />}
        {sp.judge && <input type="hidden" name="judge" value={sp.judge} />}
        <button className="lx-btn">Search</button>
      </form>
      {(sec || judge) && (
        <div className="lx-chips" style={{ marginBottom: 14 }}>
          {sec && <Link className="lx-chip on" href={`/library/judgments?${new URLSearchParams({ ...params, section: "" }).toString()}`}>Applying {sec.lx_acts?.short_code || sec.lx_acts?.title} s. {sec.number} ✕</Link>}
          {judge && <Link className="lx-chip on" href={`/library/judgments?${new URLSearchParams({ ...params, judge: "" }).toString()}`}>Bench: {judge.name} ✕</Link>}
        </div>
      )}
      <section className="lx-card lx-card-pad">
        {error && <div className="lx-note">Search failed: {error.message}</div>}
        {!rows?.length ? <Empty>No judgments match. Try fewer words or remove a filter.</Empty> : (
          <ul className="lx-list">
            {rows.map((j) => (
              <li key={j.jid}>
                <Link className="lx-row" href={hrefFor.judgment(j.jid)}>
                  <span style={{ minWidth: 0 }}>
                    <div className="lx-row-title">{j.title}</div>
                    <div className="lx-row-sub">{[j.citation, fmtDate(j.decision_date) || j.year, j.subject].filter(Boolean).join(" · ")}</div>
                    {j.snippet && <div className="lx-row-sub lx-snippet" style={{ color: "#334155", marginTop: 6 }}><Marked text={j.snippet} />…</div>}
                  </span>
                  <span className="lx-row-meta"><OutcomeBadge outcome={j.outcome} />{j.times_cited > 0 && <div style={{ marginTop: 6 }}>cited {n(j.times_cited)}×</div>}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Pager base="/library/judgments" params={params} page={page} per={per} total={total} />
    </>
  );
}
