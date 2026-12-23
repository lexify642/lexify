import { Suspense } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Head } from "@/components/library/ui";
import DeadlineCalculator from "@/components/arbitration/DeadlineCalculator";
import ClauseBuilder from "@/components/arbitration/ClauseBuilder";

export const metadata = { title: "Arbitration · LEXIFYI" };

const TABS = [["deadlines", "Deadlines"], ["clause", "Clause builder"], ["cases", "Cases"]];
const TOPICS = [
  ["S7", "Is there an arbitration agreement?"], ["S8", "Sending a suit to arbitration"], ["S9", "Interim relief from court"], ["S11", "Appointing the arbitrator"],
  ["S12", "Bias and challenge to arbitrators"], ["S16", "Tribunal's own jurisdiction"], ["S29A", "Time limit for the award"], ["S34", "Setting aside an award"],
  ["S36", "Enforcing a domestic award"], ["S37", "Appeals"], ["S48", "Enforcing a foreign award"],
];
const COURTS = [["7_26", "Delhi"], ["27_1", "Bombay"], ["19_16", "Calcutta"], ["33_10", "Madras"], ["29_3", "Karnataka"], ["24_17", "Gujarat"]];

export default async function ArbitrationPage({ searchParams }) {
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab : "deadlines";
  return (
    <>
      <Head title="Arbitration" />
      <nav className="rs-subtabs" aria-label="Arbitration">
        {TABS.map(([k, l]) => <Link key={k} href={`/library/arbitration?tab=${k}`} className={k === tab ? "on" : ""} aria-current={k === tab ? "page" : undefined}>{l}</Link>)}
      </nav>
      {tab === "deadlines" && <Suspense fallback={<div className="cl-wait">Loading…</div>}><DeadlineCalculator /></Suspense>}
      {tab === "clause" && <ClauseBuilder />}
      {tab === "cases" && (
        <div className="rs-body">
          <h2 style={{ fontSize: 17, margin: "0 0 6px" }}>Supreme Court, by question</h2>
          <ul className="lx-list">
            {TOPICS.map(([s, label]) => (
              <li key={s}><Link className="lx-row" href={`/library/case-law?section=CEN-1996-26:${s}&sort=cited`}><span className="lx-num">s. {s.slice(1)}</span><span className="lx-row-title">{label}</span><span className="lx-row-meta"><ChevronRight size={16} /></span></Link></li>
            ))}
          </ul>
          <section className="rs-sec">
            <h2>High Courts, this year</h2>
            <div className="lx-chips">{COURTS.map(([c, l]) => <Link key={c} className="lx-chip" href={`/library/case-law?court=${c}&q=arbitration`}>{l}</Link>)}</div>
          </section>
        </div>
      )}
    </>
  );
}
