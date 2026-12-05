"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PenLine, ListChecks, Puzzle, FolderKanban, RefreshCw, AlertTriangle, ChevronDown, ChevronUp, Loader2, FilePlus2 } from "lucide-react";
import { initEngine } from "./engineCore";
import ClausePanel from "./ClausePanel";
import DraftEditorWorkspace from "@/components/draft/DraftEditorWorkspace";
import { useDrafts } from "@/components/draft/DraftsContext";
import { useCases } from "@/components/cases/CasesContext";
import { useLegalDrafts } from "@/components/legal-drafts/LegalDraftsContext";
import { getCategoryBySlug, categoryName, subTypeName } from "@/data/legalDrafts";

const esc = (s) => String(s || "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
const BLANK = "__blank";
const KEY = (id) => `lexifyi-studio-draft-${id}`;
const nm = (o) => (o && typeof o === "object" ? o.en || Object.values(o)[0] : o) || "";

// The engine's live preview (#deed) → clean HTML for the Word editor (blanks highlighted, notes dropped).
function deedToHtml(deed) {
  const root = deed.cloneNode(true);
  root.querySelectorAll(".note, .pend").forEach((n) => n.remove());
  root.querySelectorAll(".blank").forEach((n) => { const m = document.createElement("mark"); m.textContent = n.textContent; n.replaceWith(m); });
  root.querySelectorAll(".sig").forEach((n) => { const frag = document.createElement("div"); n.querySelectorAll(":scope > div").forEach((d) => { const p = document.createElement("p"); p.innerHTML = `______________________<br>${d.innerHTML}`; frag.appendChild(p); }); n.replaceWith(...frag.childNodes); });
  root.querySelectorAll(".tbl").forEach((n) => { const p = document.createElement("p"); p.innerHTML = n.innerHTML; n.replaceWith(p); });
  root.querySelectorAll("h4").forEach((n) => { const h = document.createElement("h3"); h.innerHTML = n.innerHTML; n.replaceWith(h); });
  root.querySelectorAll("div.title, div.center, div.parties, div.sign, div.affidavit").forEach((n) => {
    const center = n.classList.contains("title") || n.classList.contains("center");
    n.querySelectorAll("p").forEach((p) => { if (center) p.setAttribute("style", "text-align: center"); if (n.classList.contains("title")) p.innerHTML = `<strong>${p.innerHTML}</strong>`; });
    n.replaceWith(...n.childNodes);
  });
  root.querySelectorAll("div.cl").forEach((n) => n.replaceWith(...n.childNodes));
  root.querySelectorAll("[data-slot], [id], [class]").forEach((n) => { n.removeAttribute("data-slot"); n.removeAttribute("id"); n.removeAttribute("class"); });
  return root.innerHTML;
}

export default function DraftingStudio({ startId }) {
  const sp = useSearchParams();
  const { drafts, loading, addDraft, setActiveDraftId, activeDraftId, updateDraftMeta, getLiveEditor } = useDrafts();
  const { cases } = useCases();
  const { categories } = useLegalDrafts();
  const api = useRef(null);
  const [engines, setEngines] = useState(null);
  const [docId, setDocId] = useState(null);
  const [showForm, setShowForm] = useState(true);
  const [showClauses, setShowClauses] = useState(true);
  const [showChecks, setShowChecks] = useState(false);
  const [sync, setSync] = useState(true);
  const [checks, setChecks] = useState([]);
  const [notice, setNotice] = useState("");
  const [clauseMap, setClauseMap] = useState(() => new Map());
  const [lang, setLang] = useState(sp.get("language") || "english");
  const applying = useRef(false);
  const syncRef = useRef(true);
  syncRef.current = sync;
  const handled = useRef("");
  const caseNo = sp.get("case") || null;
  const liveRef = useRef(getLiveEditor);
  liveRef.current = getLiveEditor;

  // Load engines (shipped + admin edits) and start the guided engine.
  useEffect(() => {
    let live = true;
    if (api.current) return undefined;
    Promise.all([
      fetch("/engines/engines.json").then((r) => r.json()),
      fetch("/api/engines").then((r) => r.json()).then((j) => j.data || []).catch(() => []),
    ]).then(([base, edits]) => {
      if (!live || api.current) return;
      const byId = new Map(edits.map((x) => [x.id, x]));
      const list = base.filter((e) => !byId.get(e.id)?.deleted).map((e) => byId.get(e.id)?.data || e);
      edits.forEach((x) => { if (x.data && !x.deleted && !base.some((e) => e.id === x.id)) list.push(x.data); });
      setEngines(list);
      api.current = initEngine(list, startId);
      const opening = sp.get("template") || sp.get("draft") || sp.get("ld");
      // With no engine asked for, open a blank document the advocate can draft in straight away.
      setDocId(opening || !startId ? BLANK : api.current.engineId());
    }).catch(() => live && setEngines([]));
    return () => { live = false; document.body.classList.remove("hidenotes"); };
  }, [startId]); // eslint-disable-line react-hooks/exhaustive-deps

  // One working draft per engine (and one for "blank"), remembered on this device.
  const ensureDraft = useCallback((id, title) => {
    let saved = null;
    try { saved = localStorage.getItem(KEY(id)); } catch { /* ignore */ }
    if (saved && drafts.some((d) => d.id === saved)) { setActiveDraftId(saved); return saved; }
    const d = addDraft({ title, type: id === BLANK ? "Draft" : "Drafting Engine", linkedCaseNo: caseNo, blocks: [{ html: "<p></p>" }], description: id === BLANK ? "Drafted by hand" : `Drafting Engine ${id}` });
    try { localStorage.setItem(KEY(id), d.id); } catch { /* ignore */ }
    return d.id;
  }, [drafts, addDraft, setActiveDraftId, caseNo]);

  // Push the engine's draft into the Word editor (until the advocate edits the text by hand).
  const tries = useRef(0);
  const pushToEditor = useCallback(() => {
    if (!syncRef.current || !api.current || docId === BLANK || !activeDraftId) return;
    const ed = liveRef.current(activeDraftId);
    const deed = document.getElementById("deed");
    if (!deed) return;
    if (!ed) { if (tries.current++ < 15) setTimeout(pushToEditor, 400); return; }
    tries.current = 0;
    applying.current = true;
    ed.commands.setContent(deedToHtml(deed), { emitUpdate: false });
    applying.current = false;
    const el = document.getElementById("checks");
    if (el) setChecks([...el.children].map((c) => ({ level: c.className, text: c.textContent })));
  }, [docId, activeDraftId]);

  // Watch the engine preview; debounce updates into the editor.
  useEffect(() => {
    const deed = document.getElementById("deed");
    if (!deed) return undefined;
    let t = null;
    const obs = new MutationObserver(() => { clearTimeout(t); t = setTimeout(pushToEditor, 250); });
    obs.observe(deed, { childList: true, subtree: true, characterData: true });
    const first = setTimeout(pushToEditor, 600);
    return () => { obs.disconnect(); clearTimeout(t); clearTimeout(first); };
  }, [pushToEditor, engines]);

  // Typing in the Word editor stops automatic updates from the choices.
  useEffect(() => {
    if (!activeDraftId) return undefined;
    let ed = null; let timer = null;
    const onUpd = ({ transaction }) => { if (!applying.current && transaction?.docChanged && transaction.getMeta("addToHistory") !== false) setSync(false); };
    const attach = () => { ed = liveRef.current(activeDraftId); if (!ed) { timer = setTimeout(attach, 400); return; } ed.on("update", onUpd); };
    attach();
    return () => { clearTimeout(timer); if (ed) ed.off("update", onUpd); };
  }, [activeDraftId]);

  // Switching document.
  useEffect(() => {
    if (!docId || loading || !engines) return;
    if (docId === BLANK) { if (!(sp.get("template") || sp.get("draft") || sp.get("ld"))) ensureDraft(BLANK, "Untitled draft"); return; }
    const sel = document.getElementById("selDoc");
    if (sel && sel.value !== docId) { sel.value = docId; sel.dispatchEvent(new Event("change", { bubbles: true })); }
    ensureDraft(docId, nm(engines.find((e) => e.id === docId)?.document?.name) || docId);
    setSync(true);
  }, [docId, loading, engines]); // eslint-disable-line react-hooks/exhaustive-deps

  // Open a template / format / existing draft from the URL (Template Bank → Edit template).
  useEffect(() => {
    const key = sp.toString();
    if (handled.current === `open:${key}` || loading || !engines) return;
    const template = sp.get("template"), draft = sp.get("draft"), ld = sp.get("ld");
    if (!template && !draft && !ld) return;
    if (ld && !categories.length) return;
    handled.current = `open:${key}`;
    setDocId(BLANK); setSync(false); setShowForm(false);
    (async () => {
      try {
        if (draft) { setActiveDraftId(draft); return; }
        let title, contentJson = null, blocks = null;
        if (template) {
          setNotice("Opening template…");
          const r = await fetch(`/api/template-bank/${encodeURIComponent(template)}`);
          const j = await r.json();
          if (!r.ok) throw new Error(j?.error?.message || "Template not found.");
          const t = j.data; title = t.name;
          const map = new Map(); t.clauses.forEach((c) => map.set(String(c.text || "").trim(), c.clause_id)); setClauseMap(map);
          setLang(String(t.language || "English").toLowerCase());
          if (t.fileUrl) {
            try { const { docxToContent } = await import("@/components/draft/editor/docxImport"); contentJson = (await docxToContent(new File([await (await fetch(t.fileUrl)).blob()], "t.docx"))).contentJson; } catch { contentJson = null; }
          }
          if (!contentJson) blocks = t.clauses.map((c) => ({ html: /title|heading/i.test(c.type || "") ? `<h2>${esc(c.text)}</h2>` : String(c.text || "").split(/\n+/).map((x) => `<p>${esc(x)}</p>`).join("") }));
        } else {
          const cat = getCategoryBySlug(categories, ld);
          if (!cat) throw new Error("That format is no longer in the Template Bank.");
          const sub = sp.get("sub") ? (cat.subTypes || []).find((x) => x.id === sp.get("sub")) : null;
          const url = sub ? sub.downloadUrl : cat.downloadUrl;
          title = sub ? subTypeName(sub, lang) : categoryName(cat, lang);
          if (!url) throw new Error("This format has no file attached yet.");
          const blob = await (await fetch(url)).blob();
          if (!/officedocument\.wordprocessingml|octet-stream|zip/.test(blob.type) && !/\.docx(\?|$)/i.test(url)) throw new Error("This format is a PDF, which cannot be edited. Download it from the Template Bank instead.");
          const { docxToContent } = await import("@/components/draft/editor/docxImport");
          contentJson = (await docxToContent(new File([blob], `${title}.docx`))).contentJson;
        }
        addDraft({ title, type: "Draft", linkedCaseNo: caseNo, ...(contentJson ? { contentJson } : { blocks: blocks?.length ? blocks : [{ html: "<p></p>" }] }), description: "From Template Bank" });
        setNotice(`Opened “${title}”. Edit it here; put the cursor in a paragraph to see alternative clauses.`);
      } catch (e) { setNotice(e.message || "Could not open that document."); }
    })();
  }, [sp, loading, engines, categories]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (!notice) return undefined; const t = setTimeout(() => setNotice(""), 6000); return () => clearTimeout(t); }, [notice]);

  const curated = engines?.find((e) => e.id === docId)?.kind === "curated";
  const errs = checks.filter((c) => /error/.test(c.level)).length;
  const warns = checks.filter((c) => /warning/.test(c.level)).length;
  const matterPicker = (draft) => (
    <label className="ds-matter" title="Link this draft to a matter">
      <FolderKanban size={14} />
      <select value={draft.linkedCaseNo || ""} onChange={(e) => updateDraftMeta(draft.id, { linkedCaseNo: e.target.value || null })}>
        <option value="">No matter</option>
        {cases.map((c) => <option key={c.no} value={c.no}>{c.parties} · {c.number || c.no}</option>)}
      </select>
    </label>
  );

  return (
    <div className="ds2">
      {notice && <div className="ds-notice" role="status">{notice}</div>}
      <div className="ds2-bar">
        <span className="ds2-brand"><PenLine size={15} /> Drafting Engine</span>
        <select className="ds2-doc" value={docId || ""} onChange={(e) => { setDocId(e.target.value); if (e.target.value !== BLANK) setShowForm(true); }} disabled={!engines}>
          <option value={BLANK}>✎ Blank document — draft it yourself</option>
          {(engines || []).map((e) => <option key={e.id} value={e.id}>{e.kind === "curated" ? "★ " : ""}{nm(e.document?.name)}</option>)}
        </select>
        {docId && docId !== BLANK && <span className={`ds2-kind${curated ? "" : " auto"}`} title={curated ? "Legally checked" : "Each option is an existing clause, not yet vetted — fill the blanks and check every clause before use."}>{curated ? "Curated" : "Auto-draft · verify"}</span>}
        <span className="ds2-sp" />
        {docId !== BLANK && checks.length > 0 && (
          <button className={`ds2-chip${errs ? " err" : warns ? " warn" : ""}`} onClick={() => setShowChecks(!showChecks)}><AlertTriangle size={13} /> {errs ? `${errs} to fix` : warns ? `${warns} to check` : `${checks.length} notes`} {showChecks ? <ChevronUp size={13} /> : <ChevronDown size={13} />}</button>
        )}
        {docId !== BLANK && !sync && <button className="ds2-chip" onClick={() => { setSync(true); setTimeout(pushToEditor, 50); }} title="Replace the text with the draft built from the current choices"><RefreshCw size={13} /> Re-apply choices</button>}
        {docId !== BLANK && <button className={`ds2-tog${showForm ? " on" : ""}`} onClick={() => setShowForm(!showForm)}><ListChecks size={14} /> Choices</button>}
        <button className={`ds2-tog${showClauses ? " on" : ""}`} onClick={() => setShowClauses(!showClauses)}><Puzzle size={14} /> Clause Bank</button>
        <button className="ds2-tog" onClick={() => { try { localStorage.removeItem(KEY(docId || BLANK)); } catch { /* ignore */ } const d = addDraft({ title: docId === BLANK ? "Untitled draft" : nm(engines?.find((e) => e.id === docId)?.document?.name), type: "Draft", linkedCaseNo: caseNo, blocks: [{ html: "<p></p>" }] }); try { localStorage.setItem(KEY(docId || BLANK), d.id); } catch { /* ignore */ } setSync(docId !== BLANK); setTimeout(pushToEditor, 400); }} title="Start a fresh copy"><FilePlus2 size={14} /> New</button>
      </div>
      {showChecks && docId !== BLANK && (
        <div className="ds2-checks">{checks.map((c, i) => <div key={i} className={c.level}>{c.text}</div>)}</div>
      )}

      {/* The engine's own controls; kept in the page because the engine drives them by id. */}
      <div className="ds2-hidden" aria-hidden="true">
        <h1 id="hTitle" /><select id="selDoc" /><span id="kindTag" /><select id="selLang" defaultValue="en"><option value="en">en</option><option value="hi">hi</option><option value="mr">mr</option><option value="gu">gu</option></select>
        <span id="sampleNote" /><button id="bClear" /><button id="bReset" /><div id="jump" />
        <div id="tools"><button id="bCopy" /><button id="bPrint" /><button id="bExport" /><button id="bImport" /><input type="checkbox" id="tNotes" defaultChecked /><span id="lNotes" /></div>
        <div id="checks" /><div id="scroll"><article id="deed" /></div><div id="toast" />
      </div>

      <div className={`ds2-body${showForm && docId !== BLANK ? " f" : ""}${showClauses ? " c" : ""}`}>
        <aside className="ds2-form de-root" style={{ display: showForm && docId !== BLANK ? undefined : "none" }}>
          <div className="ds2-form-tools">
            <select aria-label="Language" defaultValue="en" onChange={(e) => { const s = document.getElementById("selLang"); s.value = e.target.value; s.dispatchEvent(new Event("change", { bubbles: true })); }}>
              <option value="en">English</option><option value="hi">हिन्दी</option><option value="mr">मराठी</option><option value="gu">ગુજરાતી</option>
            </select>
            <button className="btn" onClick={() => document.getElementById("bReset")?.click()}>Sample</button>
            <button className="btn" onClick={() => document.getElementById("bClear")?.click()}>Clear</button>
            <button className="btn" onClick={() => document.getElementById("bExport")?.click()}>Save choices</button>
            <button className="btn" onClick={() => document.getElementById("bImport")?.click()}>Load choices</button>
          </div>
          <div id="form" />
          <dialog id="dlg">
            <h3 id="dTitle" style={{ margin: "0 0 8px" }} />
            <p id="dHelp" style={{ margin: "0 0 10px", color: "#64748b", fontSize: 14 }} />
            <textarea id="dText" spellCheck={false} />
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 10, flexWrap: "wrap" }}>
              <input type="file" id="dFile" accept=".json,application/json" style={{ flex: 1, minWidth: 180 }} />
              <button className="btn" id="dDownload" hidden>Download .json</button>
              <button className="btn" id="dCopy">Copy</button><button className="btn pri" id="dOk">Load</button><button className="btn" id="dClose">Close</button>
            </div>
          </dialog>
        </aside>
        <div className="ds-editor">
          {!engines ? <div className="ds2-loading"><Loader2 size={18} className="lx-spin" /> Loading the drafting engines…</div> : <DraftEditorWorkspace titlebarExtra={matterPicker} />}
        </div>
        {showClauses && activeDraftId && <ClausePanel key={activeDraftId} draftId={activeDraftId} clauseMap={clauseMap} defaultLang={lang} onClose={() => setShowClauses(false)} />}
      </div>
    </div>
  );
}
