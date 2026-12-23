import { Suspense } from "react";
import Link from "next/link";
import { FileText, Search } from "lucide-react";
import { db, pageOf } from "@/lib/library/db";
import { Empty, Head, Marked, OutcomeBadge, Pager, withParams } from "@/components/library/ui";
import { fmtDate, hrefFor, n } from "@/lib/library/links";
import { FIRST_YEAR, HIGH_COURTS, courtByCode, supremeCourtPdf, yearOptions } from "@/lib/caselaw/courts";
import { highlight } from "@/lib/caselaw/match";
import { searchHighCourt } from "@/lib/caselaw/hc";
import { SC_OUTCOMES, SORTS, searchSupremeCourt } from "@/lib/caselaw/sc";

export const metadata = { title: "Case Law · Legal Research · LEXIFYI" };
export const maxDuration = 60;

const BASE = "/library/case-law";
const PER = 20;

const EXAMPLES = [
  ["Seat and venue of arbitration", { q: "arbitration seat venue" }],
  ["Anticipatory bail", { q: '"anticipatory bail"' }],
  ["Section 138 cheque dishonour", { q: "cheque dishonour 138" }],
  ["Arbitration petitions, Delhi High Court", { court: "7_26", q: "arbitration" }],
];

function clean(sp) {
  const s = (v) => (typeof v === "string" ? v.trim().slice(0, 300) : "");
  const court = courtByCode(s(sp.court)) ? s(sp.court) : "";
  const yr = (v) => { const y = parseInt(s(v), 10); return y >= FIRST_YEAR && y <= new Date().getFullYear() ? y : ""; };
  return {
    court, q: s(sp.q),
    ...(court
      ? { year: yr(sp.year) || new Date().getFullYear(), judge: s(sp.judge) }
      : { from: yr(sp.from), to: yr(sp.to), outcome: SC_OUTCOMES.includes(s(sp.outcome)) ? s(sp.outcome) : "", sort: SORTS.some(([k]) => k === sp.sort) ? sp.sort : "", act: s(sp.act), section: s(sp.section) }),
  };
}

export default async function CaseLawPage({ searchParams }) {
  const sp = await searchParams;
  const p = clean(sp);
  const { page } = pageOf(sp, PER);
  const asked = Boolean(p.q || p.judge || p.act || p.section || p.outcome || p.from || p.to || sp.court || sp.sort);

  return (
    <>
      <Head title="Case Law" sub="Supreme Court judgments since 1950 and every High Court, each with the official PDF." />
      <CourtForm p={p} />
      {!asked ? (
        <div className="cl-start">
          <span className="lx-muted">Try</span>
          {EXAMPLES.map(([label, params]) => <Link key={label} className="lx-chip" href={withParams(BASE, params)}>{label}</Link>)}
        </div>
      ) : (
        <Suspense key={JSON.stringify([p, page])} fallback={<div className="cl-wait" role="status">{p.court ? `Reading ${courtByCode(p.court).name} records for ${p.year}. This can take up to 20 seconds.` : "Searching…"}</div>}>
          {p.court ? <HighCourtResults p={p} page={page} /> : <SupremeCourtResults p={p} page={page} />}
        </Suspense>
      )}
    </>
  );
}

