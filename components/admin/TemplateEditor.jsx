"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useEditor, EditorContent } from "@tiptap/react";
import {
  ArrowLeft, Save, Loader2, Undo2, Redo2, Bold, Italic, Underline as UIcon, Heading1, Heading2, List, ListOrdered,
  AlignLeft, AlignCenter, AlignRight, AlignJustify, Table as TableIcon, FileDown, History, Check, Strikethrough, Eraser,
} from "lucide-react";
import { buildExtensions, jsonToText } from "@/components/draft/editor/extensions";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { useCurrentUser } from "@/components/auth/AuthProvider";

const esc = (s) => String(s || "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
const uid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

function Btn({ on, title, onClick, children }) {
  return <button type="button" className={`te-btn${on ? " on" : ""}`} title={title} onMouseDown={(e) => e.preventDefault()} onClick={onClick}>{children}</button>;
}

// Edit one Template Bank Word file in the browser and save it as a new version (who, what, when).
export default function TemplateEditor({ id }) {
  const me = useCurrentUser();
  const [t, setT] = useState(null);
  const [name, setName] = useState("");
  const [versions, setVersions] = useState([]);
  const [state, setState] = useState("loading");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [dirty, setDirty] = useState(false);

  const editor = useEditor({
    extensions: buildExtensions({ live: false, author: me?.name }),
    content: "<p></p>",
    immediatelyRender: false,
    onUpdate: () => setDirty(true),
    editorProps: { attributes: { class: "te-doc", spellcheck: "true" } },
  });

  const loadVersions = useCallback(() => fetch(`/api/admin/templates/${encodeURIComponent(id)}`).then((r) => r.json()).then((j) => setVersions(j.data || [])).catch(() => {}), [id]);

  useEffect(() => {
    if (!editor) return;
    (async () => {
      try {
        const r = await fetch(`/api/template-bank/${encodeURIComponent(id)}`);
        const j = await r.json();
        if (!r.ok) throw new Error(j?.error?.message || "Template not found.");
        const tt = j.data;
        setT(tt); setName(tt.name);
        let loaded = false;
        if (tt.fileUrl) {
          try {
            const blob = await (await fetch(tt.fileUrl)).blob();
            const { docxToContent } = await import("@/components/draft/editor/docxImport");
            const { contentJson } = await docxToContent(new File([blob], "t.docx"));
            editor.commands.setContent(contentJson); loaded = true;
          } catch { loaded = false; }
        }
        if (!loaded) editor.commands.setContent(tt.clauses.map((c) => (/title|heading/i.test(c.type || "") ? `<h2>${esc(c.text)}</h2>` : String(c.text || "").split(/\n+/).map((x) => `<p>${esc(x)}</p>`).join(""))).join("") || "<p></p>");
        setDirty(false); setState("ready");
      } catch (e) { setErr(e.message); setState("error"); }
    })();
    loadVersions();
  }, [editor, id, loadVersions]);

  async function save() {
    if (!editor) return;
    setState("saving"); setErr("");
    try {
      const contentJson = editor.getJSON();
      const { exportDraftAsDocx } = await import("@/components/draft/editor/wordExport");
      const blob = await exportDraftAsDocx({ title: name, layout: {}, design: {}, headerHtml: "", footerHtml: "" }, { contentJson }, { author: me?.name, returnBlob: true });
      const filePath = `template-bank/uploads/${uid()}.docx`;
      const up = await createSupabaseBrowserClient().storage.from("legal-drafts").upload(filePath, blob, { contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
      if (up.error) throw new Error(up.error.message);
      const paragraphs = (contentJson.content || []).map((n) => jsonToText(n).trim()).filter(Boolean);
      const r = await fetch(`/api/admin/templates/${encodeURIComponent(id)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ filePath, paragraphs, name }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error?.message || "Save failed.");
      setMsg(`Saved as version ${j.data.version} — ${j.data.summary}`); setTimeout(() => setMsg(""), 5000);
      setDirty(false); setState("ready"); loadVersions();
    } catch (e) { setErr(e.message); setState("ready"); }
  }

  const e = editor;
  return (
    <div className="ad-page te">
      <Link href={t ? `/admin/templates/type/${encodeURIComponent(t.docType)}?lang=${t.language || "English"}` : "/admin/templates"} className="ad-back"><ArrowLeft size={14} /> {t?.docType || "Template Bank"}</Link>
      <div className="ad-head">
        <div style={{ flex: 1, minWidth: 0 }}>
          <input className="te-title" value={name} onChange={(x) => { setName(x.target.value); setDirty(true); }} aria-label="Template name" />
          <p className="ad-mono">{id} · {t?.language} · {t?.review_status}</p>
        </div>
        <div className="ad-head-acts">
          {msg && <span className="ad-ok"><Check size={14} /> {msg}</span>}
          {dirty && <span className="ad-muted">Unsaved changes</span>}
          {t?.fileUrl && <a className="ad-btn ghost" href={t.fileUrl}><FileDown size={15} /> Word file</a>}
          <button className="ad-btn" onClick={save} disabled={state !== "ready" || !e}>{state === "saving" ? <Loader2 size={15} className="lx-spin" /> : <Save size={15} />} Save</button>
        </div>
      </div>
      {err && <div className="ad-alert">{err}</div>}
      <div className="te-wrap">
        <div className="te-main">
          {e && (
            <div className="te-bar">
              <Btn title="Undo" onClick={() => e.chain().focus().undo().run()}><Undo2 size={15} /></Btn>
              <Btn title="Redo" onClick={() => e.chain().focus().redo().run()}><Redo2 size={15} /></Btn>
              <span className="te-sep" />
              <select className="te-sel" onChange={(x) => { const v = x.target.value; if (v) e.chain().focus().setFontFamily(v).run(); x.target.value = ""; }} defaultValue="">
                <option value="">Font</option>{["Times New Roman", "Arial", "Calibri", "Georgia", "Nirmala UI", "Mangal"].map((f) => <option key={f}>{f}</option>)}
              </select>
              <select className="te-sel" onChange={(x) => { const v = x.target.value; if (v) e.chain().focus().setFontSize(v).run(); x.target.value = ""; }} defaultValue="">
                <option value="">Size</option>{["10pt", "11pt", "12pt", "13pt", "14pt", "16pt", "18pt"].map((f) => <option key={f}>{f}</option>)}
              </select>
              <Btn title="Bold" on={e.isActive("bold")} onClick={() => e.chain().focus().toggleBold().run()}><Bold size={15} /></Btn>
              <Btn title="Italic" on={e.isActive("italic")} onClick={() => e.chain().focus().toggleItalic().run()}><Italic size={15} /></Btn>
              <Btn title="Underline" on={e.isActive("underline")} onClick={() => e.chain().focus().toggleUnderline().run()}><UIcon size={15} /></Btn>
              <Btn title="Strikethrough" on={e.isActive("strike")} onClick={() => e.chain().focus().toggleStrike().run()}><Strikethrough size={15} /></Btn>
              <Btn title="Clear formatting" onClick={() => e.chain().focus().unsetAllMarks().run()}><Eraser size={15} /></Btn>
              <span className="te-sep" />
              <Btn title="Heading" on={e.isActive("heading", { level: 1 })} onClick={() => e.chain().focus().toggleHeading({ level: 1 }).run()}><Heading1 size={15} /></Btn>
              <Btn title="Sub-heading" on={e.isActive("heading", { level: 2 })} onClick={() => e.chain().focus().toggleHeading({ level: 2 }).run()}><Heading2 size={15} /></Btn>
              <Btn title="Bullets" on={e.isActive("bulletList")} onClick={() => e.chain().focus().toggleBulletList().run()}><List size={15} /></Btn>
              <Btn title="Numbering" on={e.isActive("orderedList")} onClick={() => e.chain().focus().toggleOrderedList().run()}><ListOrdered size={15} /></Btn>
              <span className="te-sep" />
              <Btn title="Align left" on={e.isActive({ textAlign: "left" })} onClick={() => e.chain().focus().setTextAlign("left").run()}><AlignLeft size={15} /></Btn>
              <Btn title="Centre" on={e.isActive({ textAlign: "center" })} onClick={() => e.chain().focus().setTextAlign("center").run()}><AlignCenter size={15} /></Btn>
              <Btn title="Align right" on={e.isActive({ textAlign: "right" })} onClick={() => e.chain().focus().setTextAlign("right").run()}><AlignRight size={15} /></Btn>
              <Btn title="Justify" on={e.isActive({ textAlign: "justify" })} onClick={() => e.chain().focus().setTextAlign("justify").run()}><AlignJustify size={15} /></Btn>
              <span className="te-sep" />
              <Btn title="Insert table" onClick={() => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: false }).run()}><TableIcon size={15} /></Btn>
            </div>
          )}
          <div className="te-page">
            {state === "loading" && <p className="ad-muted"><Loader2 size={15} className="lx-spin" /> Opening the Word file…</p>}
            <EditorContent editor={editor} />
          </div>
        </div>
        <aside className="te-hist">
          <h3><History size={15} /> Edit history</h3>
          {!versions.length && <p className="ad-muted">Not edited yet. Each save is kept here with who edited it, when, and what changed.</p>}
          {versions.map((v) => (
            <div key={v.id} className="te-ver">
              <div className="te-ver-top"><b>Version {v.version}</b>{v.url && <a href={v.url} title="Download this version"><FileDown size={13} /></a>}</div>
              <div className="te-ver-who">{v.edited_by_name || "—"} · {new Date(v.created_at).toLocaleString("en-IN")}</div>
              <div className="te-ver-sum">{v.summary}</div>
              {(v.changes?.examples || []).slice(0, 3).map((x, i) => (
                <div key={i} className="te-ver-ex">{x.before && <del>{x.before}</del>}<ins>{x.after}</ins></div>
              ))}
            </div>
          ))}
        </aside>
      </div>
    </div>
  );
}
