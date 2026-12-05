"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ListChecks, FileType2, Puzzle, FolderKanban } from "lucide-react";
import DraftingEngine from "./DraftingEngine";
import ClausePanel from "./ClausePanel";
import DraftEditorWorkspace from "@/components/draft/DraftEditorWorkspace";
import { useDrafts } from "@/components/draft/DraftsContext";
import { useCases } from "@/components/cases/CasesContext";
import { useLegalDrafts } from "@/components/legal-drafts/LegalDraftsContext";
import { getCategoryBySlug, categoryName, subTypeName } from "@/data/legalDrafts";

const esc = (s) => String(s || "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

// One drafting workspace: Guided mode (the clause-choice engines) and Word mode (the full
// Word-style editor with ribbon, track changes, comments, export) plus the Clause Bank panel.
// Templates from the Template Bank open here in Word mode.
export default function DraftingStudio({ startId }) {
  const sp = useSearchParams();
  const router = useRouter();
  const { drafts, loading, addDraft, setActiveDraftId, activeDraftId, updateDraftMeta } = useDrafts();
  const { cases } = useCases();
  const { categories } = useLegalDrafts();
  const [mode, setMode] = useState(sp.get("mode") === "word" ? "word" : "guided");
  const [panel, setPanel] = useState(true);
  const [notice, setNotice] = useState("");
  const [clauseMap, setClauseMap] = useState(() => new Map());
  const [lang, setLang] = useState(sp.get("language") || "english");
  const handled = useRef("");
  const caseNo = sp.get("case") || null;

  function switchMode(m) {
    setMode(m);
    const u = new URLSearchParams(sp.toString());
    u.set("mode", m);
    ["template", "ld", "sub", "draft"].forEach((k) => u.delete(k));
    router.replace(`/drafting?${u}`, { scroll: false });
  }

  // Open whatever the URL asks for (template from the Template Bank, a legal-draft format, an existing draft).
  useEffect(() => {
    const key = sp.toString();
    if (handled.current === key || loading) return;
    const template = sp.get("template");
    const draft = sp.get("draft");
    const ld = sp.get("ld");
    if (!template && !draft && !ld) { handled.current = key; return; }
    if (ld && !categories.length) return; // wait for Template Bank formats to load
    handled.current = key;
    setMode("word");
    (async () => {
      try {
        if (draft) { setActiveDraftId(draft); return; }
        if (template) {
          setNotice("Opening template…");
          const r = await fetch(`/api/template-bank/${encodeURIComponent(template)}`);
          const j = await r.json();
          if (!r.ok) throw new Error(j?.error?.message || "Template not found.");
          const t = j.data;
          const map = new Map();
          const blocks = t.clauses.map((c) => {
            map.set(String(c.text || "").trim(), c.clause_id);
            const isTitle = /title|heading/i.test(c.type || "");
            return { html: isTitle ? `<h2>${esc(c.text)}</h2>` : String(c.text || "").split(/\n+/).map((x) => `<p>${esc(x)}</p>`).join("") };
          });
          setClauseMap(map);
          setLang(String(t.language || "English").toLowerCase());
          let contentJson = null;
          if (t.fileUrl) {
            // Uploaded as a Word file: open the original so its formatting is kept.
            try {
              const blob = await (await fetch(t.fileUrl)).blob();
              const { docxToContent } = await import("@/components/draft/editor/docxImport");
              contentJson = (await docxToContent(new File([blob], `${t.name}.docx`))).contentJson;
            } catch { contentJson = null; }
          }
          addDraft({ title: t.name, type: t.docType, linkedCaseNo: caseNo, ...(contentJson ? { contentJson } : { blocks: blocks.length ? blocks : [{ html: "<p></p>" }] }), description: `From Template Bank ${t.template_id}` });
          setNotice(`Opened “${t.name}” from the Template Bank. Put the cursor in any paragraph to see alternative clauses.`);
          return;
        }
        if (ld) {
          const cat = getCategoryBySlug(categories, ld);
          if (!cat) throw new Error("That format is no longer in the Template Bank.");
          const subId = sp.get("sub");
          const sub = subId ? (cat.subTypes || []).find((x) => x.id === subId) : null;
          const url = sub ? sub.downloadUrl : cat.downloadUrl;
          const title = sub ? subTypeName(sub, lang) : categoryName(cat, lang);
          if (!url) throw new Error("This format has no file attached yet.");
          setNotice("Opening format…");
          const res = await fetch(url);
          const blob = await res.blob();
          const isDocx = /officedocument\.wordprocessingml|application\/octet-stream|application\/zip/.test(blob.type) || /\.docx(\?|$)/i.test(url);
          if (!isDocx) throw new Error("This format is a PDF, which cannot be edited. Download it from the Template Bank instead.");
          const { docxToContent } = await import("@/components/draft/editor/docxImport");
          const { contentJson } = await docxToContent(new File([blob], `${title}.docx`));
          addDraft({ title, type: "Draft", linkedCaseNo: caseNo, contentJson, description: "From Template Bank format" });
          setNotice(`Opened “${title}” for editing.`);
        }
      } catch (e) {
        setNotice(e.message || "Could not open that document.");
      }
    })();
  }, [sp, loading, categories, addDraft, setActiveDraftId, caseNo, lang]);

  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  function openInWord({ text, title }) {
    const blocks = String(text || "").split(/\n{2,}/).filter((x) => x.trim()).map((para) => ({ html: `<p>${para.split("\n").map(esc).join("<br>")}</p>` }));
    addDraft({ title, type: "Draft", linkedCaseNo: caseNo, blocks: blocks.length ? blocks : [{ html: "<p></p>" }], description: "From Drafting Engine (guided)" });
    setClauseMap(new Map());
    setMode("word");
    setNotice(`“${title}” is open in the Word editor. Every paragraph can be edited or swapped with a Clause Bank alternative.`);
  }

  const modeSwitch = (
    <div className="ds-switch" role="tablist" aria-label="Drafting mode">
      <button role="tab" aria-selected={mode === "guided"} className={mode === "guided" ? "on" : ""} onClick={() => switchMode("guided")}><ListChecks size={14} /> Guided</button>
      <button role="tab" aria-selected={mode === "word"} className={mode === "word" ? "on" : ""} onClick={() => switchMode("word")}><FileType2 size={14} /> Word editor</button>
    </div>
  );

  const matterPicker = (draft) => (
    <label className="ds-matter" title="Link this draft to a matter">
      <FolderKanban size={14} />
      <select value={draft.linkedCaseNo || ""} onChange={(e) => updateDraftMeta(draft.id, { linkedCaseNo: e.target.value || null })}>
        <option value="">No matter</option>
        {cases.map((c) => <option key={c.no} value={c.no}>{c.parties} · {c.number || c.no}</option>)}
      </select>
    </label>
  );

  const activeId = useMemo(() => (drafts.find((d) => d.id === activeDraftId) || drafts[0])?.id, [drafts, activeDraftId]);

  return (
    <div className="ds-root">
      {notice && <div className="ds-notice" role="status">{notice}</div>}
      <DraftingEngine startId={startId} hidden={mode !== "guided"} onOpenInWord={openInWord} modeSwitch={modeSwitch} />
      {mode === "word" && (
        <div className="ds-word">
          <div className="ds-wordbar">
            {modeSwitch}
            <span className="ds-wordbar-hint">Full Word tools — fonts, styles, tables, track changes, comments, page setup, Word / PDF export.</span>
            <button className={`lx-btn sm ${panel ? "" : "ghost"}`} onClick={() => setPanel(!panel)}><Puzzle size={14} /> Clause Bank</button>
          </div>
          <div className={`ds-word-body${panel ? " with-panel" : ""}`}>
            <div className="ds-editor">
              <DraftEditorWorkspace titlebarExtra={matterPicker} />
            </div>
            {panel && activeId && <ClausePanel key={activeId} draftId={activeId} clauseMap={clauseMap} defaultLang={lang} onClose={() => setPanel(false)} />}
          </div>
        </div>
      )}
    </div>
  );
}