function CourtForm({ p }) {
  const years = yearOptions();
  return (
    <form action={BASE} className="cl-form" key={JSON.stringify(p)}>
      <div className="lx-search">
        <input className="lx-input grow" name="q" defaultValue={p.q} placeholder={p.court ? "Party name, case number, or words from the opening lines" : 'Words, party names or an "exact phrase"'} aria-label="Search case law" />
        <button className="lx-btn"><Search size={15} /> Search</button>
      </div>
      <div className="cl-filters">
        <select className="lx-select" name="court" defaultValue={p.court} aria-label="Court">
          <option value="">Supreme Court of India</option>
          <optgroup label="High Courts">{HIGH_COURTS.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</optgroup>
        </select>
        {p.court ? (
          <>
            <select className="lx-select" name="year" defaultValue={p.year} aria-label="Year">{years.map((y) => <option key={y}>{y}</option>)}</select>
            <input className="lx-input" name="judge" defaultValue={p.judge} placeholder="Judge (optional)" aria-label="Judge" />
          </>
        ) : (
          <>
            <select className="lx-select" name="from" defaultValue={p.from} aria-label="From year"><option value="">From any year</option>{years.map((y) => <option key={y}>{y}</option>)}</select>
            <select className="lx-select" name="to" defaultValue={p.to} aria-label="To year"><option value="">To any year</option>{years.map((y) => <option key={y}>{y}</option>)}</select>
            <select className="lx-select" name="outcome" defaultValue={p.outcome} aria-label="Outcome"><option value="">Any outcome</option>{SC_OUTCOMES.map((o) => <option key={o}>{o}</option>)}</select>
            <select className="lx-select" name="sort" defaultValue={p.sort || "relevance"} aria-label="Sort by">{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            {p.act && <input type="hidden" name="act" value={p.act} />}
            {p.section && <input type="hidden" name="section" value={p.section} />}
          </>
        )}
      </div>
    </form>
  );
}

async function SupremeCourtResults({ p, page }) {
  let r;
  try {
    r = await searchSupremeCourt(await db(), { ...p, lim: PER, off: (page - 1) * PER });
  } catch (err) {
    console.error("[case-law sc]", err);
    return <div className="lx-note">The Supreme Court search did not finish. Please try fewer or more specific words.</div>;
  }
  return (
    <>
      {r.limited && <div className="lx-note" style={{ marginBottom: 14 }}>Searching case names and subjects only. Full headnote search starts once the database update 0014 has been run.</div>}
      {(p.act || p.section) && <p className="lx-muted cl-count">Only judgments that apply {p.section || p.act}. <Link href={withParams(BASE, { ...p, act: "", section: "" })}>Remove this filter</Link></p>}
      {!r.rows.length ? <Empty>No Supreme Court judgment matches. Try fewer words, or choose a High Court.</Empty> : (
        <>
          <p className="lx-muted cl-count">{n(r.total)} judgments</p>
          <ul className="lx-list cl-list">
            {r.rows.map((j) => {
              const pdf = supremeCourtPdf(j);
              return (
                <li key={j.jid}>
                  <Link className="cl-title" href={hrefFor.judgment(j.jid)}>{j.title}</Link>
                  <div className="lx-row-sub">{[j.citation || j.neutral_citation, fmtDate(j.decision_date) || j.year, j.subject].filter(Boolean).join(" · ")}</div>
                  {j.snippet && <p className="cl-snip"><Marked text={j.snippet} />…</p>}
                  <div className="cl-meta">
                    <OutcomeBadge outcome={j.outcome === "Not identified" ? null : j.outcome} />
                    {j.times_cited > 0 && <span className="lx-muted">Cited {n(j.times_cited)} times</span>}
                    {pdf && <a href={pdf} target="_blank" rel="noopener noreferrer"><FileText size={13} /> Official PDF</a>}
                  </div>
                </li>
              );
            })}
          </ul>
          <Pager base={BASE} params={p} page={page} per={PER} total={r.total} />
        </>
      )}
    </>
  );
}

async function HighCourtResults({ p, page }) {
  let r;
  try {
    r = await searchHighCourt({ ...p, page, per: PER });
  } catch (err) {
    console.error("[case-law hc]", err);
    return <div className="lx-note">The court records service did not answer in time. Please search again in a moment.</div>;
  }
  const others = [p.year + 1, p.year - 1, p.year - 2].filter((y) => y >= FIRST_YEAR && y <= new Date().getFullYear());
  return (
    <>
      <p className="lx-muted cl-count">
        {r.partial && "No judgment has all of these words. Showing those with some of them. "}
        {n(r.total)} of {n(r.scanned)} judgments in {p.year}{r.total > r.shown ? `, best ${n(r.shown)} shown` : ""}. Also try{" "}
        {others.map((y, i) => <span key={y}>{i > 0 && ", "}<Link href={withParams(BASE, { ...p, year: y })}>{y}</Link></span>)}.
      </p>
      {!r.rows.length ? <Empty>{r.scanned ? "No match. High Court search covers party names, case numbers, judges and opening lines, not the full judgment." : "The open court records have no judgments for this court and year."}</Empty> : (
        <>
          <ul className="lx-list cl-list">
            {r.rows.map((j) => {
              const href = j.file && `/api/caselaw/hc-pdf?${new URLSearchParams({ year: p.year, court: p.court, bench: j.bench, file: j.file })}`;
              return (
                <li key={`${j.bench}/${j.file || j.cnr}/${j.date}`}>
                  {href ? <a className="cl-title" href={href} target="_blank" rel="noopener noreferrer">{j.title}</a> : <span className="cl-title">{j.title}</span>}
                  <div className="lx-row-sub">{[fmtDate(j.date), j.judge, j.cnr && `CNR ${j.cnr}`].filter(Boolean).join(" · ")}</div>
                  {j.opening && <p className="cl-snip">{highlight(j.opening.slice(0, 320), r.terms).map((x, i) => (x.on ? <mark key={i}>{x.t}</mark> : <span key={i}>{x.t}</span>))}</p>}
                  <div className="cl-meta">
                    <OutcomeBadge outcome={j.disposal} />
                    {href && <a href={href} target="_blank" rel="noopener noreferrer"><FileText size={13} /> Official PDF</a>}
                  </div>
                </li>
              );
            })}
          </ul>
          <Pager base={BASE} params={p} page={page} per={PER} total={r.shown} />
        </>
      )}
      <p className="cl-source">Source: Indian High Court Judgments, from eCourts via AWS Open Data (CC BY 4.0).</p>
    </>
  );
}
