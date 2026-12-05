"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Stethoscope, Loader2, CheckCircle2, AlertTriangle, XCircle, ArrowRight, Sparkles, Printer } from "lucide-react";
import { listRecords } from "@/lib/matterRecords.client";

const ICON = { ok: CheckCircle2, warning: AlertTriangle, missing: XCircle };

export default function CaseHealthCheck({ caseNo, runToken }) {
  const [rep, setRep] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    listRecords(caseNo, "health_check").then((rows) => rows[0] && setRep(rows[0].data)).catch(() => {});
  }, [caseNo]);

  async function run() {
    setBusy(true); setErr("");
    try {
      const r = await fetch(`/api/matters/${encodeURIComponent(caseNo)}/health`, { method: "POST" });
      const j = await r.json();
      if (!r.ok) throw new Error(j?.error?.message || "Health check failed.");
      setRep(j.data);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  useEffect(() => { if (runToken) run(); }, [runToken]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = rep ? [...new Set(rep.checks.map((c) => c.group))] : [];
  return (
    <div className="hc">
      <div className="hc-head">
        <div><h3><Stethoscope size={18} /> Case health check</h3><p className="lx-muted">Reads the interview, documents, drafts, notices, fees, hearings and tasks of this matter, runs Case Intelligence, and flags what is missing.</p></div>
        <div style={{ display: "flex", gap: 8 }}>
          {rep && <button className="lx-btn ghost sm" onClick={() => window.print()}><Printer size={14} /> Print</button>}
          <button className="lx-btn" onClick={run} disabled={busy}>{busy ? <><Loader2 size={15} className="lx-spin" /> Checking…</> : <><Stethoscope size={15} /> {rep ? "Run again" : "Run health check"}</>}</button>
        </div>
      </div>
      {err && <div className="lx-note">{err}</div>}
      {!rep && !busy && <div className="hc-empty">Save the client interview, then run the health check.</div>}
      {rep && (
        <>
          <div className="hc-score">
            <div className="hc-ring" style={{ "--p": rep.score }}><b>{rep.score}%</b><span>healthy</span></div>
            <div className="hc-counts">
              <span className="ok"><CheckCircle2 size={14} /> {rep.counts.ok} in place</span>
              <span className="warning"><AlertTriangle size={14} /> {rep.counts.warning} to watch</span>
              <span className="missing"><XCircle size={14} /> {rep.counts.missing} missing</span>
              <span className="lx-muted" style={{ fontSize: 12 }}>Checked {new Date(rep.generatedAt).toLocaleString("en-IN")} · {rep.type}{rep.side ? ` · client is ${rep.side}` : ""}</span>
            </div>
          </div>

          <div className="hc-cols">
            <div>
              {groups.map((g) => (
                <section key={g} className="hc-group">
                  <h4>{g}</h4>
                  {rep.checks.filter((c) => c.group === g).map((c, i) => {
                    const I = ICON[c.status] || AlertTriangle;
                    return (
                      <div key={i} className={`hc-item ${c.status}`}>
                        <I size={16} />
                        <div><b>{c.label}</b><p>{c.detail}</p></div>
                        {c.action && c.status !== "ok" && <Link className="lx-btn ghost sm" href={c.action.href}>{c.action.label}</Link>}
                      </div>
                    );
                  })}
                </section>
              ))}
            </div>
            <div>
              <section className="hc-group hc-next">
                <h4>Next steps — what to draft and send</h4>
                {rep.steps.map((s, i) => <Link key={i} className="hc-step" href={s.href}><span>{i + 1}</span>{s.label}<ArrowRight size={14} /></Link>)}
              </section>
              {rep.intel?.matches?.length > 0 && (
                <section className="hc-group">
                  <h4>Law that applies (Case Intelligence)</h4>
                  {rep.intel.governing_law && <p className="hc-small">{rep.intel.governing_law.text}</p>}
                  {rep.intel.matches.map((m) => (
                    <div key={m.id} className="hc-law">
                      <b>{m.name}</b>
                      <div className="hc-small">{m.provisions.map((p) => `${p.act} s.${p.section}`).join(", ")} · ingredients shown {m.covered}/{m.total}
                        {m.provisions[0]?.cognizable ? ` · ${m.provisions[0].cognizable}, ${m.provisions[0].bailable}, ${m.provisions[0].triable_by}` : ""}</div>
                      {m.provisions[0]?.section_id && <Link className="hc-link" href={`/library/sections/${encodeURIComponent(m.provisions[0].section_id)}`}>Read the section →</Link>}
                    </div>
                  ))}
                  <Link className="lx-btn ghost sm" href={`/intelligence?case=${encodeURIComponent(caseNo)}`} style={{ marginTop: 8 }}>Full intelligence report</Link>
                </section>
              )}
              {rep.ai && (
                <section className="hc-group hc-ai">
                  <h4><Sparkles size={14} /> Strategy</h4>
                  {rep.ai.summary && <p>{rep.ai.summary}</p>}
                  {[["strategy", "Strategy"], ["next_documents", "Documents to draft"], ["notices", "Notices"], ["risks", "Risks"], ["questions", "Ask the client"]].map(([k, l]) => (rep.ai[k] || []).length > 0 && (
                    <div key={k}><div className="hc-sub">{l}</div><ul>{rep.ai[k].map((x, i) => <li key={i}>{x}</li>)}</ul></div>
                  ))}
                  <p className="hc-small">AI-assisted — verify every provision before relying on it.</p>
                </section>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
