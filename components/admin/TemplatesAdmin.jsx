"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FileStack, Upload, Search, ArrowUpRight, Loader2, X } from "lucide-react";
import TemplateWordUpload from "./TemplateWordUpload";

const LANGS = ["English", "Hindi", "Marathi", "Gujarati"];

// Template Bank in the admin panel: one card per document type (Affidavit, Sale Deed…), Word upload of
// files or whole folders (each file lands on the card named in its file name).
export default function TemplatesAdmin() {
  const [lang, setLang] = useState("English");
  const [types, setTypes] = useState(null);
  const [q, setQ] = useState("");
  const [up, setUp] = useState(false);
  const load = () => { setTypes(null); fetch(`/api/template-bank?lang=${lang.toLowerCase()}`).then((r) => r.json()).then((j) => setTypes(j.data || [])).catch(() => setTypes([])); };
  useEffect(load, [lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = (types || []).filter((t) => !q || t.doc_type.toLowerCase().includes(q.toLowerCase()));
  const total = (types || []).reduce((a, t) => a + t.n, 0);
  return (
    <div className="ad-page">
      <div className="ad-head">
        <div><h1>Template Bank</h1><p>{types ? `${total.toLocaleString("en-IN")} templates in ${types.length} document types · ${lang}` : "Loading…"}</p></div>
        <div className="ad-head-acts"><button className="ad-btn" onClick={() => setUp(true)}><Upload size={16} /> Upload Word files / folder</button></div>
      </div>
      <div className="ad-tabs">{LANGS.map((l) => <button key={l} className={lang === l ? "on" : ""} onClick={() => setLang(l)}>{l}</button>)}</div>
      <div className="ad-search"><Search size={17} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a document type — Affidavit, Sale Deed, Bail…" /></div>
      {types === null ? <p className="ad-muted"><Loader2 size={15} className="lx-spin" /> Loading…</p> : !types.length ? (
        <div className="ad-empty"><Upload size={30} /><h3>No {lang} templates yet</h3><p>Upload Word files, or a whole folder. Each file goes to the card named in its file name.</p><button className="ad-btn" onClick={() => setUp(true)}><Upload size={16} /> Upload Word files</button></div>
      ) : (
        <div className="ad-tiles">
          {shown.map((t) => (
            <Link key={t.doc_type} href={`/admin/templates/type/${encodeURIComponent(t.doc_type)}?lang=${lang}`} className="ad-tile">
              <span className="ic word"><FileStack size={19} /></span>
              <b>{t.doc_type}</b>
              <span>{t.n} file{t.n === 1 ? "" : "s"}{t.law_area ? ` · ${t.law_area}` : ""}</span>
              <ArrowUpRight size={15} className="go" />
            </Link>
          ))}
        </div>
      )}
      {up && (
        <div className="dm-modal-back" onClick={() => setUp(false)} role="presentation">
          <div className="dm-modal xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <header><h3><Upload size={17} /> Upload Word templates</h3><button className="lx-btn ghost sm" onClick={() => setUp(false)}><X size={14} /></button></header>
            <div className="dm-import"><TemplateWordUpload embedded initialLanguage={lang} onUploaded={load} /></div>
          </div>
        </div>
      )}
    </div>
  );
}
