"use client";
import { useMemo, useState } from "react";
import { DEFAULTS, RULES, buildClause, clauseNotes } from "@/lib/arbitration/clause";
import CopyButton from "@/components/library/CopyButton";
import PointList from "@/components/research/PointList";

export default function ClauseBuilder() {
  const [v, setV] = useState(DEFAULTS);
  const set = (k) => (e) => setV((o) => ({ ...o, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const clause = useMemo(() => buildClause(v), [v]);
  const box = (k, label) => <label className="rs-check"><input type="checkbox" checked={v[k]} onChange={set(k)} /><span>{label}</span></label>;
  return (
    <>
      <div className="rs-fields">
        <label>Seat<input className="lx-input" value={v.seat} onChange={set("seat")} placeholder="Mumbai" /></label>
        <label>Hearing venue, if different<input className="lx-input" value={v.venue} onChange={set("venue")} /></label>
        <label>Institution<select className="lx-select" value={v.rules} onChange={set("rules")}>{RULES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</select></label>
        <label>Arbitrators<select className="lx-select" value={v.arbitrators} onChange={set("arbitrators")}><option value="1">One</option><option value="3">Three</option></select></label>
        <label>Language<input className="lx-input" value={v.language} onChange={set("language")} /></label>
        <label>Law of the contract<input className="lx-input" value={v.law} onChange={set("law")} /></label>
        <label>Days for settlement talks first<input className="lx-input" type="number" min="0" max="180" value={v.negotiate} onChange={set("negotiate")} /></label>
      </div>
      <div className="rs-bar" style={{ gap: 22, marginTop: 20 }}>
        {box("foreignSeat", "Seat is outside India")}{box("mediate", "Mediation first")}{box("fastTrack", "Fast track")}{box("interim", "Court interim relief")}{box("confidential", "Confidentiality")}
      </div>
      <section className="rs-sec">
        <h2>Your clause</h2>
        <div className="rs-clause">{clause}</div>
        <div className="rs-bar"><CopyButton text={clause} label="Copy clause" /></div>
      </section>
      <section className="rs-sec"><h2>Before you use it</h2><PointList items={clauseNotes(v)} /></section>
    </>
  );
}
