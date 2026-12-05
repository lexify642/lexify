"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Sparkles, Scale, Gavel, ShieldCheck, ShieldAlert, FileSearch, CheckCircle2, CircleDashed, BookOpenText, Printer, RotateCcw,
  ChevronRight, Landmark, Swords, ListChecks, Loader2, History, MapPin, CalendarDays, UserRound, Info,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { useSearchParams } from "next/navigation";
import { useCases } from "@/components/cases/CasesContext";
import { listRecords, saveRecord } from "@/lib/matterRecords.client";
import ConnectedTools from "@/components/cases/ConnectedTools";

const SAMPLES = [
  {
    label: "Dowry death",
    facts: "The deceased was married to my client's son three years ago. She died of burns at the matrimonial home on 14 March 2025. Her parents allege that the husband and mother-in-law kept demanding a car and cash as dowry and beat her a week before her death.",
    incidentDate: "2025-03-14", location: "Akola, Maharashtra", side: "accused",
  },
  {
    label: "Cheque bounce",
    facts: "I lent Rs. 4,00,000 to my friend in June 2025. He gave me a cheque for the amount which was dishonoured on 2 October 2025 with the remark 'funds insufficient'. I sent a legal notice on 10 October 2025 which he received but he has not paid.",
    incidentDate: "2025-10-02", location: "Pune", side: "complainant",
  },
  {
    label: "Tenant sublet",
    facts: "My tenant in Akola has sublet the shop to another person without my consent and has not paid rent for 8 months despite a notice.",
    incidentDate: "", location: "Akola", side: "complainant",
  },
];
const STORE = "lexifyi-intel-history";

function Ring({ value, total }) {
  const pct = total ? value / total : 0;
  const r = 20, c = 2 * Math.PI * r;
  return (
    <svg width="52" height="52" viewBox="0 0 52 52" aria-label={`${value} of ${total} ingredients shown`}>
      <circle cx="26" cy="26" r={r} fill="none" stroke="#e2e8f0" strokeWidth="5" />
      <circle cx="26" cy="26" r={r} fill="none" stroke={pct >= 0.75 ? "#059669" : pct >= 0.4 ? "#c9a227" : "#dc2626"} strokeWidth="5"
        strokeDasharray={`${c * pct} ${c}`} strokeLinecap="round" transform="rotate(-90 26 26)" />
      <text x="26" y="30" textAnchor="middle" fontSize="12" fontWeight="600" fill="#0f172a">{value}/{total}</text>
    </svg>
  );
}

function Pill({ tone = "", children }) { return <span className={`ci-pill ${tone}`}>{children}</span>; }

