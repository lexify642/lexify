"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Plus, Upload, Download, LayoutGrid, Table2, Search, Trash2, Pencil, Save, X, Loader2, ChevronLeft, ChevronRight, ArrowLeft, FileSpreadsheet, Check, RotateCcw,
} from "lucide-react";

async function api(url, opts) {
  const r = await fetch(url, opts);
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw new Error(j?.error?.message || "Request failed.");
  return j;
}
const short = (v, n = 90) => {
  if (v === null || v === undefined) return "";
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  return s.length > n ? s.slice(0, n) + "…" : s;
};
const asInput = (v) => (v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
const kindOf = (t) => (/\[\]$/.test(t) ? "array" : /^jsonb?/.test(t) ? "json" : /^(integer|bigint|smallint|numeric|real|double)/.test(t) ? "number" : /^boolean/.test(t) ? "bool" : /^date$/.test(t) ? "date" : /^timestamp/.test(t) ? "ts" : "text");
const pkOf = (table, row) => Object.fromEntries(table.pk.map((k) => [k, row[k]]));
const keyOf = (table, row) => table.pk.map((k) => row[k]).join("¦") || JSON.stringify(row).slice(0, 80);

function FieldInput({ col, value, onChange }) {
  const k = kindOf(col.type);
  if (k === "bool") return <select className="lx-select" value={value === true || value === "true" ? "true" : value === false || value === "false" ? "false" : ""} onChange={(e) => onChange(e.target.value === "" ? null : e.target.value === "true")}><option value="">—</option><option value="true">Yes</option><option value="false">No</option></select>;
  if (k === "number") return <input className="lx-input" inputMode="decimal" value={asInput(value)} onChange={(e) => onChange(e.target.value)} />;
  if (k === "date") return <input className="lx-input" type="date" value={asInput(value).slice(0, 10)} onChange={(e) => onChange(e.target.value)} />;
  const s = asInput(value);
  if (k === "json" || k === "array" || s.length > 80 || /text|note|description|summary|explanation|headnote/.test(col.name)) {
    return <textarea className="lx-input dm-ta" rows={Math.min(10, Math.max(3, Math.ceil(s.length / 90)))} value={s} onChange={(e) => onChange(e.target.value)} placeholder={k === "array" ? "Separate items with ; or ," : k === "json" ? "JSON" : ""} />;
  }
  return <input className="lx-input" value={s} onChange={(e) => onChange(e.target.value)} />;
}

function RowForm({ table, row, onClose, onSaved }) {
  const isNew = !row;
  const [vals, setVals] = useState(() => (row ? { ...row } : {}));
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const cols = table.columns.filter((c) => !(isNew && c.default && /gen_random_uuid|now\(\)|nextval/.test(c.default)));
  async function save() {
    setBusy(true); setErr("");
    try {
      if (isNew) await api(`/api/admin/db/${table.name}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rows: [vals], mode: "insert" }) });
      else {
        const changed = Object.fromEntries(Object.entries(vals).filter(([k, v]) => asInput(v) !== asInput(row[k])));
        await api(`/api/admin/db/${table.name}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pk: pkOf(table, row), values: changed }) });
      }
      onSaved();
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  return (
    <div className="dm-modal-back" onClick={onClose} role="presentation">
      <div className="dm-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <header><h3>{isNew ? "Add a row" : "Edit row"} <span className="lx-mono">{table.name}</span></h3><button className="lx-btn ghost sm" onClick={onClose} aria-label="Close"><X size={14} /></button></header>
        <div className="dm-form">
          {cols.map((c) => (
            <label key={c.name} className={`dm-field${kindOf(c.type) === "json" || asInput(vals[c.name]).length > 80 ? " wide" : ""}`}>
              <span>{c.name}{table.pk.includes(c.name) && <b className="dm-pk">key</b>}{!c.nullable && !c.default && <b className="dm-req">*</b>}<em>{c.type}</em></span>
              {!isNew && table.pk.includes(c.name) ? <input className="lx-input" value={asInput(vals[c.name])} disabled /> : <FieldInput col={c} value={vals[c.name]} onChange={(v) => setVals((x) => ({ ...x, [c.name]: v }))} />}
            </label>
          ))}
        </div>
        {err && <div className="lx-note" style={{ margin: "0 18px" }}>{err}</div>}
        <footer><button className="lx-btn ghost" onClick={onClose}>Cancel</button><button className="lx-btn" onClick={save} disabled={busy}>{busy ? <Loader2 size={14} className="lx-spin" /> : <Save size={14} />} {isNew ? "Add row" : "Save changes"}</button></footer>
      </div>
    </div>
  );
}

