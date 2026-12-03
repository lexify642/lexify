"use client";

import { useEffect, useMemo, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

const inr = (v) => "₹ " + Number(v || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

export default function FeeCalculator({ tables }) {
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

  const v = Number(String(value).replace(/[, ]/g, ""));
  const band = v > 0 ? bands.find((b) => (b.value_from == null || v > Number(b.value_from)) && (b.value_to == null || v <= Number(b.value_to))) : null;
  const last = bands[bands.length - 1];
  const beyond = v > 0 && !band && last && v > Number(last.value_to);

  return (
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
  );
}
