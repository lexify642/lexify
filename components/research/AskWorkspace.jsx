"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { FileText } from "lucide-react";
import CopyButton from "@/components/library/CopyButton";
import SaveToMatter from "./SaveToMatter";
import { useSavedRecord } from "./useSavedRecord";

const EXAMPLES = [
  "Can a court extend the 3 months and 30 days for challenging an arbitral award under section 34?",
  "When can anticipatory bail be refused in an economic offence?",
  "Is an unregistered agreement to sell admissible as evidence in a suit for specific performance?",
];

function Cited({ text }) {
  return text.split(/(\[\d+\])/).map((p, i) => {
    const m = p.match(/^\[(\d+)\]$/);
    return m ? <a key={i} className="rs-cite" href={`#source-${m[1]}`} aria-label={`Source ${m[1]}`}>{m[1]}</a> : <span key={i}>{p}</span>;
  });
}

export default function AskWorkspace() {
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const top = useRef(null);

  const { caseNo, record } = useSavedRecord("ask", (d) => { setResult(d.result); setQuestion(d.result?.question || ""); });

  async function run(q) {
    const text = (q ?? question).trim();
    if (text.length < 12) { setError("Please write the question in a full sentence."); return; }
    setQuestion(text); setBusy(true); setError(""); setResult(null);
    try {
      const r = await fetch("/api/research/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: text }) });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j?.data) throw new Error(j?.error?.message || "The search did not finish. Please try again.");
      setResult(j.data);
      top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="rs-body">
      <form onSubmit={(e) => { e.preventDefault(); run(); }}>
        <textarea className="rs-area" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={3000} placeholder="Ask a question of Indian law" aria-label="Your question" />
        <div className="rs-bar"><button className="lx-btn" disabled={busy}>{busy ? "Reading the sources…" : "Ask"}</button><span className="lx-muted" style={{ fontSize: 13 }}>Leave out client names.</span></div>
      </form>
      {error && <div className="lx-note rs-err" role="alert">{error}</div>}
      {!result && !busy && (
        <ul className="lx-list" style={{ marginTop: 26 }}>
          {EXAMPLES.map((q) => <li key={q}><button type="button" className="lx-row" style={{ background: "none", border: 0, textAlign: "left", cursor: "pointer", width: "100%" }} onClick={() => run(q)}>{q}</button></li>)}
        </ul>
      )}
      <div ref={top} aria-live="polite">{result && <Result r={result} caseNo={caseNo} saved={Boolean(record && record.data.result === result)} />}</div>
    </div>
  );
}

function Result({ r, caseNo, saved }) {
  const text = r.mode === "answer" ? [r.question, "", ...r.paragraphs.map((p) => p.text), "", "Sources", ...r.sources.map((s) => `[${s.n}] ${s.title}${s.cite ? `, ${s.cite}` : ""}`)].join("\n") : "";
  return (
    <>
      {r.mode === "answer" && (
        <section className="rs-answer">
          <h2>Answer</h2>
          {r.paragraphs.map((p, i) => <p key={i} className={p.weak ? "weak" : undefined}><Cited text={p.text} />{p.weak && <small>{p.weak}</small>}</p>)}
          {r.open && <p className="lx-muted" style={{ fontSize: 14 }}>Still open: {r.open}</p>}
          <CopyButton text={text} label="Copy answer" />
        </section>
      )}
      {r.mode === "sources" && <div className="lx-note info rs-err">These are the closest judgments and sections. Written answers start once an AI key is added to the website settings.</div>}
      {r.mode === "failed" && <div className="lx-note rs-err">The written answer did not finish, but these are the sources it would have used.</div>}
      {r.mode === "none" && <div className="lx-note rs-err">Nothing in the database matches. Try naming the Act, the section or the legal issue.</div>}
      {r.limited && r.sources.length > 0 && <p className="lx-muted" style={{ fontSize: 13, marginTop: 12 }}>Only case names were searched, because the database update 0014 has not been run yet.</p>}
      {r.sources.length > 0 && (
        <section className="rs-sec">
          <h2>Sources</h2>
          <p>Read each one before you rely on it. Judgments are quoted from their headnotes.</p>
          <ul className="lx-list cl-list">
            {r.sources.map((s) => (
              <li key={s.n} id={`source-${s.n}`} className="rs-src">
                <span className="rs-cite" style={{ height: 18 }}>{s.n}</span>
                <div>
                  <Link className="cl-title" href={s.href}>{s.title}</Link>
                  <div className="lx-row-sub">{[s.cite, s.note].filter(Boolean).join(" · ")}</div>
                  {r.quotes?.[s.n]?.length ? r.quotes[s.n].map((q, i) => <blockquote key={i} className="rs-quote">“{q}”</blockquote>) : <p className="cl-snip">{s.preview}{s.preview.length >= 420 && "…"}</p>}
                  {s.pdf && <div className="cl-meta"><a href={s.pdf} target="_blank" rel="noopener noreferrer"><FileText size={13} /> Official PDF</a></div>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!saved && r.sources.length > 0 && <SaveToMatter key={r.question} title={r.question} data={{ type: "ask", result: r }} caseNo={caseNo} />}
    </>
  );
}
