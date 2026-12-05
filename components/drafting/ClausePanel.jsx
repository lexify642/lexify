"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Puzzle, Search, Replace, ListPlus, Loader2, X, ExternalLink } from "lucide-react";
import { useDrafts } from "@/components/draft/DraftsContext";

const LANGS = [["english", "English"], ["hindi", "Hindi"], ["marathi", "Marathi"], ["gujarati", "Gujarati"]];

// The paragraph (text block) the cursor is in.
function currentBlock(editor) {
  if (!editor) return null;
  const { $from } = editor.state.selection;
  let depth = $from.depth;
  while (depth > 0 && !$from.node(depth).isTextblock) depth--;
  if (depth === 0) return null;
  const node = $from.node(depth);
  return { from: $from.before(depth), to: $from.after(depth), text: node.textContent || "", type: node.type.name, attrs: node.attrs };
}

// Clause Bank side panel for the Word editor: for the paragraph under the cursor it lists alternative
// versions from the Clause Bank (same clause type when the paragraph came from a template, otherwise
// a full-text match), and lets the advocate replace the paragraph, insert below, or just edit it.
export default function ClausePanel({ draftId, clauseMap, defaultLang = "english", onClose }) {
  const { getLiveEditor: getLive } = useDrafts();
  const liveRef = useRef(getLive);
  liveRef.current = getLive;
  const getLiveEditor = useCallback((id) => liveRef.current(id), []);
  const [block, setBlock] = useState(null);
  const [lang, setLang] = useState(defaultLang);
  const [type, setType] = useState("");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null);
  const lastText = useRef("");

  // Follow the cursor.
  useEffect(() => {
    let editor = null;
    let timer = null;
    const update = () => {
      const b = currentBlock(editor);
      if (b && b.text !== lastText.current) { lastText.current = b.text; setBlock(b); }
      else if (b) setBlock((old) => (old && old.from === b.from ? old : b));
    };
    const attach = () => {
      editor = getLiveEditor(draftId);
      if (!editor) { timer = setTimeout(attach, 400); return; }
      editor.on("selectionUpdate", update);
      editor.on("update", update);
      update();
    };
    attach();
    return () => { clearTimeout(timer); if (editor) { editor.off("selectionUpdate", update); editor.off("update", update); } };
  }, [draftId, getLiveEditor]);

  const search = useCallback(async (text, opts = {}) => {
    setBusy(true);
    try {
      const u = new URLSearchParams({ lang });
      const cid = opts.clauseId;
      if (cid) u.set("clause", cid);
      else { if (text) u.set("q", text.slice(0, 300)); if (opts.type) u.set("type", opts.type); }
      const r = await fetch(`/api/clause-alternates?${u}`);
      const j = await r.json();
      setRows(j.data || []);
    } catch { setRows([]); }
    setBusy(false);
  }, [lang]);

  // Auto-suggest for the current paragraph (debounced).
  useEffect(() => {
    if (!block || block.text.trim().length < 25) return undefined;
    const t = setTimeout(() => {
      const cid = clauseMap?.get(block.text.trim());
      search(block.text, { clauseId: cid, type });
    }, 600);
    return () => clearTimeout(t);
  }, [block, clauseMap, type, search]);

  function apply(text, mode) {
    const editor = getLiveEditor(draftId);
    const b = currentBlock(editor);
    if (!editor || !b) return;
    const paras = String(text).split(/\n{2,}|\n/).filter((x) => x.trim()).map((x) => ({ type: "paragraph", content: [{ type: "text", text: x }] }));
    if (!paras.length) return;
    if (mode === "replace") editor.chain().focus().insertContentAt({ from: b.from, to: b.to }, paras).run();
    else editor.chain().focus().insertContentAt(b.to, paras).run();
  }

  return (
    <aside className="cp-panel" aria-label="Clause Bank">
      <header className="cp-head">
        <span className="cp-title"><Puzzle size={16} /> Clause Bank</span>
        <Link href="/library/clauses" target="_blank" className="cp-ext" title="Open Clause Bank"><ExternalLink size={14} /></Link>
        {onClose && <button className="cp-x" onClick={onClose} aria-label="Hide clause panel"><X size={15} /></button>}
      </header>
      <div className="cp-cur">
        <div className="cp-lab">Paragraph at the cursor</div>
        <p>{block?.text ? (block.text.length > 220 ? block.text.slice(0, 220) + "…" : block.text) : "Click inside any paragraph of the draft."}</p>
        <div className="cp-hint">Edit the paragraph directly in the page, or pick an alternative below.</div>
      </div>
      <div className="cp-filters">
        <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Clause language">{LANGS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <input value={type} onChange={(e) => setType(e.target.value)} placeholder="Clause type (e.g. Indemnity)" />
      </div>
      <form className="cp-search" onSubmit={(e) => { e.preventDefault(); search(q, { type }); }}>
        <Search size={14} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the Clause Bank…" />
        <button className="lx-btn sm" type="submit">Find</button>
      </form>
      <div className="cp-list">
        {busy ? <p className="cp-empty"><Loader2 size={14} className="lx-spin" /> Searching…</p> : !rows.length ? (
          <p className="cp-empty">No alternatives yet. Put the cursor in a longer paragraph, or search above.</p>
        ) : rows.map((c) => (
          <div key={c.clause_id} className={`cp-item${open === c.clause_id ? " on" : ""}`}>
            <button type="button" className="cp-item-head" onClick={() => setOpen(open === c.clause_id ? null : c.clause_id)}>
              <b>{c.name || c.type}</b>
              <span>{[c.type, c.risk_level].filter(Boolean).join(" · ")}</span>
            </button>
            <p className="cp-text">{open === c.clause_id ? c.text : (c.text || "").slice(0, 180) + ((c.text || "").length > 180 ? "…" : "")}</p>
            {c.statutory_basis && open === c.clause_id && <div className="cp-basis">Basis: {c.statutory_basis}</div>}
            <div className="cp-acts">
              <button type="button" className="lx-btn sm" onClick={() => apply(c.text, "replace")} disabled={!block}><Replace size={13} /> Replace paragraph</button>
              <button type="button" className="lx-btn ghost sm" onClick={() => apply(c.text, "insert")} disabled={!block}><ListPlus size={13} /> Insert below</button>
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}
