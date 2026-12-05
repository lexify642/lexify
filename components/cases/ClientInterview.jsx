"use client";

import { useEffect, useState } from "react";
import { Save, Check, Loader2, Stethoscope } from "lucide-react";
import { listRecords, saveRecord, updateRecord } from "@/lib/matterRecords.client";
import { CASE_DOCS as DOCS } from "@/lib/caseDocs";

const TYPES = [["civil", "Civil / money"], ["property", "Property / land"], ["criminal", "Criminal"], ["cheque", "Cheque bounce (s.138)"], ["family", "Family / matrimonial"], ["consumer", "Consumer"], ["labour", "Service / labour"], ["other", "Other"]];
const SIDES = [["complainant", "Complainant / plaintiff / petitioner"], ["accused", "Accused / defendant / respondent"], ["", "Advice only / not decided"]];
const EMPTY = { matterType: "civil", side: "complainant", facts: "", incidentDate: "", place: "", opponent: "", govtParty: "no", relief: "", amount: "", property: "", firNo: "", policeStation: "", custody: "", returnMemoDate: "", noticeSent: "no", docsHave: [], docsOther: "", witnesses: "", priorCases: "", urgency: "", notes: "" };

// The first meeting with the client, saved in the matter. Case Intelligence and the
// health check read these answers.
export default function ClientInterview({ caseNo, onRunHealth }) {
  const [f, setF] = useState(EMPTY);
  const [rec, setRec] = useState(null);
  const [state, setState] = useState("loading");
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  useEffect(() => {
    listRecords(caseNo, "interview").then((rows) => {
      if (rows[0]) { setRec(rows[0]); setF({ ...EMPTY, ...rows[0].data }); }
      setState("idle");
    }).catch(() => setState("idle"));
  }, [caseNo]);

  async function save(andRun) {
    setState("saving");
    try {
      const title = `Client interview — ${new Date().toLocaleDateString("en-IN")}`;
      const r = rec ? await updateRecord(rec.id, { title, data: f }) : await saveRecord(caseNo, "interview", title, f);
      setRec(r); setState("saved"); setTimeout(() => setState("idle"), 2500);
      if (andRun) onRunHealth?.();
    } catch (e) { setState("idle"); alert(e.message); }
  }

  const toggleDoc = (d) => setF((x) => ({ ...x, docsHave: x.docsHave.includes(d) ? x.docsHave.filter((y) => y !== d) : [...x.docsHave, d] }));
  if (state === "loading") return <p className="lx-muted"><Loader2 size={14} className="lx-spin" /> Loading interview…</p>;

  return (
    <div className="iv">
      <div className="iv-head">
        <div><h3>Client interview</h3><p className="lx-muted">Note what the client tells you. Case Intelligence, the health check, drafting and limitation all use these answers.</p></div>
        {rec && <span className="lx-muted" style={{ fontSize: 12 }}>Last saved {new Date(rec.updated_at).toLocaleString("en-IN")} by {rec.created_by_name || "—"}</span>}
      </div>
      <div className="iv-grid">
        <label className="iv-f"><span>Type of matter</span><select value={f.matterType} onChange={set("matterType")}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="iv-f"><span>Client acts as</span><select value={f.side} onChange={set("side")}>{SIDES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="iv-f"><span>Date of incident / cause of action</span><input type="date" value={f.incidentDate} onChange={set("incidentDate")} /></label>
        <label className="iv-f"><span>Place / district</span><input value={f.place} onChange={set("place")} placeholder="Akola, Maharashtra" /></label>
        <label className="iv-f wide"><span>Facts in the client&apos;s words <b>*</b></span><textarea rows={7} value={f.facts} onChange={set("facts")} placeholder="Who did what, to whom, when and where; what was promised, paid, taken or said; what has happened since." /></label>
        <label className="iv-f wide"><span>Opposite party (name, address, relation)</span><input value={f.opponent} onChange={set("opponent")} /></label>
        <label className="iv-f"><span>Is the Government / a public body a party?</span><select value={f.govtParty} onChange={set("govtParty")}><option value="no">No</option><option value="yes">Yes</option></select></label>
        <label className="iv-f"><span>Amount involved (₹)</span><input value={f.amount} onChange={set("amount")} inputMode="decimal" /></label>
        <label className="iv-f wide"><span>What the client wants (relief)</span><input value={f.relief} onChange={set("relief")} placeholder="Recovery of ₹…, possession, bail, divorce, injunction…" /></label>
        {f.matterType === "property" && <label className="iv-f wide"><span>Property (village, survey / gat / CTS no., area)</span><input value={f.property} onChange={set("property")} /></label>}
        {f.matterType === "criminal" && <>
          <label className="iv-f"><span>FIR / crime no.</span><input value={f.firNo} onChange={set("firNo")} /></label>
          <label className="iv-f"><span>Police station</span><input value={f.policeStation} onChange={set("policeStation")} /></label>
          <label className="iv-f"><span>Custody status</span><select value={f.custody} onChange={set("custody")}><option value="">—</option><option value="not arrested">Not arrested</option><option value="in police custody">In police custody</option><option value="in judicial custody">In judicial custody</option><option value="on bail">On bail</option></select></label>
        </>}
        {f.matterType === "cheque" && <label className="iv-f"><span>Date of bank return memo</span><input type="date" value={f.returnMemoDate} onChange={set("returnMemoDate")} /></label>}
        {f.matterType !== "criminal" && <label className="iv-f"><span>Notice already sent?</span><select value={f.noticeSent} onChange={set("noticeSent")}><option value="no">No</option><option value="yes">Yes</option></select></label>}
        <div className="iv-f wide"><span>Documents the client has</span>
          <div className="iv-docs">{(DOCS[f.matterType] || DOCS.other).map((d) => (
            <label key={d} className={`iv-doc${f.docsHave.includes(d) ? " on" : ""}`}><input type="checkbox" checked={f.docsHave.includes(d)} onChange={() => toggleDoc(d)} /> {d}</label>
          ))}</div>
          <input value={f.docsOther} onChange={set("docsOther")} placeholder="Other documents" style={{ marginTop: 8 }} />
        </div>
        <label className="iv-f wide"><span>Witnesses</span><input value={f.witnesses} onChange={set("witnesses")} placeholder="Names and what they saw" /></label>
        <label className="iv-f wide"><span>Earlier cases / complaints between the parties</span><input value={f.priorCases} onChange={set("priorCases")} /></label>
        <label className="iv-f"><span>Urgency</span><select value={f.urgency} onChange={set("urgency")}><option value="">Normal</option><option value="urgent">Urgent — interim relief needed</option><option value="limitation">Limitation about to expire</option></select></label>
        <label className="iv-f wide"><span>Advocate&apos;s notes</span><textarea rows={3} value={f.notes} onChange={set("notes")} /></label>
      </div>
      <div className="iv-actions">
        <button className="lx-btn" onClick={() => save(false)} disabled={state === "saving"}>{state === "saved" ? <><Check size={15} /> Saved</> : <><Save size={15} /> Save interview</>}</button>
        <button className="lx-btn ghost" onClick={() => save(true)} disabled={state === "saving" || f.facts.trim().length < 30}><Stethoscope size={15} /> Save &amp; run case health check</button>
      </div>
    </div>
  );
}
