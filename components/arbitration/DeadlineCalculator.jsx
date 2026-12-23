"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { FIELDS, deadlines, isWeekend, status } from "@/lib/arbitration/deadlines";
import { fmtDate, hrefFor } from "@/lib/library/links";
import CopyButton from "@/components/library/CopyButton";
import SaveToMatter from "@/components/research/SaveToMatter";
import { useSavedRecord } from "@/components/research/useSavedRecord";

const EMPTY = { commercial: true, highCourt: true, international: false, fastTrack: false };
const TAG = { outer: "Outer limit", target: "Target", from: "Opens on" };

export default function DeadlineCalculator() {
  const [v, setV] = useState(EMPTY);
  const { caseNo } = useSavedRecord("arbitration-deadlines", (d) => setV({ ...EMPTY, ...d.input }));
  const set = (k, x) => setV((o) => ({ ...o, [k]: x }));
  const list = useMemo(() => deadlines(v), [v]);
  const text = list.map((d) => `${fmtDate(d.date)}  ${d.title} (${d.section})`).join("\n");

  return (
    <>
      <p className="lx-muted" style={{ marginTop: 0 }}>Fill in only the dates you have.</p>
      <div className="rs-fields">
        {FIELDS.map((f) => (
          <label key={f.key}>{f.label}
            <input type="date" className="lx-input" value={v[f.key] || ""} onChange={(e) => set(f.key, e.target.value)} />
            <small>{f.help}</small>
          </label>
        ))}
      </div>
      <div className="rs-bar" style={{ gap: 22, marginTop: 20 }}>
        <Check on={v.international} set={(x) => set("international", x)}>International commercial arbitration</Check>
        <Check on={v.fastTrack} set={(x) => set("fastTrack", x)}>Fast track (section 29B)</Check>
        <Check on={v.commercial} set={(x) => set("commercial", x)}>Commercial dispute of specified value</Check>
        {!v.commercial && <Check on={v.highCourt} set={(x) => set("highCourt", x)}>Appeal goes to a High Court</Check>}
      </div>
      {list.length > 0 && (
        <section className="rs-sec" aria-live="polite">
          <h2>Deadlines</h2>
          <ul className="lx-list">
            {list.map((d) => {
              const st = d.kind === "from" && status(d.date).tone === "red" ? { tone: "green", text: "Open now" } : status(d.date);
              return (
                <li key={d.title + d.date} className="rs-due">
                  <span className="d">{fmtDate(d.date)}</span>
                  <span className="t">{d.title}</span>
                  <span className={`lx-badge ${st.tone}`}>{st.text}</span>
                  <span className="why">
                    {TAG[d.kind] && <b>{TAG[d.kind]}. </b>}{d.why}{d.kind !== "from" && isWeekend(d.date) && " This date is a weekend, so act before it."}{" "}
                    <Link style={{ color: "var(--blue)" }} href={hrefFor.section(d.sectionId)}>{d.section}</Link>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="cl-source">Worked out from the dates you entered. Confirm each one against the current Act, your agreement and court holidays.</p>
          <div className="rs-bar"><CopyButton text={text} label="Copy list" /></div>
          <SaveToMatter key={JSON.stringify(v)} title="Arbitration deadlines" data={{ type: "arbitration-deadlines", input: v }} caseNo={caseNo} />
        </section>
      )}
    </>
  );
}

function Check({ on, set, children }) {
  return <label className="rs-check" style={{ fontSize: 13.5 }}><input type="checkbox" checked={Boolean(on)} onChange={(e) => set(e.target.checked)} /><span>{children}</span></label>;
}
