"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Eye, PenLine, ChevronLeft, ChevronRight, ArrowLeft } from "lucide-react";
import { getJson, editHref, TemplatePreviewModal } from "./templateBankShared";

export default function TemplateTypeWorkspace({ type }) {
  const sp = useSearchParams();
  const language = sp.get("language") || "english";
  const [q, setQ] = useState(sp.get("q") || "");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState(null);
  const [total, setTotal] = useState(0);
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      const u = new URLSearchParams({ lang: language, page: String(page) });
      if (type) u.set("type", type);
      if (q.trim()) u.set("q", q.trim());
      getJson(`/api/template-bank?${u}`).then((j) => { if (live) { setRows(j.data); setTotal(j.pagination?.total || 0); } }).catch(() => live && setRows([]));
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [type, q, page, language]);

  const pages = Math.max(1, Math.ceil(total / 30));
  const back = language !== "english" ? `/legal-drafts?language=${language}` : "/legal-drafts";

  return (
    <div className="page">
      <div className="heading-row">
        <div>
          <p className="eyebrow">TEMPLATE BANK</p>
          <h1 className="page-title">{type || "Search templates"}</h1>
          <p className="page-subtitle">{total} template{total === 1 ? "" : "s"} · open any one in the Drafting Engine to edit it with Word tools and swap clauses from the Clause Bank.</p>
        </div>
        <Link className="btn btn-outline" href={back}><ArrowLeft size={15} /> Template Bank</Link>
      </div>
      <section className="card">
        <div className="search" style={{ width: "100%" }}>
          <span>⌕</span>
          <input placeholder="Search template names…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        </div>
      </section>
      {rows === null ? <p className="lx-muted">Loading…</p> : !rows.length ? (
        <div className="no-cases"><b>No templates found</b><span>Try another word.</span></div>
      ) : (
        <div className="tb-list">
          {rows.map((r) => (
            <div key={r.template_id} className="tb-row">
              <div className="tb-row-main">
                <b>{r.name}</b>
                <span>{[r.builder_document || r.document_type, r.law_area, `${r.clause_count || 0} clauses`].filter(Boolean).join(" · ")}</span>
              </div>
              <span className="lx-mono tb-id">{r.template_id}</span>
              <button className="lx-btn ghost sm" onClick={() => setPreview(r.template_id)}><Eye size={14} /> Preview</button>
              <Link className="lx-btn sm" href={editHref(r.template_id)}><PenLine size={14} /> Edit template</Link>
            </div>
          ))}
        </div>
      )}
      {pages > 1 && (
        <div className="lx-pager">
          <button className="lx-btn ghost sm" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={14} /></button>
          Page {page} of {pages}
          <button className="lx-btn ghost sm" disabled={page >= pages} onClick={() => setPage(page + 1)}><ChevronRight size={14} /></button>
        </div>
      )}
      <TemplatePreviewModal id={preview} onClose={() => setPreview(null)} />
    </div>
  );
}
