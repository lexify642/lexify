"use client";
import { useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { TYPES } from "@/lib/draftCheck/rules";
import { checkDraft, detectType, isMostlyEnglish, timeline } from "@/lib/draftCheck/check";
import { fmtDate } from "@/lib/library/links";
import CopyButton from "@/components/library/CopyButton";
import PointList from "@/components/research/PointList";
import SaveToMatter from "@/components/research/SaveToMatter";
import { useSavedRecord } from "@/components/research/useSavedRecord";

async function readAny(file, onStatus) {
  if (/\.docx$/i.test(file.name)) {
    const m = await import("mammoth");
    return (await (m.default || m).extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
  }
  if (/\.txt$/i.test(file.name)) return file.text();
  if (!/\.(pdf|png|jpe?g|webp)$/i.test(file.name)) throw new Error("Please choose a Word (.docx), PDF, image or text file.");
  const { readFile } = await import("@/lib/titleSearch/ocr.client");
  const r = await readFile(file, { onStatus });
  return { text: r.text, note: r.pages > 15 ? `Only the first 15 of ${r.pages} pages were read.` : r.method === "ocr" ? "This was a scan, so some words may be misread." : "" };
}

export default function DocumentReview() {
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [tab, setTab] = useState("check");
  const input = useRef(null);

  const { caseNo } = useSavedRecord("document-review", (d) => { setResult(d.result); setName(d.name || ""); });

  async function open(file) {
    if (!file) return;
    setError(""); setNote(""); setResult(null); setStatus("Reading the file…");
    try {
      const r = await readAny(file, setStatus);
      const t = typeof r === "string" ? r : r.text;
      if (!t.trim()) throw new Error("No text could be read from this file.");
      setText(t); setName(file.name); setNote(r.note || ""); setType(detectType(t));
    } catch (e) { setError(e.message || "The file could not be read."); } finally { setStatus(""); }
  }

  function run() {
    setError("");
    if (text.trim().length < 200) { setError("Please add the full document. This is too short to review."); return; }
    const kind = type || detectType(text);
    const events = timeline(text);
    const check = kind && isMostlyEnglish(text) ? checkDraft(text, kind) : null;
    setType(kind);
    setResult({ check, events, reason: !isMostlyEnglish(text) ? "The clause check reads English documents only. The timeline still works." : !kind ? "Choose the type of document above to check its clauses." : "" });
    setTab(check ? "check" : "timeline");
  }

  return (
    <div className="rs-body">
      <textarea className="rs-area tall rs-noprint" value={text} onChange={(e) => { setText(e.target.value); setResult(null); }} placeholder="Paste the document, or upload a file" aria-label="Document text" />
      <div className="rs-bar rs-noprint">
        <button type="button" className="lx-btn" onClick={run} disabled={Boolean(status)}>Review</button>
        <button type="button" className="lx-btn ghost" onClick={() => input.current?.click()} disabled={Boolean(status)}><Upload size={15} /> Upload</button>
        <input ref={input} type="file" hidden accept=".docx,.pdf,.txt,.png,.jpg,.jpeg,.webp" onChange={(e) => { open(e.target.files?.[0]); e.target.value = ""; }} />
        <select className="lx-select" value={type} onChange={(e) => { setType(e.target.value); setResult(null); }} aria-label="Type of document"><option value="">Detect the type</option>{TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
        <span className="lx-muted" style={{ fontSize: 13 }} role="status">{status || [name, note].filter(Boolean).join(". ") || "Files are read on this computer and are not uploaded."}</span>
      </div>
      {error && <div className="lx-note rs-err" role="alert">{error}</div>}
      {result && (
        <section className="rs-sec">
          <div className="rs-subtabs" role="tablist">
            {[["check", "Clause check"], ["timeline", `Timeline (${result.events.length})`], ["ai", "Clause suggestions"]].map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}
          </div>
          {tab === "check" && (result.check ? <Check c={result.check} /> : <div className="lx-note info">{result.reason}</div>)}
          {tab === "timeline" && <Timeline events={result.events} />}
          {tab === "ai" && <Suggestions text={text} />}
          <SaveToMatter key={`${name}${type}`} title={`Review: ${name || result.check?.typeLabel || "document"}`} data={{ type: "document-review", name, result }} caseNo={caseNo} />
        </section>
      )}
    </div>
  );
}

function Check({ c }) {
  const issues = [...c.risks, ...c.missing.map((m) => ({ ...m, label: `Not found: ${m.label}` }))].sort((a, b) => (a.level === "miss" ? 0 : 1) - (b.level === "miss" ? 0 : 1));
  return (
    <>
      <p className="lx-muted" style={{ marginTop: 0 }}>Checked as: {c.typeLabel}. {c.found.length} expected clauses found, {c.missing.length} not found.</p>
      {issues.length ? <PointList items={issues} /> : <p>Every expected clause was found.</p>}
      <div className="rs-sec"><h2>Stamp and registration</h2><p style={{ color: "var(--body-text)" }}>{c.stamp} {c.registration}</p></div>
      <details className="rs-sec"><summary style={{ cursor: "pointer", fontWeight: 600 }}>Clauses found ({c.found.length})</summary><PointList items={c.found.map((f) => ({ level: "ok", ...f }))} /></details>
      <p className="cl-source">This looks for wording. It does not judge whether a clause is good for your client.</p>
    </>
  );
}

function Timeline({ events }) {
  if (!events.length) return <p className="lx-muted">No complete dates were found.</p>;
  return (
    <>
      <ul className="lx-list">{events.map((e, i) => <li key={i} className="rs-time"><span className="d">{fmtDate(e.date)}</span><span>{e.event}</span></li>)}</ul>
      <div className="rs-bar"><CopyButton text={events.map((e) => `${fmtDate(e.date)}\t${e.event}`).join("\n")} label="Copy timeline" /></div>
      <p className="cl-source">Number dates are read as day/month/year.</p>
    </>
  );
}

function Suggestions({ text }) {
  const [side, setSide] = useState("");
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState(null);
  const [error, setError] = useState("");
  const [available, setAvailable] = useState(null);
  useEffect(() => { fetch("/api/research/review").then((x) => x.json()).then((j) => setAvailable(Boolean(j?.data?.available))).catch(() => setAvailable(false)); }, []);
  async function go() {
    setBusy(true); setError("");
    try {
      const x = await fetch("/api/research/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, side }) });
      const j = await x.json().catch(() => null);
      if (!x.ok || !j?.data) throw new Error(j?.error?.message || "The review did not finish. Please try again.");
      setR(j.data);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  if (available === false) return <div className="lx-note info">Clause suggestions start once an AI key is added to the website settings.</div>;
  if (!text.trim()) return <p className="lx-muted">Add the document again to get suggestions. Saved reviews do not keep its full text.</p>;
  return (
    <>
      <p className="lx-muted" style={{ marginTop: 0 }}>This sends the document to your AI provider. Remove names first if it is confidential.</p>
      <div className="rs-bar" style={{ marginTop: 0 }}>
        <input className="lx-input" value={side} onChange={(e) => setSide(e.target.value)} placeholder="Who do you act for?" aria-label="Who you act for" />
        <button type="button" className="lx-btn ghost" onClick={go} disabled={busy || available === null}>{busy ? "Reviewing…" : "Suggest changes"}</button>
      </div>
      {error && <div className="lx-note rs-err" role="alert">{error}</div>}
      {r?.cut && <p className="lx-muted">Only the first part of this long document was reviewed.</p>}
      {r && (r.points.length ? r.points.map((p, i) => (
        <div key={i} className="rs-sec">
          <h2>{p.title}</h2>
          <blockquote className="rs-quote">{p.quote}</blockquote>
          <p style={{ marginTop: 10 }}>{p.why}</p>
          {p.rewrite && <><div className="rs-clause">{p.rewrite}</div><div className="rs-bar"><CopyButton text={p.rewrite} label="Copy wording" /></div></>}
        </div>
      )) : <p className="lx-muted">No point could be tied to exact wording in the document.</p>)}
    </>
  );
}