export default function IntelligenceWorkspace() {
  const [form, setForm] = useState({ facts: "", incidentDate: "", location: "", court: "", judge: "", side: "", kinds: "both" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState(null);
  const [active, setActive] = useState(0);
  const [tab, setTab] = useState("overview");
  const matchRef = useRef(null);
  const [judges, setJudges] = useState([]);
  const [history, setHistory] = useState([]);
  const sp = useSearchParams();
  const { cases } = useCases();
  const [caseNo, setCaseNo] = useState(sp.get("case") || "");
  const [savedMsg, setSavedMsg] = useState("");
  const matter = cases.find((c) => c.no === caseNo) || null;

  // Linked to a matter: start from the client interview saved in the matter's briefcase.
  useEffect(() => {
    if (!caseNo) return;
    listRecords(caseNo, "interview").then((rows) => {
      const iv = rows[0]?.data;
      if (!iv) return;
      setForm((f) => (f.facts ? f : {
        ...f,
        facts: [iv.facts, iv.opponent ? `Opposite party: ${iv.opponent}.` : "", iv.relief ? `Client wants: ${iv.relief}.` : ""].filter(Boolean).join(" "),
        incidentDate: iv.incidentDate || f.incidentDate,
        location: iv.place || f.location,
        side: iv.side || f.side,
      }));
    }).catch(() => {});
  }, [caseNo]);

  async function saveToMatter() {
    if (!matter || !report) return;
    try {
      await saveRecord(matter.no, "intelligence", `Case Intelligence — ${report.matches.slice(0, 2).map((x) => x.name).join(", ") || "no match"}`, {
        input: report.input, matches: report.matches.map((x) => ({ id: x.id, name: x.name, act: x.act, kind: x.kind, covered: x.covered, total: x.total,
          provisions: (x.provisions || []).slice(0, 4).map((pv) => ({ section_id: pv.section_id, act_section: `${pv.act} s. ${pv.section}`, title: pv.offence })),
          missing: (x.ingredients || []).filter((g) => !g.shown).map((g) => g.ingredient) })),
        governing_law: report.governing_law,
      });
      setSavedMsg("Saved to the matter"); setTimeout(() => setSavedMsg(""), 3000);
    } catch (e) { setSavedMsg(e.message); }
  }

  useEffect(() => { try { setHistory(JSON.parse(localStorage.getItem(STORE) || "[]")); } catch {} }, []);
  useEffect(() => {
    const q = form.judge.trim();
    if (q.length < 3) { setJudges([]); return; }
    const t = setTimeout(async () => {
      const { data } = await createSupabaseBrowserClient().from("lx_judges").select("judge_id,name,judgments").ilike("name", `%${q}%`).order("judgments", { ascending: false }).limit(6);
      setJudges(data || []);
    }, 200);
    return () => clearTimeout(t);
  }, [form.judge]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function run(e) {
    e?.preventDefault();
    setBusy(true); setError(""); setReport(null);
    try {
      const res = await fetch("/api/intelligence", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, kinds: form.kinds === "both" ? undefined : form.kinds }) });
      const p = await res.json().catch(() => null);
      if (!res.ok || !p?.data) throw new Error(p?.error?.message || "Analysis failed.");
      setReport(p.data); setActive(0); setTab("overview");
      const h = [{ at: new Date().toISOString(), form }, ...history.filter((x) => x.form.facts !== form.facts)].slice(0, 8);
      setHistory(h); try { localStorage.setItem(STORE, JSON.stringify(h)); } catch {}
    } catch (err) { setError(err.message); }
    setBusy(false);
  }

  const m = report?.matches?.[active];
  const offences = useMemo(() => (report?.matches || []).filter((x) => x.kind === "offence"), [report]);
  const civil = useMemo(() => (report?.matches || []).filter((x) => x.kind !== "offence"), [report]);

  return (
    <div className="ci-wrap">
      <section className="ci-intake">
        <div className="ci-intake-head">
          <div className="ci-eyebrow"><Sparkles size={13} /> Lexifyi Case Intelligence</div>
          <h1>Describe the case. Get the law, the proof and the precedent.</h1>
          <p>Lexifyi reads your facts, finds the offences or causes of action they point to, applies the law in force on the incident date, checks every ingredient, and brings out defences, presumptions, procedure and comparable Supreme Court judgments.</p>
        </div>
        <form className="ci-form" onSubmit={run}>
          <label className="ci-field">
            <span>Matter (optional — fills the facts from the client interview and lets you save the report)</span>
            <select value={caseNo} onChange={(e) => setCaseNo(e.target.value)}>
              <option value="">Not linked to a matter</option>
              {cases.map((c) => <option key={c.no} value={c.no}>{c.parties} · {c.number || c.no}</option>)}
            </select>
          </label>
          <label className="ci-field ci-facts">
            <span>Facts of the case <b>*</b></span>
            <textarea value={form.facts} onChange={set("facts")} rows={8} placeholder="Write the facts in plain language — who did what, to whom, when and where, what was demanded or taken, what documents exist. E.g. “My client’s wife died of burns at the matrimonial home… her parents allege dowry demands…”" />
            <div className="ci-samples">Try a sample: {SAMPLES.map((s) => (
              <button type="button" key={s.label} onClick={() => setForm((f) => ({ ...f, facts: s.facts, incidentDate: s.incidentDate, location: s.location, side: s.side }))}>{s.label}</button>
            ))}</div>
          </label>
          <div className="ci-row">
            <label className="ci-field"><span><CalendarDays size={13} /> Date of incident</span><input type="date" value={form.incidentDate} onChange={set("incidentDate")} /></label>
            <label className="ci-field"><span><MapPin size={13} /> Place / district</span><input value={form.location} onChange={set("location")} placeholder="e.g. Akola, Maharashtra" /></label>
          </div>
          <div className="ci-row">
            <label className="ci-field"><span><Landmark size={13} /> Court / forum (optional)</span><input value={form.court} onChange={set("court")} placeholder="e.g. Sessions Court, Akola" /></label>
            <label className="ci-field ci-judge"><span><UserRound size={13} /> Judge (optional)</span>
              <input value={form.judge} onChange={set("judge")} placeholder="Supreme Court judge, for a bench profile" autoComplete="off" />
              {judges.length > 0 && !judges.some((j) => j.name === form.judge) && (
                <div className="ci-suggest">{judges.map((j) => <button type="button" key={j.judge_id} onClick={() => setForm((f) => ({ ...f, judge: j.name }))}>{j.name} <small>{j.judgments} judgments</small></button>)}</div>
              )}
            </label>
          </div>
          <div className="ci-field">
            <span>You act for</span>
            <div className="ci-seg">
              {[["", "Neutral view"], ["complainant", "Complainant / victim / plaintiff"], ["accused", "Accused / defendant"]].map(([v, l]) => (
                <button type="button" key={v} className={form.side === v ? "on" : ""} onClick={() => setForm((f) => ({ ...f, side: v }))}>{l}</button>
              ))}
            </div>
          </div>
          <div className="ci-field">
            <span>Look for</span>
            <div className="ci-seg">
              {[["both", "Offences & civil remedies"], ["offence", "Offences only"], ["civil", "Civil remedies only"]].map(([v, l]) => (
                <button type="button" key={v} className={form.kinds === v ? "on" : ""} onClick={() => setForm((f) => ({ ...f, kinds: v }))}>{l}</button>
              ))}
            </div>
          </div>
          {error && <div className="ci-error">{error}</div>}
          <button className="ci-go" disabled={busy || form.facts.trim().length < 30}>
            {busy ? <><Loader2 size={17} className="lx-spin" /> Analysing the facts…</> : <><FileSearch size={17} /> Generate intelligence report</>}
          </button>
          {history.length > 0 && !report && (
            <div className="ci-history">
              <div className="ci-eyebrow"><History size={12} /> Recent analyses on this device</div>
              {history.map((h) => (
                <button type="button" key={h.at} onClick={() => setForm(h.form)}>{h.form.facts.slice(0, 110)}…</button>
              ))}
            </div>
          )}
        </form>
      </section>

      <section className="ci-report">
        {!report && !busy && (
          <div className="ci-empty">
            <Scale size={34} />
            <h2>Your report will appear here</h2>
            <ul>
              <li><CheckCircle2 size={15} /> Offences and civil causes of action matched to your facts</li>
              <li><CheckCircle2 size={15} /> IPC / CrPC / Evidence Act or BNS / BNSS / BSA — by the incident date</li>
              <li><CheckCircle2 size={15} /> Ingredient-by-ingredient check with the evidence you will need</li>
              <li><CheckCircle2 size={15} /> Defences, presumptions, bail, cognizance, forum and limitation</li>
              <li><CheckCircle2 size={15} /> Comparable Supreme Court judgments with a fact comparison</li>
              <li><CheckCircle2 size={15} /> Prosecution / defence playbook for the side you act for</li>
            </ul>
          </div>
        )}
        {busy && <div className="ci-empty"><Loader2 size={30} className="lx-spin" /><h2>Reading the facts against 399 offences and remedies…</h2></div>}
        {report && (
          <>
            <div className="ci-rhead">
              <div>
                <div className="ci-eyebrow">Case Intelligence Report · {new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</div>
                <h2>{report.matches.length ? `${report.matches.length} provisions apply to these facts` : "No provision matched strongly"}</h2>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                {savedMsg && <span className="lx-badge green">{savedMsg}</span>}
                {matter && <button className="lx-btn sm" onClick={saveToMatter}>Save to matter</button>}
                <button className="lx-btn ghost sm" onClick={() => setReport(null)}><RotateCcw size={14} /> New</button>
                <button className="lx-btn sm" onClick={() => window.print()}><Printer size={14} /> Print / PDF</button>
              </div>
            </div>
            <div className="ci-facts-box"><b>Facts:</b> {report.input.facts}</div>
            <ConnectedTools caseNo={caseNo} report={report} />
            <div className="ci-strip">
              {report.governing_law && (
                <div className={`ci-law ${report.governing_law.old ? "old" : ""}`}>
                  <Landmark size={16} />
                  <div><b>Governing law.</b> {report.governing_law.text}<div className="ci-cite">{report.governing_law.cite}</div></div>
                </div>
              )}
              {!report.governing_law && <div className="ci-law"><Info size={16} /><div>Add the <b>date of incident</b> to decide whether the IPC/CrPC/Evidence Act or the BNS/BNSS/BSA applies.</div></div>}
              <div className="ci-understood">
                <span>Understood as:</span>
                {report.understood.lay_terms.slice(0, 12).map((t) => <Pill key={t}>{t}</Pill>)}
                {report.understood.maharashtra && <Pill tone="gold">Maharashtra law applied</Pill>}
              </div>
            </div>

            {report.judge && (
              report.judge.not_found ? <div className="lx-note" style={{ marginBottom: 14 }}>No Supreme Court judge named “{report.judge.not_found}” is in the database.</div> : (
                <div className="ci-judge-card">
                  <Gavel size={18} />
                  <div style={{ flex: 1 }}>
                    <b>Justice {report.judge.name}</b> · {report.judge.judgments} judgments ({report.judge.first_year}–{report.judge.last_year}). Comparable judgments below are limited to this judge’s benches.
                    <div className="ci-jstats">
                      {report.judge.stats.filter((s) => s.dimension === "All" || s.dimension === "Criminal relief").slice(0, 5).map((s) => (
                        <span key={s.dimension + s.category}><b>{s.category}</b> {s.decided} decided · {Math.round(s.success_rate_pct || 0)}% allowed{s.bail_granted + s.bail_refused > 0 ? ` · bail ${s.bail_granted}/${s.bail_granted + s.bail_refused} granted` : ""}</span>
                      ))}
                    </div>
                  </div>
                  <Link className="lx-btn ghost sm" href={`/library/judges/${encodeURIComponent(report.judge.judge_id)}`}>Full profile</Link>
                </div>
              )
            )}

            {report.matches.length === 0 ? (
              <div className="ci-empty small"><h2>Add more detail</h2><p>Say what was done, by whom, what was demanded or taken, injuries, documents, and the relationship of the parties.</p></div>
            ) : (
              <div className="ci-body">
                <nav className="ci-rail">
                  {[["Offences", offences], ["Civil remedies", civil]].map(([t, list]) => list.length > 0 && (
                    <div key={t}>
                      <div className="ci-rail-h">{t}</div>
                      {list.map((x) => {
                        const i = report.matches.indexOf(x);
                        return (
                          <button key={x.id} className={i === active ? "on" : ""} onClick={() => {
                            setActive(i);
                            setTab("overview");
                            // When the list sits above the detail (narrower screens), bring the detail into view.
                            const el = matchRef.current;
                            if (el && el.getBoundingClientRect().top > window.innerHeight * 0.6) el.scrollIntoView({ behavior: "smooth", block: "start" });
                          }}>
                            <span className="t">{x.name}</span>
                            <span className="s">{x.act} {x.provisions[0]?.section}{x.provisions.length > 1 ? ` +${x.provisions.length - 1}` : ""} · {x.covered}/{x.total} ingredients</span>
                            <span className="bar"><i style={{ width: `${Math.min(100, (x.score / report.matches[0].score) * 100)}%` }} /></span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </nav>
                {m && (
                  <article className="ci-match" ref={matchRef}>
                    <header>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="ci-eyebrow">{m.kind === "offence" ? "Offence" : "Civil cause of action"} · {m.act}</div>
                        <h3>{m.name}</h3>
                        <div className="lx-chips" style={{ marginTop: 8 }}>
                          {m.provisions.map((p) => p.section_id
                            ? <Link key={p.section} className="lx-chip" href={`/library/sections/${encodeURIComponent(p.section_id)}`}>{p.act} s. {p.section}</Link>
                            : <span key={p.section} className="lx-chip">{p.act} s. {p.section}</span>)}
                          {m.triggers.map((t) => <Pill key={t} tone="blue">“{t}”</Pill>)}
                        </div>
                      </div>
                      <Ring value={m.covered} total={m.total} />
                    </header>
                    {m.applicable_note && <div className="lx-note" style={{ margin: "0 0 12px" }}>{m.applicable_note}</div>}
                    <div className="lx-tabs" style={{ marginBottom: 14 }}>
                      {[["overview", "Law & procedure"], ["ingredients", `Ingredients (${m.covered}/${m.total})`], ["defences", "Defences & presumptions"], ["strategy", m.playbook ? "Playbook" : "Practice points"], ["judgments", `Judgments (${m.judgments.length})`]].map(([k, l]) => (
                        <button key={k} className={`lx-tab${tab === k ? " on" : ""}`} onClick={() => setTab(k)} style={{ background: "none", border: 0, cursor: "pointer" }}>{l}</button>
                      ))}
                    </div>

                    {tab === "overview" && (
                      <>
                        <div style={{ overflowX: "auto" }}>
                          <table className="lx-table ci-prov">
                            <thead><tr><th>Provision</th><th>{m.kind === "offence" ? "Punishment" : "Relief"}</th><th>{m.kind === "offence" ? "Cognizable / bail" : "Limitation"}</th><th>{m.kind === "offence" ? "Triable by" : "Forum"}</th><th>{m.kind === "offence" ? "Compoundable" : "Who may file"}</th></tr></thead>
                            <tbody>{m.provisions.map((p) => (
                              <tr key={p.section}>
                                <td><b>{p.act} s. {p.section}</b><div className="lx-row-sub">{p.offence}</div>{p.old_equivalent && <div className="lx-row-sub">Old law: {m.act === "BNS" ? "IPC" : m.act === "BNSS" ? "CrPC" : ""} {p.old_equivalent}</div>}</td>
                                <td>{p.punishment || "—"}</td>
                                <td>{m.kind === "offence" ? <>{p.cognizable && <Pill tone={/^non/i.test(p.cognizable) ? "" : "red"}>{p.cognizable}</Pill>} {p.bailable && <Pill tone={/^non/i.test(p.bailable) ? "red" : "green"}>{p.bailable}</Pill>}</> : (p.limitation || "—")}</td>
                                <td>{p.triable_by || "—"}</td>
                                <td>{m.kind === "offence" ? (p.compoundable ? `${p.compoundable}${p.compoundable_by ? ` – ${p.compoundable_by}` : ""}` : "—") : (p.who_may_file || "—")}</td>
                              </tr>
                            ))}</tbody>
                          </table>
                        </div>
                        {m.law.map((s) => (
                          <details key={s.section_id} className="ci-text" open={m.law.length === 1}>
                            <summary><BookOpenText size={14} /> Section {s.number}{s.title ? ` — ${s.title}` : ""} <Link href={`/library/sections/${encodeURIComponent(s.section_id)}`}>open</Link></summary>
                            <div className="lx-text small">{s.text}</div>
                          </details>
                        ))}
                        {m.old_law.length > 0 && (
                          <details className="ci-text">
                            <summary><BookOpenText size={14} /> Corresponding old-law provision{m.old_law.length > 1 ? "s" : ""}: {m.old_law.map((s) => s.number).join(", ")}</summary>
                            {m.old_law.map((s) => <div key={s.section_id} className="lx-text small" style={{ marginBottom: 10 }}><b>s. {s.number}</b> {s.text}</div>)}
                          </details>
                        )}
                      </>
                    )}

                    {tab === "ingredients" && (
                      <ol className="ci-ings">
                        {m.ingredients.map((g) => (
                          <li key={g.n} className={g.shown ? "yes" : "no"}>
                            <span className="ic">{g.shown ? <CheckCircle2 size={18} /> : <CircleDashed size={18} />}</span>
                            <div>
                              <div className="ing">{g.n}. {g.ingredient}</div>
                              <div className="st">{g.shown ? <>Your facts mention: <b>{g.terms.join(", ")}</b></> : "Not shown in your facts — must be pleaded and proved."}</div>
                              {g.evidence.length > 0 && <div className="ev"><ListChecks size={13} /> {g.evidence.join(" · ")}</div>}
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}

                    {tab === "defences" && (
                      <div className="lx-grid c2">
                        <div>
                          <h4 className="ci-h"><ShieldCheck size={15} /> Defences</h4>
                          {m.defences.length ? <ul className="ci-list">{m.defences.map((d, i) => <li key={i}>{d.defence}{d.basis && <small>{d.basis}{d.general ? " · general" : ""}</small>}</li>)}</ul> : <p className="lx-muted">None recorded.</p>}
                        </div>
                        <div>
                          <h4 className="ci-h"><ShieldAlert size={15} /> Statutory presumptions</h4>
                          {m.presumptions.length ? <ul className="ci-list">{m.presumptions.map((d, i) => <li key={i}>{d.presumption}{d.basis && <small>{d.basis}</small>}</li>)}</ul> : <p className="lx-muted">No presumption applies.</p>}
                        </div>
                      </div>
                    )}

                    {tab === "strategy" && (
                      <>
                        {m.playbook ? m.playbook.rows.slice(0, 3).map((r) => (
                          <div key={r.id} className="ci-pb">
                            <div className="ci-pb-h"><Swords size={15} /> {r.act_section} <small>{r.classification}</small></div>
                            {r.sides.map((sd) => (
                              <div key={sd.side}>
                                {!report.input.side && <div className="ci-eyebrow" style={{ marginTop: 10 }}>{sd.side === "accused" ? "Defence" : "Prosecution / complainant"}</div>}
                                <div className="lx-grid c2">
                                  {sd.groups.map((g) => (
                                    <div key={g.title} className="ci-pb-g"><b>{g.title}</b><ul>{g.items.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
                                  ))}
                                </div>
                                {sd.cases?.length > 0 && <div className="ci-pb-g"><b>Case law</b><div className="lx-chips">{sd.cases.map((x, i) => x.id ? <Link key={i} className="lx-chip" href={`/library/judgments/${x.id}`}>{x.name}</Link> : <span key={i} className="lx-chip">{x.name}</span>)}</div></div>}
                              </div>
                            ))}
                          </div>
                        )) : null}
                        {m.playbook?.rows?.[0]?.notes?.length > 0 && <div className="ci-pp"><b>Notes</b><ul>{m.playbook.rows[0].notes.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
                        {m.practice_points && <div className="ci-pp"><b>Practice points</b><div className="lx-text small" style={{ fontFamily: "inherit" }}>{m.practice_points}</div></div>}
                        {m.related && <p className="lx-row-sub">Related provisions: {m.related}</p>}
                        {!m.playbook && !m.practice_points && <p className="lx-muted">Choose the side you act for to see the playbook (BNS offences).</p>}
                      </>
                    )}

                    {tab === "judgments" && (
                      m.judgments.length === 0 ? <p className="lx-muted">No comparable judgment found{report.judge ? " on this judge’s benches" : ""}.</p> : (
                        <div className="ci-js">
                          {m.judgments.map((j) => (
                            <div key={j.jid} className="ci-j">
                              <div className="ci-j-h">
                                <Link href={`/library/judgments/${encodeURIComponent(j.jid)}`}>{j.title}</Link>
                                <span>{j.citation} · {j.year}{j.outcome ? ` · ${j.outcome}` : ""}</span>
                              </div>
                              <p>{j.headnote.slice(0, 520)}{j.headnote.length > 520 ? "…" : ""}</p>
                              <div className="ci-cmp">
                                <div><b>Facts in common</b><div className="lx-chips">{j.comparison.common_facts.length ? j.comparison.common_facts.map((w) => <Pill key={w} tone="green">{w}</Pill>) : <span className="lx-muted">—</span>}</div></div>
                                <div><b>Only in your case</b><div className="lx-chips">{j.comparison.only_in_your_case.map((w) => <Pill key={w}>{w}</Pill>)}</div></div>
                                <div><b>Ingredients</b><div className="lx-chips">{j.comparison.ingredients.map((g) => <Pill key={g.n} tone={g.in_your_facts && g.in_judgment ? "green" : g.in_judgment ? "gold" : ""}>#{g.n} {g.in_your_facts ? "you" : "–"}/{g.in_judgment ? "judgment" : "–"}</Pill>)}</div></div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )
                    )}
                    <div className="ci-foot">Element library rows are <b>under review</b>. Verify every provision and judgment before relying on it. Source ID: <span className="lx-mono">{m.id}</span></div>
                  </article>
                )}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
