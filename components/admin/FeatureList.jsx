"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Search, Pencil, Trash2, Upload, Table2, Loader2, ChevronLeft, ChevronRight } from "lucide-react";
import { FEATURES } from "@/lib/adminFeatures";
import FeatureExcelImport from "./FeatureExcelImport";

async function api(url, opts) {
  const r = await fetch(url, opts);
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw new Error(j?.error?.message || "Request failed.");
  return j;
}
const initials = (s) => String(s || "?").replace(/[^A-Za-z0-9ऀ-ॿ ]/g, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "•";

// List page for one content type (like a course list): search, edit, delete, add, Excel upload.
export default function FeatureList({ featureKey }) {
  const f = FEATURES[featureKey];
  const [rows, setRows] = useState(null);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [err, setErr] = useState("");
  const [importing, setImporting] = useState(false);
  const per = 30;

  const load = useCallback(async () => {
    setErr("");
    try {
      const u = new URLSearchParams({ page: String(page), per: String(per), sort: f.order });
      if (q.trim()) u.set("q", q.trim());
      const j = await api(`/api/admin/db/${f.table}?${u}`);
      setRows(j.data.rows); setTotal(j.pagination?.total ?? j.data.rows.length);
    } catch (e) { setErr(e.message); setRows([]); }
  }, [f, page, q]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  async function del(r) {
    if (!window.confirm(`Delete “${f.title(r)}”? This cannot be undone.`)) return;
    try {
      await api(`/api/admin/db/${f.table}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pks: [{ [f.pk]: r[f.pk] }] }) });
      load();
    } catch (e) { setErr(e.message); }
  }

  const pages = Math.max(1, Math.ceil(total / per));
  const empty = rows && !rows.length && !q;
  return (
    <div className="ad-page">
      <div className="ad-head">
        <div><h1>{f.label}</h1><p>{rows ? `${total.toLocaleString("en-IN")} ${f.label.toLowerCase()} total` : "Loading…"}</p></div>
        <div className="ad-head-acts">
          <Link className="ad-btn ghost" href={`/admin/data/${f.table}`}><Table2 size={16} /> Excel view</Link>
          <button className="ad-btn ghost" onClick={() => setImporting(true)}><Upload size={16} /> Upload Excel</button>
          <Link className="ad-btn" href={`/admin/c/${f.key}/new`}><Plus size={17} /> New {f.singular}</Link>
        </div>
      </div>

      {!empty && (
        <div className="ad-search"><Search size={17} /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder={`Search ${f.label.toLowerCase()}…`} /></div>
      )}
      {err && <div className="ad-alert">{err}</div>}

      {rows === null ? <p className="ad-muted"><Loader2 size={15} className="lx-spin" /> Loading…</p> : empty ? (
        <div className="ad-empty">
          <Upload size={30} />
          <h3>No {f.label.toLowerCase()} yet</h3>
          <p>Upload the Excel sheet. Every row becomes a card here, every column is kept and can be edited.</p>
          <button className="ad-btn" onClick={() => setImporting(true)}><Upload size={16} /> Upload Excel file</button>
        </div>
      ) : (
        <div className="ad-list">
          {rows.map((r) => (
            <div key={r[f.pk]} className="ad-item">
              <span className="ad-thumb">{initials(f.title(r))}</span>
              <div className="ad-item-main">
                <Link href={`/admin/c/${f.key}/${encodeURIComponent(r[f.pk])}`} className="ad-item-title">{f.title(r) || r[f.pk]}</Link>
                <div className="ad-item-sub">{f.sub(r).map((x, i) => <span key={i}>{String(x).slice(0, 80)}</span>)}<span className="ad-mono">{r[f.pk]}</span></div>
              </div>
              {f.badge?.(r) && <span className="ad-badge">{String(f.badge(r)).slice(0, 24)}</span>}
              <button className="ad-icon" onClick={() => del(r)} title="Delete"><Trash2 size={18} /></button>
              <Link className="ad-btn" href={`/admin/c/${f.key}/${encodeURIComponent(r[f.pk])}`}><Pencil size={15} /> Edit</Link>
            </div>
          ))}
          {!rows.length && <p className="ad-muted">Nothing matches “{q}”.</p>}
        </div>
      )}

      {pages > 1 && (
        <div className="ad-pager">
          <button className="ad-btn ghost sm" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={15} /></button>
          Page {page} of {pages.toLocaleString("en-IN")}
          <button className="ad-btn ghost sm" disabled={page >= pages} onClick={() => setPage(page + 1)}><ChevronRight size={15} /></button>
        </div>
      )}
      {importing && <FeatureExcelImport target={f} onClose={() => setImporting(false)} onDone={() => { setImporting(false); load(); }} />}
    </div>
  );
}
