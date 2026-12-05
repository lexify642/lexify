"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Search, Pencil, Trash2, FileText, Loader2, ChevronLeft, ChevronRight, Upload, X } from "lucide-react";
import TemplateWordUpload from "./TemplateWordUpload";

// All Word files of one document type (e.g. every Affidavit), with edit / delete.
export default function TemplateFiles({ type, lang }) {
  const [rows, setRows] = useState(null);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [up, setUp] = useState(false);
  const load = useCallback(() => {
    const u = new URLSearchParams({ lang: lang.toLowerCase(), type, page: String(page) });
    if (q.trim()) u.set("q", q.trim());
    fetch(`/api/template-bank?${u}`).then((r) => r.json()).then((j) => { setRows(j.data || []); setTotal(j.pagination?.total || 0); }).catch(() => setRows([]));
  }, [type, lang, q, page]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  async function del(r) {
    if (!window.confirm(`Delete “${r.name}” from the Template Bank?`)) return;
    await fetch("/api/admin/db/lx_templates", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pks: [{ template_id: r.template_id }] }) });
    load();
  }
  const pages = Math.max(1, Math.ceil(total / 30));
  return (
    <div className="ad-page">
      <Link href="/admin/templates" className="ad-back"><ArrowLeft size={14} /> Template Bank</Link>
      <div className="ad-head">
        <div><h1>{type}</h1><p>{total} {lang} file{total === 1 ? "" : "s"}</p></div>
        <div className="ad-head-acts"><button className="ad-btn" onClick={() => setUp(true)}><Upload size={16} /> Upload Word files</button></div>
      </div>
      <div className="ad-search"><Search size={17} /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder={`Search ${type} files…`} /></div>
      {rows === null ? <p className="ad-muted"><Loader2 size={15} className="lx-spin" /> Loading…</p> : (
        <div className="ad-list">
          {rows.map((r) => (
            <div key={r.template_id} className="ad-item">
              <span className={`ad-thumb ${r.file_path ? "word" : ""}`}><FileText size={20} /></span>
              <div className="ad-item-main">
                <Link href={`/admin/templates/${encodeURIComponent(r.template_id)}`} className="ad-item-title">{r.name}</Link>
                <div className="ad-item-sub">
                  <span className="ad-mono">{r.template_id}</span><span>{r.clause_count || 0} paragraphs</span>
                  {r.extra?.last_edited_by ? <span>Edited by {r.extra.last_edited_by} · {new Date(r.extra.last_edited_at).toLocaleString("en-IN")} · {r.extra.last_edit_summary}</span> : <span>{r.file_path ? "Word file" : "Built from clauses"}</span>}
                </div>
              </div>
              <span className="ad-badge">{r.review_status || "—"}</span>
              <button className="ad-icon" onClick={() => del(r)} title="Delete"><Trash2 size={18} /></button>
              <Link className="ad-btn" href={`/admin/templates/${encodeURIComponent(r.template_id)}`}><Pencil size={15} /> Edit</Link>
            </div>
          ))}
          {!rows.length && <p className="ad-muted">No files.</p>}
        </div>
      )}
      {pages > 1 && <div className="ad-pager"><button className="ad-btn ghost sm" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={15} /></button>Page {page} of {pages}<button className="ad-btn ghost sm" disabled={page >= pages} onClick={() => setPage(page + 1)}><ChevronRight size={15} /></button></div>}
      {up && (
        <div className="dm-modal-back" onClick={() => setUp(false)} role="presentation">
          <div className="dm-modal xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <header><h3><Upload size={17} /> Upload Word files</h3><button className="lx-btn ghost sm" onClick={() => setUp(false)}><X size={14} /></button></header>
            <div className="dm-import"><TemplateWordUpload embedded initialLanguage={lang} onUploaded={load} /></div>
          </div>
        </div>
      )}
    </div>
  );
}
