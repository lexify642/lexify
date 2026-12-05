"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FileUp, Upload, Loader2, Check, X, Trash2, Eye, PenLine, ArrowLeft, ChevronDown, ChevronUp, FileText } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

const LANGS = ["English", "Hindi", "Marathi", "Gujarati"];
const uid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

// Word → ordered blocks (headings, paragraphs, list items, table rows). The original file is kept too,
// so "Edit template" opens it with its Word formatting.
async function readDocx(file) {
  const mammoth = await import("mammoth");
  const { value: html } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const blocks = [];
  const walk = (el) => {
    for (const n of el.children) {
      const tag = n.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) blocks.push({ kind: "heading", text: n.textContent });
      else if (tag === "p") blocks.push({ kind: "para", text: n.textContent });
      else if (tag === "ul" || tag === "ol") n.querySelectorAll(":scope > li").forEach((li, i) => blocks.push({ kind: "list", text: (tag === "ol" ? `${i + 1}. ` : "• ") + li.textContent }));
      else if (tag === "table") n.querySelectorAll("tr").forEach((tr) => blocks.push({ kind: "table", text: [...tr.children].map((td) => td.textContent.trim()).join("\t") }));
      else walk(n);
    }
  };
  walk(doc.body);
  return blocks.map((b) => ({ ...b, text: b.text.replace(/\s+\n/g, "\n").replace(/[  ]+/g, " ").trim() })).filter((b) => b.text);
}

// Which Template Bank card a file belongs to: a known document type named in the file name or folder,
// else the folder name, else the first words of the file name ("Affidavit for name change.docx" → Affidavit).
export function guessType(file, types, fallback) {
  const path = (file.webkitRelativePath || file.name).toLowerCase();
  const name = file.name.toLowerCase().replace(/\.docx$/, "");
  let best = null;
  for (const t of types) {
    const words = t.split("/")[0].toLowerCase().replace(/\(.*?\)/g, "").split(/[^a-z\u0900-\u0aff]+/).filter((w) => w.length > 3 && !["deed", "agreement", "general", "application"].includes(w));
    const main = t.split("/")[0].trim().toLowerCase();
    const hit = name.includes(main) ? 3 : words.length && words.every((w) => path.includes(w)) ? 2 : 0;
    if (hit && (!best || hit > best.hit || (hit === best.hit && t.length > best.t.length))) best = { t, hit };
  }
  if (best) return best.t;
  const parts = (file.webkitRelativePath || "").split("/");
  if (parts.length > 2) return parts[parts.length - 2].replace(/[_-]+/g, " ").trim();
  if (fallback) return fallback;
  const w = file.name.replace(/\.docx$/i, "").replace(/[_-]+/g, " ").split(/\s+/).filter(Boolean);
  return w.slice(0, w[0] && w[0].length < 4 ? 2 : 1).join(" ").replace(/^./, (c) => c.toUpperCase()) || "Other";
}

function guessName(file, blocks) {
  const h = blocks.find((b) => b.kind === "heading" && b.text.length < 120) || (blocks[0] && blocks[0].text.length < 120 ? blocks[0] : null);
  return h ? h.text.replace(/\s+/g, " ") : file.name.replace(/\.docx$/i, "").replace(/[_-]+/g, " ");
}

