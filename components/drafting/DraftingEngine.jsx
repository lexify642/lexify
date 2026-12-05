"use client";

import { useEffect, useRef, useState } from "react";
import { FileDown, Loader2, PenLine, FileType2 } from "lucide-react";
import { initEngine } from "./engineCore";

// Premium shell around the Lexifyi Drafting Engine. The engine itself (fields, choices,
// live draft, checks, 4 languages, export/import of parameters) runs exactly as in the
// standalone engine; this component only provides the page skeleton and loads the data.
export default function DraftingEngine({ startId, hidden, onOpenInWord, modeSwitch }) {
  const ref = useRef(null);
  const api = useRef(null);
  const [state, setState] = useState("loading");
  const [count, setCount] = useState(0);

  useEffect(() => {
    let live = true;
    if (api.current) return;
    fetch("/engines/engines.json")
      .then((r) => r.json())
      .then((engines) => {
        if (!live || api.current) return;
        setCount(engines.length);
        api.current = initEngine(engines, startId);
        setState("ready");
      })
      .catch(() => live && setState("error"));
    return () => { live = false; document.body.classList.remove("hidenotes"); };
  }, [startId]);

  async function downloadWord() {
    if (!api.current) return;
    const text = api.current.plain(); const title = api.current.title();
    const { Document, Packer, Paragraph, TextRun, AlignmentType } = await import("docx");
    const paras = text.split(/\n/).map((line) => new Paragraph({
      children: [new TextRun({ text: line, font: "Times New Roman", size: 24 })],
      spacing: { after: 120, line: 360 }, alignment: AlignmentType.JUSTIFIED,
    }));
    const doc = new Document({ sections: [{ properties: { page: { margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } }, children: paras }] });
    const blob = await Packer.toBlob(doc);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `${title}.docx`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  return (
    <div className="de-root" ref={ref} style={hidden ? { display: "none" } : undefined}>
      <header className="de-bar">
        <div className="de-brand"><span className="de-logo"><PenLine size={16} /></span><h1 id="hTitle">Drafting Engine</h1></div>
        {modeSwitch}
        <select id="selDoc" aria-label="Document" />
        <span className="kind" id="kindTag" />
        <select id="selLang" aria-label="Language" defaultValue="en">
          <option value="en">English</option><option value="hi">हिन्दी</option><option value="mr">मराठी</option><option value="gu">ગુજરાતી</option>
        </select>
        <div className="sp" />
        <span className="sample" id="sampleNote" />
        <button className="btn" id="bClear" />
        <button className="btn" id="bReset" />
      </header>
      {state !== "ready" && (
        <div className="de-loading">{state === "error" ? "The drafting engines could not be loaded. Refresh the page." : <><Loader2 size={18} className="lx-spin" /> Loading drafting engines…</>}</div>
      )}
      <main className="de-main" style={state !== "ready" ? { visibility: "hidden" } : undefined}>
        <div id="form" />
        <div id="right">
          <div id="jump" aria-label="Jump to clause" />
          <div id="tools">
            <button className="btn pri" id="bCopy" />
            {onOpenInWord && (
              <button className="btn pri" type="button" onClick={() => api.current && onOpenInWord({ text: api.current.plain(), title: api.current.title() })}>
                <FileType2 size={14} /> Open in Word editor
              </button>
            )}
            <button className="btn" type="button" onClick={downloadWord}><FileDown size={14} /> Word</button>
            <button className="btn" id="bPrint" hidden />
            <button className="btn" id="bExport" />
            <button className="btn" id="bImport" />
            <span className="sp" />
            <label className="chk" style={{ alignItems: "center" }}><input type="checkbox" id="tNotes" defaultChecked /> <span id="lNotes" /></label>
          </div>
          <div id="checks" aria-live="polite" />
          <div id="scroll"><article id="deed" /></div>
        </div>
      </main>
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
      <div id="toast" />
      {count > 0 && <div className="de-count">{count} drafting engines · 4 languages</div>}
    </div>
  );
}
