"use client";
import { useState } from "react";
import { useCases } from "@/components/cases/CasesContext";
import { saveRecord } from "@/lib/matterRecords.client";

/** One quiet row: pick a matter, save. Used by Ask, Arbitration and Document Review. */
export default function SaveToMatter({ title, data, caseNo = "" }) {
  const { cases = [] } = useCases() || {};
  const [no, setNo] = useState(caseNo);
  const [state, setState] = useState("");
  async function save() {
    setState("saving");
    try { await saveRecord(no, "research", title.slice(0, 200), data); setState("saved"); } catch (e) { setState(e.message); }
  }
  return (
    <div className="rs-bar rs-noprint">
      <select className="lx-select" value={no} onChange={(e) => { setNo(e.target.value); setState(""); }} aria-label="Matter">
        <option value="">Choose a matter…</option>
        {cases.map((c) => <option key={c.no} value={c.no}>{[c.no, c.parties].filter(Boolean).join(" · ")}</option>)}
      </select>
      <button type="button" className="lx-btn ghost sm" disabled={!no || state === "saving" || state === "saved"} onClick={save}>{state === "saving" ? "Saving…" : state === "saved" ? "Saved" : "Save to matter"}</button>
      {state && !["saving", "saved"].includes(state) && <span role="alert" className="lx-muted">{state}</span>}
    </div>
  );
}
