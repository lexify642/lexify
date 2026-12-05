"use client";

import { useState } from "react";
import { Upload, X, Loader2, FileSpreadsheet, Download } from "lucide-react";
import { openSheetFile, downloadSheet } from "@/lib/excel.client";
import { allFields, fieldForHeader, rowFromSheet } from "@/lib/adminFeatures";

// Excel upload for a content type (or a child list such as an Act's sections): columns are matched by
// their Excel header; columns without a database field are kept in "extra". Preview is editable.
export default function FeatureExcelImport({ target, parent, onClose, onDone }) {
  const fields = target.fields || allFields(target);
  const [book, setBook] = useState(null);
  const [sheet, setSheet] = useState("");
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [prog, setProg] = useState(null);

  async function onFile(file) {
    setErr("");
    try {
      const b = await openSheetFile(file);
      setBook(b); setSheet(b.sheetNames[0]); setData(b.read(b.sheetNames[0]));
    } catch (e) { setErr(`Could not read the file: ${e.message}`); }
  }
  const edit = (i, h, v) => setData((d) => ({ ...d, rows: d.rows.map((r, j) => (j === i ? { ...r, [h]: v } : r)) }));

  async function run() {
    setErr("");
    const base = parent ? { [target.fk]: parent[target.fk] } : {};
    let rows = data.rows.map((o) => rowFromSheet(fields, o, base));
    if (target.newId && parent) rows = rows.map((r) => (r[target.pk] ? r : { ...r, [target.pk]: target.newId(parent, r) }));
    const hasPk = target.pk !== "rid" && rows.every((r) => r[target.pk]);
    setProg({ done: 0, total: rows.length });
    let saved = 0;
    for (let i = 0; i < rows.length; i += 400) {
      const r = await fetch(`/api/admin/db/${target.table}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rows: rows.slice(i, i + 400), mode: hasPk ? "upsert" : "insert" }) });
      const j = await r.json().catch(() => null);
      if (!r.ok) { setErr(`Rows ${i + 2}–${Math.min(rows.length, i + 400) + 1}: ${j?.error?.message || "failed"}`); setProg(null); return; }
      saved += j.data.saved;
      setProg({ done: Math.min(rows.length, i + 400), total: rows.length });
    }
    onDone(saved);
  }

  const matched = data ? data.headers.filter((h) => fieldForHeader(fields, h)) : [];
  const other = data ? data.headers.filter((h) => !fieldForHeader(fields, h)) : [];
  return (
    <div className="dm-modal-back" onClick={onClose} role="presentation">
      <div className="dm-modal xl" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <header><h3><FileSpreadsheet size={17} /> Upload Excel — {target.label}</h3><button className="lx-btn ghost sm" onClick={onClose} aria-label="Close"><X size={14} /></button></header>
        <div className="dm-import">
          {!data ? (
            <>
              <label className="dm-drop">
                <input type="file" accept=".xlsx,.csv" hidden onChange={(e) => e.target.files[0] && onFile(e.target.files[0])} />
                <Upload size={24} /><b>Choose the Excel (.xlsx) or CSV file</b>
                <span>Row 1 must hold the column headings, as in your sheet: {fields.slice(0, 6).map((x) => x.label).join(", ")}…</span>
              </label>
              <button className="lx-btn ghost sm" style={{ alignSelf: "flex-start" }} onClick={() => downloadSheet(`${target.label} template`, fields.map((x) => ({ header: x.label, key: x.key })), [])}><Download size={13} /> Download blank sheet with these headings</button>
            </>
          ) : (
            <>
              <div className="dm-import-bar">
                {book.sheetNames.length > 1 && <select className="lx-select" value={sheet} onChange={(e) => { setSheet(e.target.value); setData(book.read(e.target.value)); }}>{book.sheetNames.map((s) => <option key={s}>{s}</option>)}</select>}
                <span><b>{data.rows.length.toLocaleString("en-IN")}</b> rows · {matched.length} columns matched</span>
                {other.length > 0 && <span className="lx-badge amber" title={other.join(", ")}>{other.length} other column(s) kept as extra information</span>}
                {parent && <span className="lx-badge blue">Into: {parent.title || parent[target.fk]}</span>}
              </div>
              <div className="dm-sheet-wrap tall">
                <table className="dm-sheet">
                  <thead><tr><th>#</th>{data.headers.map((h) => <th key={h} className={fieldForHeader(fields, h) ? "" : "extra"}>{h}</th>)}</tr></thead>
                  <tbody>{data.rows.slice(0, 150).map((r, i) => (
                    <tr key={i}><td className="n">{i + 2}</td>{data.headers.map((h) => <td key={h}><input value={r[h] ?? ""} onChange={(e) => edit(i, h, e.target.value)} /></td>)}</tr>
                  ))}</tbody>
                </table>
              </div>
              {data.rows.length > 150 && <p className="lx-muted" style={{ fontSize: 12 }}>Showing the first 150 rows for editing; all {data.rows.length.toLocaleString("en-IN")} rows will be saved.</p>}
            </>
          )}
          {err && <div className="lx-note">{err}</div>}
        </div>
        <footer>
          {prog && <span className="lx-muted">{prog.done.toLocaleString("en-IN")} / {prog.total.toLocaleString("en-IN")} rows saved</span>}
          <button className="lx-btn ghost" onClick={onClose}>Cancel</button>
          {data && <button className="lx-btn" onClick={run} disabled={!!prog}>{prog ? <Loader2 size={14} className="lx-spin" /> : <Upload size={14} />} Save {data.rows.length.toLocaleString("en-IN")} rows</button>}
        </footer>
      </div>
    </div>
  );
}
