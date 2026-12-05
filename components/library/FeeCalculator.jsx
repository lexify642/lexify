"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { FolderKanban, Save, Printer, Check } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { useCases } from "@/components/cases/CasesContext";
import { saveRecord, listRecords } from "@/lib/matterRecords.client";

const inr = (v) => "₹ " + Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

export default function FeeCalculator({ tables, caseNo: initialCase }) {
  const { cases } = useCases();
  const [caseNo, setCaseNo] = useState(initialCase || "");
  const matter = cases.find((c) => c.no === caseNo) || null;
  const [saved, setSaved] = useState([]);
  const [msg, setMsg] = useState("");
  const jurisdictions = useMemo(() => [...new Set(tables.map((t) => t.jurisdiction))], [tables]);
  const [jur, setJur] = useState(jurisdictions.includes("Maharashtra") ? "Maharashtra" : jurisdictions[0] || "");
  const options = tables.filter((t) => t.jurisdiction === jur);
  const [table, setTable] = useState("");
  const [value, setValue] = useState("");
  const [bands, setBands] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => { setTable(options[0]?.fee_table || ""); }, [jur]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!jur || !table) return;
    let live = true;
    setBusy(true);
    createSupabaseBrowserClient().from("lx_fee_bands").select("*").eq("jurisdiction", jur).eq("fee_table", table).order("band_no").limit(1000)
      .then(({ data }) => { if (live) { setBands(data || []); setBusy(false); } });
    return () => { live = false; };
  }, [jur, table]);

  useEffect(() => {
    if (!caseNo) { setSaved([]); return; }
    listRecords(caseNo, "court_fee").then(setSaved).catch(() => setSaved([]));
  }, [caseNo]);

  const v = Number(String(value).replace(/[, ]/g, ""));
  const band = v > 0 ? bands.find((b) => (b.value_from == null || v > Number(b.value_from)) && (b.value_to == null || v <= Number(b.value_to))) : null;
  const last = bands[bands.length - 1];
  const beyond = v > 0 && !band && last && v > Number(last.value_to);

  async function saveToMatter() {
    if (!matter || !band) return;
    try {
      const row = await saveRecord(matter.no, "court_fee", `Court fee ${inr(band.fee_inr)} on ${inr(v)}`, {
        jurisdiction: jur, table, value: v, fee: Number(band.fee_inr), slab: band.band_no, legalBasis: band.legal_basis, client: matter.client?.name || "",
      });
      setSaved((x) => [row, ...x]);
      setMsg("Saved to the matter.");
      setTimeout(() => setMsg(""), 3000);
    } catch (e) { setMsg(e.message); }
  }

  function printSlip() {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<!doctype html><meta charset="utf-8"><title>Court fee</title><body style="font-family:Georgia,serif;margin:2cm;line-height:1.6">
      <h2>Court fee computation</h2>
      ${matter ? `<p><b>Matter:</b> ${matter.parties} (${matter.number || matter.no})<br><b>Client:</b> ${matter.client?.name || "—"}<br><b>Court:</b> ${matter.court || "—"}</p>` : ""}
      <p><b>State / forum:</b> ${jur}<br><b>Fee table:</b> ${table}<br><b>Value of claim:</b> ${inr(v)}</p>
      <p style="font-size:20px"><b>Court fee payable: ${band ? inr(band.fee_inr) : "—"}</b></p>
      <p style="color:#555">${band ? `Slab ${band.band_no}. Basis: ${band.legal_basis || ""}` : ""}</p>
      <p style="color:#777;font-size:12px">Computed on Lexifyi on ${new Date().toLocaleDateString("en-IN")}. Verify against the latest notification before filing.</p></body>`);
    w.document.close(); setTimeout(() => w.print(), 300);
  }

  return (
    <>
    <section className="lx-card lx-card-pad fee-link">
      <label className="fee-link-pick"><FolderKanban size={16} />
        <select className="lx-select" value={caseNo} onChange={(e) => setCaseNo(e.target.value)}>
          <option value="">Link to a matter (optional)</option>
          {cases.map((c) => <option key={c.no} value={c.no}>{c.parties} · {c.number || c.no}</option>)}
        </select>
      </label>
      {matter ? (
        <div className="fee-link-meta">
          <span><small>Client</small><b>{matter.client?.name || "—"}</b></span>
          <span><small>Court</small><b>{[matter.court, matter.city].filter(Boolean).join(", ") || "—"}</b></span>
          <span><small>Stage</small><b>{matter.stage || "—"}</b></span>
          <Link className="lx-btn ghost sm" href={`/cases/${encodeURIComponent(matter.no)}`}>Open matter</Link>
        </div>
      ) : <span className="lx-muted" style={{ fontSize: 13 }}>Linking saves each calculation in the matter&apos;s briefcase and shows the client.</span>}
    </section>
    <div className="lx-split">
      <section className="lx-card lx-card-pad">
        <div className="lx-grid c2" style={{ marginBottom: 14 }}>
          <label><div className="lx-row-sub" style={{ marginBottom: 6 }}>State / forum</div>
            <select className="lx-select" style={{ width: "100%" }} value={jur} onChange={(e) => setJur(e.target.value)}>{jurisdictions.map((j) => <option key={j}>{j}</option>)}</select>
          </label>
          <label><div className="lx-row-sub" style={{ marginBottom: 6 }}>Fee table</div>
            <select className="lx-select" style={{ width: "100%" }} value={table} onChange={(e) => setTable(e.target.value)}>{options.map((o) => <option key={o.fee_table}>{o.fee_table}</option>)}</select>
          </label>
        </div>
        <label><div className="lx-row-sub" style={{ marginBottom: 6 }}>Value of the claim / subject matter (₹)</div>
          <input className="lx-input" style={{ width: "100%", fontSize: 18, height: 48 }} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="e.g. 1500000" />
        </label>
        <div style={{ marginTop: 18, padding: 18, borderRadius: 12, background: "linear-gradient(135deg,#0b1220,#1b2a52)", color: "#fff" }}>
          <div style={{ fontSize: 12, letterSpacing: ".12em", textTransform: "uppercase", color: "#a5b4fc" }}>Court fee payable</div>
          <div style={{ fontSize: 32, fontWeight: 600, marginTop: 4 }}>{busy ? "…" : band ? inr(band.fee_inr) : beyond ? "See rule below" : "—"}</div>
          {band && <div style={{ fontSize: 13, color: "#cbd5e1", marginTop: 6 }}>Slab {band.band_no}: above {inr(band.value_from)} up to {inr(band.value_to)}</div>}
          {beyond && <div style={{ fontSize: 13, color: "#fde68a", marginTop: 6 }}>{last.beyond_rule || "Value exceeds the last slab in the table."}</div>}
        </div>
        {(band || last) && <div className="lx-foot">Basis: {(band || last).legal_basis}. {(band || last).status}. {(band || last).source_url && /^https?:/.test((band || last).source_url) && <a href={(band || last).source_url} target="_blank" rel="noreferrer" style={{ color: "#3b5bdb" }}>Source</a>}</div>}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
          <button className="lx-btn sm" disabled={!matter || !band} onClick={saveToMatter} title={matter ? "" : "Link a matter first"}><Save size={14} /> Save to matter</button>
          <button className="lx-btn ghost sm" disabled={!band} onClick={printSlip}><Printer size={14} /> Print / PDF</button>
          {msg && <span className="lx-badge green"><Check size={12} /> {msg}</span>}
        </div>
        {saved.length > 0 && (
          <div className="fee-saved">
            <div className="lx-row-sub" style={{ margin: "14px 0 6px" }}>Saved in this matter</div>
            {saved.slice(0, 6).map((r) => <div key={r.id} className="fee-saved-row"><span>{r.title}</span><small>{r.data?.table} · {new Date(r.created_at).toLocaleDateString("en-IN")}</small></div>)}
          </div>
        )}
        <div className="lx-note info" style={{ marginTop: 14 }}>Check the court-fee stamp vendor or the registry for the latest notification before filing.</div>
      </section>
      <section className="lx-card lx-card-pad">
        <h3>Slabs in this table <span className="count">{bands.length}</span></h3>
        <div style={{ maxHeight: 520, overflow: "auto" }}>
          <table className="lx-table">
            <thead><tr><th>Above</th><th>Up to</th><th>Fee</th></tr></thead>
            <tbody>{bands.map((b) => (
              <tr key={b.band_id} style={band?.band_id === b.band_id ? { background: "#eef2ff" } : undefined}>
                <td>{inr(b.value_from)}</td><td>{b.value_to == null ? "—" : inr(b.value_to)}</td><td><b>{inr(b.fee_inr)}</b></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>
    </div>
    </>
  );
}