// Excel upload: read the sheet in the browser, show it as an editable grid, then import in batches.
function ExcelImport({ table, onClose, onDone }) {
  const [rows, setRows] = useState(null);
  const [headers, setHeaders] = useState([]);
  const [mode, setMode] = useState(table.pk.length ? "upsert" : "insert");
  const [prog, setProg] = useState(null);
  const [err, setErr] = useState("");
  const [sheetNames, setSheetNames] = useState([]);
  const wbRef = useRef(null);
  const colNames = new Set(table.columns.map((c) => c.name));

  function readSheet(ws) {
    const hdr = [];
    ws.getRow(1).eachCell({ includeEmpty: false }, (cell, i) => { hdr[i] = String(cell.text || "").trim(); });
    const out = [];
    ws.eachRow({ includeEmpty: false }, (r, n) => {
      if (n === 1) return;
      const o = {};
      hdr.forEach((h, i) => {
        if (!h) return;
        const cell = r.getCell(i);
        let v = cell.value;
        if (v && typeof v === "object") v = v.text ?? v.result ?? (v instanceof Date ? v.toISOString().slice(0, 10) : v.richText ? v.richText.map((x) => x.text).join("") : cell.text);
        o[h] = v ?? "";
      });
      if (Object.values(o).some((x) => x !== "" && x !== null)) out.push(o);
    });
    setHeaders(hdr.filter(Boolean));
    setRows(out);
  }
  async function onFile(file) {
    setErr("");
    try {
      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      if (/\.csv$/i.test(file.name)) {
        const text = await file.text();
        const lines = text.split(/\r?\n/).filter((l) => l.trim());
        const parse = (l) => { const r = []; let cur = "", q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ",") { r.push(cur); cur = ""; } else cur += ch; } r.push(cur); return r; };
        const hdr = parse(lines[0]).map((h) => h.trim());
        setHeaders(hdr);
        setRows(lines.slice(1).map((l) => Object.fromEntries(parse(l).map((v, i) => [hdr[i], v]))));
        return;
      }
      await wb.xlsx.load(await file.arrayBuffer());
      wbRef.current = wb;
      setSheetNames(wb.worksheets.map((w) => w.name));
      const ws = wb.worksheets.find((w) => w.name === table.name) || wb.worksheets[0];
      readSheet(ws);
    } catch (e) { setErr(`Could not read the file: ${e.message}`); }
  }
  const unknown = headers.filter((h) => !colNames.has(h));
  const known = headers.filter((h) => colNames.has(h));
  const missingPk = table.pk.filter((k) => !headers.includes(k));
  const edit = (i, h, v) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [h]: v } : r)));

  async function doImport() {
    setErr(""); setProg({ done: 0, total: rows.length, saved: 0 });
    let saved = 0;
    for (let i = 0; i < rows.length; i += 500) {
      const batch = rows.slice(i, i + 500).map((r) => Object.fromEntries(known.map((h) => [h, r[h]])));
      try {
        const j = await api(`/api/admin/db/${table.name}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rows: batch, mode }) });
        saved += j.data.saved;
      } catch (e) { setErr(`Rows ${i + 2}–${i + batch.length + 1}: ${e.message}`); setProg(null); return; }
      setProg({ done: Math.min(rows.length, i + 500), total: rows.length, saved });
    }
    onDone(saved);
  }

  return (
    <div className="dm-modal-back" onClick={onClose} role="presentation">
      <div className="dm-modal xl" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <header><h3><FileSpreadsheet size={17} /> Upload Excel into <span className="lx-mono">{table.name}</span></h3><button className="lx-btn ghost sm" onClick={onClose} aria-label="Close"><X size={14} /></button></header>
        <div className="dm-import">
          {!rows ? (
            <label className="dm-drop">
              <input type="file" accept=".xlsx,.csv" hidden onChange={(e) => e.target.files[0] && onFile(e.target.files[0])} />
              <Upload size={24} />
              <b>Choose an .xlsx or .csv file</b>
              <span>Row 1 must hold the column names of this table ({table.columns.slice(0, 6).map((c) => c.name).join(", ")}…). Use “Download Excel” to get the exact format.</span>
            </label>
          ) : (
            <>
              <div className="dm-import-bar">
                {sheetNames.length > 1 && <select className="lx-select" onChange={(e) => readSheet(wbRef.current.getWorksheet(e.target.value))}>{sheetNames.map((s) => <option key={s}>{s}</option>)}</select>}
                <span><b>{rows.length.toLocaleString("en-IN")}</b> rows · {known.length} matching columns</span>
                {unknown.length > 0 && <span className="lx-badge amber">Ignored: {unknown.join(", ")}</span>}
                {mode === "upsert" && missingPk.length > 0 && <span className="lx-badge red">Key column {missingPk.join(", ")} missing — new rows will be added</span>}
                <span style={{ flex: 1 }} />
                <select className="lx-select" value={mode} onChange={(e) => setMode(e.target.value)}>
                  {table.pk.length > 0 && <option value="upsert">Add new + update existing (by {table.pk.join(", ")})</option>}
                  <option value="insert">Add as new rows only</option>
                </select>
              </div>
              <div className="dm-sheet-wrap tall">
                <table className="dm-sheet">
                  <thead><tr><th>#</th>{known.map((h) => <th key={h}>{h}</th>)}</tr></thead>
                  <tbody>{rows.slice(0, 200).map((r, i) => (
                    <tr key={i}><td className="n">{i + 2}</td>{known.map((h) => <td key={h}><input value={asInput(r[h])} onChange={(e) => edit(i, h, e.target.value)} /></td>)}</tr>
                  ))}</tbody>
                </table>
              </div>
              {rows.length > 200 && <p className="lx-muted" style={{ fontSize: 12 }}>Showing the first 200 rows for editing; all {rows.length.toLocaleString("en-IN")} rows will be imported.</p>}
            </>
          )}
          {err && <div className="lx-note">{err}</div>}
        </div>
        <footer>
          {prog && <span className="lx-muted">{prog.done.toLocaleString("en-IN")} / {prog.total.toLocaleString("en-IN")} rows sent · {prog.saved} saved</span>}
          <button className="lx-btn ghost" onClick={onClose}>Cancel</button>
          {rows && <button className="lx-btn" onClick={doImport} disabled={!!prog || !known.length}>{prog ? <Loader2 size={14} className="lx-spin" /> : <Upload size={14} />} Import {rows.length.toLocaleString("en-IN")} rows</button>}
        </footer>
      </div>
    </div>
  );
}

export default function DataManager({ name, initialQ = "" }) {
  const [table, setTable] = useState(null);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(null);
  const [page, setPage] = useState(1);
  const [per, setPer] = useState(50);
  const [q, setQ] = useState(initialQ);
  const [col, setCol] = useState("");
  const [op, setOp] = useState("ilike");
  const [val, setVal] = useState("");
  const [sort, setSort] = useState("");
  const [dir, setDir] = useState("asc");
  const [view, setView] = useState("sheet");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [sel, setSel] = useState(new Set());
  const [edits, setEdits] = useState({}); // rowKey -> {col: value}
  const [editCell, setEditCell] = useState(null);
  const [form, setForm] = useState(null); // {row} | {new:true}
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const params = useCallback((extra = {}) => {
    const u = new URLSearchParams({ page: String(page), per: String(per) });
    if (q.trim()) u.set("q", q.trim());
    if (col && (val || op === "empty")) { u.set("col", col); u.set("op", op); u.set("val", op === "empty" ? "1" : val); }
    if (sort) { u.set("sort", sort); u.set("dir", dir); }
    Object.entries(extra).forEach(([k, v]) => u.set(k, String(v)));
    return u;
  }, [page, per, q, col, op, val, sort, dir]);

  const load = useCallback(async () => {
    setBusy(true); setErr("");
    try {
      const j = await api(`/api/admin/db/${name}?${params()}`);
      setTable(j.data.table); setRows(j.data.rows); setTotal(j.pagination?.total ?? null); setSel(new Set()); setEdits({});
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }, [name, params]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const pages = total ? Math.max(1, Math.ceil(total / per)) : null;
  const shownCols = useMemo(() => table?.columns || [], [table]);
  const editCount = Object.values(edits).reduce((a, x) => a + Object.keys(x).length, 0);
  const flash = (m) => { setMsg(m); setTimeout(() => setMsg(""), 3500); };

  async function saveEdits() {
    setBusy(true);
    let ok = 0;
    for (const r of rows) {
      const ch = edits[keyOf(table, r)];
      if (!ch) continue;
      try { await api(`/api/admin/db/${name}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pk: pkOf(table, r), values: ch }) }); ok++; }
      catch (e) { setErr(`${keyOf(table, r)}: ${e.message}`); }
    }
    flash(`${ok} row(s) updated.`);
    await load();
  }
  async function delRows(list) {
    if (!list.length || !window.confirm(`Delete ${list.length} row(s) from ${name}? This cannot be undone.`)) return;
    try {
      const j = await api(`/api/admin/db/${name}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pks: list.map((r) => pkOf(table, r)) }) });
      flash(`${j.data.deleted} row(s) deleted.`); load();
    } catch (e) { setErr(e.message); }
  }
  async function exportXlsx(headersOnly) {
    setExporting(true);
    try {
      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet(name.slice(0, 31));
      ws.columns = table.columns.map((c) => ({ header: c.name, key: c.name, width: Math.min(60, Math.max(12, c.name.length + 4)) }));
      ws.getRow(1).font = { bold: true };
      if (!headersOnly) {
        let p = 1, got = 0;
        for (;;) {
          const j = await api(`/api/admin/db/${name}?${params({ page: p, per: 5000, all: 1 })}`);
          j.data.rows.forEach((r) => ws.addRow(Object.fromEntries(table.columns.map((c) => [c.name, r[c.name] !== null && typeof r[c.name] === "object" ? JSON.stringify(r[c.name]) : r[c.name]]))));
          got += j.data.rows.length;
          if (j.data.rows.length < 5000 || got >= 50000) break;
          p++;
        }
      }
      const buf = await wb.xlsx.writeBuffer();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      a.download = `${name}${headersOnly ? "-template" : ""}.xlsx`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    } catch (e) { setErr(e.message); }
    setExporting(false);
  }

  if (!table && busy) return <div className="page"><p className="lx-muted"><Loader2 size={15} className="lx-spin" /> Loading {name}…</p></div>;
  if (!table) return <div className="page"><div className="lx-note">{err || "Unknown table."}</div><Link href="/admin" className="lx-btn ghost sm">Back to Admin</Link></div>;
  const titleCol = table.columns.find((c) => /^(name|title|term|full_name|parties)$/.test(c.name)) || table.columns.find((c) => kindOf(c.type) === "text") || table.columns[0];

  return (
    <div className="page dm">
      <div className="heading-row">
        <div>
          <p className="eyebrow"><Link href="/admin" className="dm-back"><ArrowLeft size={13} /> Admin Panel · Database</Link></p>
          <h1 className="page-title lx-mono">{name}</h1>
          <p className="page-subtitle">{total != null ? `${total.toLocaleString("en-IN")} rows` : "…"} · {table.columns.length} columns · key: {table.pk.join(", ") || "none"}</p>
        </div>
        <div className="dm-actions">
          {/^(lx_templates|lx_clauses|legal_draft_categories|legal_draft_subtypes)$/.test(name) && <Link className="lx-btn" href="/admin/template-bank"><FileSpreadsheet size={14} /> Upload Word templates</Link>}
          <button className="lx-btn" onClick={() => setForm({ new: true })}><Plus size={14} /> Add row</button>
          <button className="lx-btn ghost" onClick={() => setImporting(true)}><Upload size={14} /> Upload Excel</button>
          <button className="lx-btn ghost" onClick={() => exportXlsx(false)} disabled={exporting}>{exporting ? <Loader2 size={14} className="lx-spin" /> : <Download size={14} />} Download Excel</button>
          <button className="lx-btn ghost sm" onClick={() => exportXlsx(true)} title="Empty sheet with the column headers">Blank template</button>
        </div>
      </div>

      <section className="dm-filters lx-card">
        <div className="dm-search"><Search size={15} /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Search text in this table…" /></div>
        <select className="lx-select" value={col} onChange={(e) => { setCol(e.target.value); setPage(1); }}><option value="">Filter column…</option>{table.columns.map((c) => <option key={c.name}>{c.name}</option>)}</select>
        {col && <select className="lx-select" value={op} onChange={(e) => setOp(e.target.value)}><option value="ilike">contains</option><option value="eq">equals</option><option value="empty">is empty</option></select>}
        {col && op !== "empty" && <input className="lx-input" value={val} onChange={(e) => { setVal(e.target.value); setPage(1); }} placeholder="value" />}
        <select className="lx-select" value={sort} onChange={(e) => setSort(e.target.value)}><option value="">Sort…</option>{table.columns.map((c) => <option key={c.name}>{c.name}</option>)}</select>
        {sort && <select className="lx-select" value={dir} onChange={(e) => setDir(e.target.value)}><option value="asc">A → Z</option><option value="desc">Z → A</option></select>}
        <select className="lx-select" value={per} onChange={(e) => { setPer(+e.target.value); setPage(1); }}>{[25, 50, 100, 200].map((n) => <option key={n} value={n}>{n} / page</option>)}</select>
        {(q || col || sort) && <button className="lx-btn ghost sm" onClick={() => { setQ(""); setCol(""); setVal(""); setSort(""); setPage(1); }}><RotateCcw size={13} /> Clear</button>}
        <span style={{ flex: 1 }} />
        <div className="dm-view">
          <button className={view === "sheet" ? "on" : ""} onClick={() => setView("sheet")}><Table2 size={14} /> Sheet</button>
          <button className={view === "cards" ? "on" : ""} onClick={() => setView("cards")}><LayoutGrid size={14} /> Cards</button>
        </div>
      </section>

      {(err || msg || sel.size > 0 || editCount > 0) && (
        <div className="dm-status">
          {err && <span className="lx-badge red">{err}</span>}
          {msg && <span className="lx-badge green"><Check size={12} /> {msg}</span>}
          {sel.size > 0 && <button className="lx-btn ghost sm" onClick={() => delRows(rows.filter((r) => sel.has(keyOf(table, r))))}><Trash2 size={13} /> Delete {sel.size} selected</button>}
          {editCount > 0 && <><button className="lx-btn sm" onClick={saveEdits}><Save size={13} /> Save {editCount} change{editCount > 1 ? "s" : ""}</button><button className="lx-btn ghost sm" onClick={() => setEdits({})}>Discard</button></>}
        </div>
      )}

      {view === "sheet" ? (
        <div className="dm-sheet-wrap lx-card">
          <table className="dm-sheet">
            <thead><tr>
              <th className="chk"><input type="checkbox" checked={rows.length > 0 && sel.size === rows.length} onChange={(e) => setSel(e.target.checked ? new Set(rows.map((r) => keyOf(table, r))) : new Set())} /></th>
              {shownCols.map((c) => <th key={c.name} onClick={() => { setSort(c.name); setDir(sort === c.name && dir === "asc" ? "desc" : "asc"); }} title={c.type}>{c.name}{sort === c.name ? (dir === "asc" ? " ▲" : " ▼") : ""}</th>)}
              <th />
            </tr></thead>
            <tbody>
              {rows.map((r) => {
                const k = keyOf(table, r);
                return (
                  <tr key={k} className={sel.has(k) ? "sel" : ""}>
                    <td className="chk"><input type="checkbox" checked={sel.has(k)} onChange={(e) => setSel((s) => { const n = new Set(s); e.target.checked ? n.add(k) : n.delete(k); return n; })} /></td>
                    {shownCols.map((c) => {
                      const edited = edits[k]?.[c.name];
                      const isEd = editCell === `${k}|${c.name}`;
                      const v = edited !== undefined ? edited : r[c.name];
                      return (
                        <td key={c.name} className={edited !== undefined ? "edited" : ""} onDoubleClick={() => !table.pk.includes(c.name) && table.pk.length && setEditCell(`${k}|${c.name}`)}>
                          {isEd ? (
                            <textarea autoFocus className="dm-cell-ed" defaultValue={asInput(v)} onBlur={(e) => { const nv = e.target.value; setEditCell(null); if (nv !== asInput(r[c.name])) setEdits((x) => ({ ...x, [k]: { ...(x[k] || {}), [c.name]: nv } })); }} onKeyDown={(e) => { if (e.key === "Escape") setEditCell(null); if (e.key === "Enter" && !e.shiftKey) e.currentTarget.blur(); }} />
                          ) : <span title={asInput(v).slice(0, 600)}>{short(v)}</span>}
                        </td>
                      );
                    })}
                    <td className="act"><button onClick={() => setForm({ row: r })} title="Edit as card"><Pencil size={13} /></button><button onClick={() => delRows([r])} title="Delete"><Trash2 size={13} /></button></td>
                  </tr>
                );
              })}
              {!rows.length && !busy && <tr><td colSpan={shownCols.length + 2} className="dm-empty">No rows match.</td></tr>}
            </tbody>
          </table>
          <p className="dm-tip">Double-click a cell to edit it, then press “Save changes”. Click a column title to sort.</p>
        </div>
      ) : (
        <div className="dm-cards">
          {rows.map((r) => (
            <article key={keyOf(table, r)} className="dm-card">
              <header><b>{short(r[titleCol.name], 70) || "—"}</b><span className="lx-mono">{table.pk.map((k) => r[k]).join(" · ")}</span></header>
              <dl>{table.columns.filter((c) => c.name !== titleCol.name && !table.pk.includes(c.name)).slice(0, 7).map((c) => (
                <div key={c.name}><dt>{c.name}</dt><dd>{short(r[c.name], 140) || <i>—</i>}</dd></div>
              ))}</dl>
              <footer><button className="lx-btn ghost sm" onClick={() => setForm({ row: r })}><Pencil size={13} /> Edit</button><button className="lx-btn ghost sm" onClick={() => delRows([r])}><Trash2 size={13} /> Delete</button></footer>
            </article>
          ))}
          {!rows.length && !busy && <div className="dm-empty">No rows match.</div>}
        </div>
      )}

      <div className="lx-pager">
        <button className="lx-btn ghost sm" disabled={page <= 1 || busy} onClick={() => setPage(page - 1)}><ChevronLeft size={14} /></button>
        {busy ? <Loader2 size={14} className="lx-spin" /> : <>Page {page}{pages ? ` of ${pages.toLocaleString("en-IN")}` : ""}</>}
        <button className="lx-btn ghost sm" disabled={busy || (pages ? page >= pages : rows.length < per)} onClick={() => setPage(page + 1)}><ChevronRight size={14} /></button>
      </div>

      {form && <RowForm table={table} row={form.row} onClose={() => setForm(null)} onSaved={() => { setForm(null); flash(form.new ? "Row added." : "Row updated."); load(); }} />}
      {importing && <ExcelImport table={table} onClose={() => setImporting(false)} onDone={(n) => { setImporting(false); flash(`${n.toLocaleString("en-IN")} row(s) imported.`); load(); }} />}
    </div>
  );
}