export default function TemplateWordUpload({ embedded, initialLanguage, onUploaded }) {
  const [defaults, setDefaults] = useState({ language: initialLanguage || "English", docType: "", lawArea: "", category: "" });
  const [types, setTypes] = useState([]);
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState([]);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    fetch(`/api/template-bank?lang=${defaults.language.toLowerCase()}`).then((r) => r.json()).then((j) => setTypes((j.data || []).map((t) => t.doc_type))).catch(() => {});
  }, [defaults.language]);
  const loadRecent = () => fetch("/api/admin/db/lx_templates?col=source&op=ilike&val=Word%20upload&sort=template_id&dir=desc&per=25").then((r) => r.json()).then((j) => setRecent(j.data?.rows || [])).catch(() => {});
  useEffect(() => { loadRecent(); }, []);

  async function addFiles(list) {
    const files = [...list].filter((f) => /\.docx$/i.test(f.name));
    const skipped = [...list].length - files.length;
    for (const file of files) {
      const id = uid();
      setItems((x) => [...x, { id, file, status: "reading", blocks: [], name: file.name, ...defaults, docType: guessType(file, types, defaults.docType) }]);
      try {
        const blocks = await readDocx(file);
        setItems((x) => x.map((it) => (it.id === id ? { ...it, blocks, name: guessName(file, blocks), status: blocks.length ? "ready" : "error", error: blocks.length ? "" : "No text found in this file." } : it)));
      } catch (e) {
        setItems((x) => x.map((it) => (it.id === id ? { ...it, status: "error", error: `Could not read: ${e.message}` } : it)));
      }
    }
    if (skipped) alert(`${skipped} file(s) skipped — only .docx Word files can be uploaded. Save .doc files as .docx in Word first.`);
  }

  const patch = (id, p) => setItems((x) => x.map((it) => (it.id === id ? { ...it, ...p } : it)));
  const editBlock = (id, i, text) => setItems((x) => x.map((it) => (it.id === id ? { ...it, blocks: it.blocks.map((b, j) => (j === i ? { ...b, text } : b)) } : it)));
  const dropBlock = (id, i) => setItems((x) => x.map((it) => (it.id === id ? { ...it, blocks: it.blocks.filter((_, j) => j !== i) } : it)));

  async function uploadAll() {
    setBusy(true);
    const sb = createSupabaseBrowserClient();
    for (const it of items) {
      if (it.status !== "ready") continue;
      patch(it.id, { status: "uploading", error: "" });
      try {
        if (!it.docType.trim()) throw new Error("Choose a document type.");
        const filePath = `template-bank/uploads/${uid()}.docx`;
        const up = await sb.storage.from("legal-drafts").upload(filePath, it.file, { contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
        if (up.error) throw new Error(up.error.message);
        const r = await fetch("/api/admin/template-upload", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filePath, fileName: it.file.name, meta: { name: it.name, language: it.language, docType: it.docType, lawArea: it.lawArea, category: it.category }, blocks: it.blocks }),
        });
        const j = await r.json();
        if (!r.ok) throw new Error(j?.error?.message || "Upload failed.");
        patch(it.id, { status: "done", result: j.data });
      } catch (e) { patch(it.id, { status: "ready", error: e.message }); }
    }
    setBusy(false);
    loadRecent();
    onUploaded?.();
  }

  const ready = items.filter((i) => i.status === "ready").length;

  return (
    <div className={embedded ? "tw" : "page tw"}>
      {!embedded && <div className="heading-row">
        <div>
          <p className="eyebrow"><Link href="/admin" className="dm-back"><ArrowLeft size={13} /> Admin Panel</Link></p>
          <h1 className="page-title">Upload templates in Word</h1>
          <p className="page-subtitle">Drop .docx files. Each one becomes a Template Bank template (status “Under Review”), its paragraphs go into the Clause Bank, and the original Word file is kept so “Edit template” opens it with its formatting.</p>
        </div>
      </div>}

      <section className="card tw-defaults">
        <div className="tw-lab">Apply to new files</div>
        <label><span>Language</span><select className="lx-select" value={defaults.language} onChange={(e) => setDefaults({ ...defaults, language: e.target.value })}>{LANGS.map((l) => <option key={l}>{l}</option>)}</select></label>
        <label><span>Document type</span><input className="lx-input" list="tw-types" value={defaults.docType} onChange={(e) => setDefaults({ ...defaults, docType: e.target.value })} placeholder="e.g. Sale Deed / Conveyance" /></label>
        <label><span>Area of law</span><input className="lx-input" value={defaults.lawArea} onChange={(e) => setDefaults({ ...defaults, lawArea: e.target.value })} placeholder="e.g. Property" /></label>
        <label><span>Category</span><input className="lx-input" value={defaults.category} onChange={(e) => setDefaults({ ...defaults, category: e.target.value })} placeholder="optional" /></label>
        <datalist id="tw-types">{types.map((t) => <option key={t} value={t} />)}</datalist>
      </section>

      <label className="dm-drop tw-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}>
        <input type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        <FileUp size={26} />
        <b>Drop Word files here or click to choose files</b>
        <span>.docx only · many files at once · each file goes to the card named in its file name (e.g. “Affidavit for …” → Affidavit)</span>
      </label>
      <label className="ad-btn ghost" style={{ alignSelf: "flex-start", cursor: "pointer" }}>
        <input type="file" hidden webkitdirectory="" directory="" multiple onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        <FileUp size={15} /> Upload a whole folder of Word files
      </label>

      {items.length > 0 && (
        <>
          <div className="tw-bar">
            <span><b>{items.length}</b> file(s) · {ready} ready · {items.filter((i) => i.status === "done").length} uploaded</span>
            <span style={{ flex: 1 }} />
            <button className="lx-btn ghost sm" onClick={() => setItems((x) => x.filter((i) => i.status !== "done"))}>Clear uploaded</button>
            <button className="lx-btn" disabled={busy || !ready} onClick={uploadAll}>{busy ? <Loader2 size={14} className="lx-spin" /> : <Upload size={14} />} Upload {ready} to Template Bank</button>
          </div>
          <div className="tw-list">
            {items.map((it) => (
              <article key={it.id} className={`tw-item ${it.status}`}>
                <div className="tw-row">
                  <span className="tw-ic"><FileText size={18} /></span>
                  <div className="tw-fields">
                    <input className="lx-input tw-name" value={it.name} onChange={(e) => patch(it.id, { name: e.target.value })} disabled={it.status === "done"} aria-label="Template name" />
                    <div className="tw-meta">
                      <select className="lx-select" value={it.language} onChange={(e) => patch(it.id, { language: e.target.value })} disabled={it.status === "done"}>{LANGS.map((l) => <option key={l}>{l}</option>)}</select>
                      <input className="lx-input" list="tw-types" value={it.docType} onChange={(e) => patch(it.id, { docType: e.target.value })} placeholder="Document type *" disabled={it.status === "done"} />
                      <input className="lx-input" value={it.lawArea} onChange={(e) => patch(it.id, { lawArea: e.target.value })} placeholder="Area of law" disabled={it.status === "done"} />
                      <span className="lx-muted tw-fn">{it.file.name} · {it.blocks.length} paragraphs</span>
                    </div>
                    {it.error && <div className="lx-badge red" style={{ marginTop: 6 }}>{it.error}</div>}
                  </div>
                  <div className="tw-acts">
                    {it.status === "reading" && <span className="lx-muted"><Loader2 size={14} className="lx-spin" /> Reading…</span>}
                    {it.status === "uploading" && <span className="lx-muted"><Loader2 size={14} className="lx-spin" /> Uploading…</span>}
                    {it.status === "done" ? (
                      <>
                        <span className="lx-badge green"><Check size={12} /> {it.result.template_id}</span>
                        <Link className="lx-btn ghost sm" href={`/legal-drafts/template/${encodeURIComponent(it.result.template_id)}`}><Eye size={13} /> View</Link>
                        <Link className="lx-btn sm" href={`/admin/templates/${encodeURIComponent(it.result.template_id)}`}><PenLine size={13} /> Edit</Link>
                      </>
                    ) : (
                      <>
                        {it.blocks.length > 0 && <button className="lx-btn ghost sm" onClick={() => setOpen(open === it.id ? null : it.id)}>{open === it.id ? <ChevronUp size={13} /> : <ChevronDown size={13} />} Paragraphs</button>}
                        <button className="lx-btn ghost sm" aria-label="Remove" onClick={() => setItems((x) => x.filter((y) => y.id !== it.id))}><X size={13} /></button>
                      </>
                    )}
                  </div>
                </div>
                {open === it.id && it.status !== "done" && (
                  <ol className="tw-paras">
                    {it.blocks.map((b, i) => (
                      <li key={i} className={b.kind}>
                        <textarea value={b.text} rows={Math.min(6, Math.max(1, Math.ceil(b.text.length / 110)))} onChange={(e) => editBlock(it.id, i, e.target.value)} />
                        <button aria-label="Delete paragraph" onClick={() => dropBlock(it.id, i)}><Trash2 size={13} /></button>
                      </li>
                    ))}
                  </ol>
                )}
              </article>
            ))}
          </div>
        </>
      )}

      {!embedded && <section className="card" style={{ marginTop: 22 }}>
        <div className="tw-lab" style={{ marginBottom: 10 }}>Recently uploaded Word templates</div>
        {!recent.length ? <p className="lx-muted">None yet.</p> : (
          <div className="tb-list">
            {recent.map((r) => (
              <div key={r.template_id} className="tb-row">
                <div className="tb-row-main"><b>{r.name}</b><span>{[r.language, r.builder_document || r.document_type, `${r.clause_count} paragraphs`, r.review_status].filter(Boolean).join(" · ")}</span></div>
                <span className="lx-mono tb-id">{r.template_id}</span>
                <Link className="lx-btn ghost sm" href={`/legal-drafts/template/${encodeURIComponent(r.template_id)}`}><Eye size={13} /> View</Link>
                <Link className="lx-btn ghost sm" href={`/admin/data/lx_templates?q=${encodeURIComponent(r.template_id)}`}>Edit data</Link>
              </div>
            ))}
          </div>
        )}
      </section>}
    </div>
  );
}
