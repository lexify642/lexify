"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  MapPin, Globe, Upload, GitBranch, ShieldAlert, FileSignature, Copy, Check, ExternalLink, Loader2, Trash2, RotateCcw,
  CheckCircle2, CircleDashed, XCircle, Printer, ScanText, Sparkles, ChevronRight, Info, ArrowRight,
} from "lucide-react";
import DownloadDocx from "@/components/library/DownloadDocx";
import { useSearchParams } from "next/navigation";
import { useCases } from "@/components/cases/CasesContext";
import { listRecords, saveRecord, updateRecord } from "@/lib/matterRecords.client";
import ConnectedTools from "@/components/cases/ConnectedTools";
import { DOC_TYPES, NATURE_LABEL, detectType, parseByType } from "@/lib/titleSearch/parse";
import { buildChain, runRules, summarise } from "@/lib/titleSearch/rules";
import { buildReport, buildCertificate, isClear } from "@/lib/titleSearch/report";

const STORE = "lexifyi-title-search-v1";
const STEPS = [
  { key: "property", label: "Property", icon: MapPin },
  { key: "sources", label: "Official search", icon: Globe },
  { key: "docs", label: "Documents", icon: Upload },
  { key: "chain", label: "Chain of title", icon: GitBranch },
  { key: "issues", label: "Issues", icon: ShieldAlert },
  { key: "report", label: "Report", icon: FileSignature },
];

const EMPTY = {
  district: "", taluka: "", village: "", survey: "", hissa: "", area: "", description: "", boundaries: "",
  owners: "", searchYears: 30, sro: "", searchReceipt: "", purpose: "", addressee: "", reference: "", tribal: "",
  advocateName: "", enrolment: "", advocateAddress: "", place: "", reportDate: "", lang: "en",
};

// Official portals. The advocate searches there (CAPTCHA, fees) and downloads; Lexifyi never scrapes them.
const SOURCES = [
  { key: "satbara", title: "7/12 extract & 8A (Mahabhumi Bhulekh)", url: "https://bhulekh.mahabhumi.gov.in/", fields: ["district", "taluka", "village", "survey"],
    note: "Free view of 7/12, 8A and property card. Choose division → district → taluka → village, then search by survey / gat number or owner name." },
  { key: "dsatbara", title: "Digitally signed 7/12 / 8A / ferfar (Mahabhumi)", url: "https://digitalsatbara.mahabhumi.gov.in/", fields: ["district", "taluka", "village", "survey"],
    note: "Paid, digitally signed copy valid for official use. Also gives mutation (ferfar) entries — download each mutation number shown on the 7/12." },
  { key: "igr", title: "Index-II & registered documents (IGR Maharashtra)", url: "https://igrmaharashtra.gov.in/", fields: ["district", "taluka", "village", "survey"],
    note: "Online Services → eSearch. Free search shows Index-II from 1985 onward for most offices; paid search covers more. Search by village + survey / CTS number, year by year for the search period." },
  { key: "ecourts", title: "Court cases by party name (eCourts)", url: "https://services.ecourts.gov.in/ecourtindia_v6/", fields: ["owners", "district"],
    note: "Case Status → Party Name. Search each owner in the chain for the district court complex (civil, revenue appeals). Save the result page as PDF." },
  { key: "cersai", title: "Security interest search (CERSAI)", url: "https://www.cersai.org.in/", fields: ["district", "village", "survey"],
    note: "Asset-based search (immovable property) or debtor-based search. Paid. Download the search report PDF." },
  { key: "rera", title: "Project registration (MahaRERA) — flats / plotted projects", url: "https://maharera.maharashtra.gov.in/", fields: ["village", "survey"],
    note: "Only for project properties: confirm the project is registered and check litigation / complaints listed on the project page." },
];
const FIELD_LABEL = { district: "District", taluka: "Taluka", village: "Village", survey: "Survey / Gat / CTS No.", owners: "Owner name(s)" };

const ELEMENT_LINK = {
  registration: "registration", gift: "gift", will: "will", poa: "power of attorney", agreement: "agreement for sale", minor: "minor",
  tribal: "tribal", class2: "occupant class", tenancy: "tenancy", encumbrance: "mortgage", lisPendens: "lis pendens", adverse: "adverse possession",
  mutation: "mutation", heirship: "succession", stamp: "stamp duty", na: "non agricultural", period: "title", chain: "transfer of property", holder: "record of rights", area: "survey", rera: "RERA",
};

function load() {
  try { return JSON.parse(localStorage.getItem(STORE) || "null"); } catch { return null; }
}
function save(v) {
  try { localStorage.setItem(STORE, JSON.stringify(v)); } catch { /* storage full or blocked — keep working in memory */ }
}

function CopyChip({ label, value }) {
  const [ok, setOk] = useState(false);
  if (!value) return <span className="ts-chip empty">{label}: —</span>;
  return (
    <button type="button" className="ts-chip" onClick={() => { navigator.clipboard?.writeText(String(value)); setOk(true); setTimeout(() => setOk(false), 1200); }}>
      <span className="ts-chip-k">{label}</span> {value} {ok ? <Check size={12} /> : <Copy size={12} />}
    </button>
  );
}

function Field({ label, k, p, set, ph, wide, area, type = "text" }) {
  return (
    <label className={`ts-field${wide ? " wide" : ""}`}>
      <span>{label}</span>
      {area
        ? <textarea className="lx-input ts-ta" value={p[k] ?? ""} placeholder={ph} onChange={(e) => set({ ...p, [k]: e.target.value })} />
        : <input className="lx-input" type={type} value={p[k] ?? ""} placeholder={ph} onChange={(e) => set({ ...p, [k]: e.target.value })} />}
    </label>
  );
}

const LIST_KEYS = ["from", "to", "holders", "surveyNos", "mutations", "lenders", "caseNos"];
const FIELD_SETS = {
  index2: [["nature", "Nature"], ["docNo", "Doc. No."], ["sro", "Sub-Registrar office"], ["executedOn", "Executed on"], ["registeredOn", "Registered on"], ["from", "Executants (from)"], ["to", "Claimants (to)"], ["consideration", "Consideration (Rs.)"], ["marketValue", "Market value (Rs.)"], ["surveyNos", "Survey / Gat"], ["area", "Area"]],
  deed: [["nature", "Nature"], ["docNo", "Doc. No."], ["date", "Date"], ["registered", "Registered?"], ["from", "Executants (from)"], ["to", "Claimants (to)"], ["consideration", "Consideration (Rs.)"], ["surveyNos", "Survey / Gat"]],
  ferfar: [["nature", "Nature"], ["date", "Date"], ["mutations", "Mutation no."], ["from", "From"], ["to", "To"]],
  satbara: [["village", "Village"], ["surveyNos", "Survey / Gat"], ["holders", "Holders"], ["tenure", "Tenure"], ["tenant", "Tenant (कुळ)"], ["area", "Area"], ["otherRights", "Other rights"], ["mutations", "Mutation nos."]],
  propertyCard: [["village", "Village / ward"], ["surveyNos", "CTS No."], ["holders", "Holders"], ["tenure", "Tenure"], ["area", "Area"], ["otherRights", "Other rights / encumbrance"]],
  cersai: [["found", "Security interest found?"], ["lenders", "Lenders"]],
  court: [["found", "Case found?"], ["pending", "Pending?"], ["caseNos", "Case numbers / CNR"]],
  searchReceipt: [["date", "Date"]],
  other: [["date", "Date"]],
};

function DocFields({ doc, onChange }) {
  const f = doc.fields || {};
  const set = (k, v) => onChange({ ...doc, fields: { ...f, [k]: v } });
  const rows = FIELD_SETS[doc.type] || FIELD_SETS.other;
  return (
    <div className="ts-fields">
      {rows.map(([k, label]) => {
        const v = f[k];
        if (k === "nature") return (
          <label key={k} className="ts-field"><span>{label}</span>
            <select className="lx-select" value={v || ""} onChange={(e) => set(k, e.target.value)}>
              {Object.entries(NATURE_LABEL).map(([nk, nl]) => <option key={nk} value={nk}>{nl}</option>)}
            </select></label>);
        if (["registered", "found", "pending"].includes(k)) return (
          <label key={k} className="ts-field"><span>{label}</span>
            <select className="lx-select" value={v === true ? "yes" : v === false ? "no" : ""} onChange={(e) => set(k, e.target.value === "yes" ? true : e.target.value === "no" ? false : null)}>
              <option value="">—</option><option value="yes">Yes</option><option value="no">No</option>
            </select></label>);
        if (k === "tenure" && (doc.type === "satbara" || doc.type === "propertyCard")) return (
          <label key={k} className="ts-field"><span>{label}</span>
            <span style={{ display: "flex", gap: 6 }}>
              <input className="lx-input" style={{ flex: 1 }} value={v || ""} onChange={(e) => set(k, e.target.value)} />
              <select className="lx-select" value={f.tenureClass || ""} onChange={(e) => onChange({ ...doc, fields: { ...f, tenureClass: e.target.value ? +e.target.value : null } })}>
                <option value="">Class?</option><option value="1">Class I</option><option value="2">Class II</option>
              </select>
            </span></label>);
        const isList = LIST_KEYS.includes(k);
        const isDate = /On$|^date$/.test(k);
        return (
          <label key={k} className={`ts-field${isList || k === "otherRights" ? " wide" : ""}`}><span>{label}</span>
            <input className="lx-input" type={isDate ? "date" : "text"}
              value={isList ? (v || []).join("; ") : v ?? ""}
              onChange={(e) => set(k, isList ? e.target.value.split(/\s*;\s*/).filter((x, i, a) => x || i === a.length - 1)
                : ["consideration", "marketValue"].includes(k) ? (e.target.value ? Number(e.target.value.replace(/[^\d]/g, "")) : null) : e.target.value)} />
          </label>);
      })}
    </div>
  );
}

export default function TitleSearchWorkspace() {
  const [step, setStep] = useState("property");
  const [p, setP] = useState(EMPTY);
  const [docs, setDocs] = useState([]);
  const [flagState, setFlagState] = useState({}); // id -> {status, note}
  const [busy, setBusy] = useState(null);
  const [open, setOpen] = useState(null);
  const [aiOn, setAiOn] = useState(true);
  const [aiMsg, setAiMsg] = useState("");
  const [tpl, setTpl] = useState([]);
  const [which, setWhich] = useState("report");
  const [draft, setDraft] = useState({ report: "", certificate: "" });
  const [edited, setEdited] = useState({ report: false, certificate: false });
  const fileRef = useRef(null);
  const ready = useRef(false);
  const sp = useSearchParams();
  const { cases } = useCases();
  const [caseNo, setCaseNo] = useState(sp.get("case") || "");
  const [recId, setRecId] = useState(null);
  const [saveMsg, setSaveMsg] = useState("");
  const matter = cases.find((c) => c.no === caseNo) || null;

  // A title search saved in the matter's briefcase is reopened when you come from the matter.
  useEffect(() => {
    if (!caseNo) { setRecId(null); return; }
    listRecords(caseNo, "title_search").then((rows) => {
      const r = rows[0];
      if (!r) { setRecId(null); return; }
      setRecId(r.id);
      if (sp.get("case") === caseNo && r.data?.p) {
        setP({ ...EMPTY, ...r.data.p }); setDocs(r.data.docs || []); setFlagState(r.data.flagState || {});
      }
    }).catch(() => {});
  }, [caseNo]); // eslint-disable-line react-hooks/exhaustive-deps

  async function saveToMatter() {
    if (!matter) return;
    const data = { p, docs: docs.map(({ text, ...d }) => ({ ...d, text: (text || "").slice(0, 8000) })), flagState };
    const title = `Title search — ${[p.village, p.survey].filter(Boolean).join(" ") || "property"}`;
    try {
      if (recId) await updateRecord(recId, { title, data });
      else setRecId((await saveRecord(matter.no, "title_search", title, data)).id);
      setSaveMsg("Saved to the matter"); setTimeout(() => setSaveMsg(""), 3000);
    } catch (e) { setSaveMsg(e.message); }
  }

  useEffect(() => {
    const s = load();
    if (s) { setP({ ...EMPTY, ...s.p }); setDocs(s.docs || []); setFlagState(s.flagState || {}); setStep(s.step || "property"); }
    ready.current = true;
    fetch("/api/title-search/templates").then((r) => r.json()).then((j) => setTpl(j.data || [])).catch(() => {});
  }, []);
  useEffect(() => { if (ready.current) save({ p, docs: docs.map(({ text, ...d }) => ({ ...d, text: (text || "").slice(0, 30000) })), flagState, step }); }, [p, docs, flagState, step]);

  const chain = useMemo(() => buildChain(docs), [docs]);
  const flags = useMemo(() => runRules({ property: p, docs, chain }).map((f) => {
    const key = f.rule + "|" + f.text.slice(0, 80);
    return { ...f, key, ...(flagState[key] || {}) };
  }), [p, docs, chain, flagState]);
  const sum = summarise(flags);
  const lang = p.lang;

  useEffect(() => {
    if (!edited.report) setDraft((d) => ({ ...d, report: buildReport({ property: p, docs, chain, flags, lang }) }));
    if (!edited.certificate) setDraft((d) => ({ ...d, certificate: buildCertificate({ property: p, chain, flags, lang }) }));
  }, [p, docs, chain, flags, lang, edited]);

  async function addFiles(list) {
    for (const file of [...list]) {
      if (file.size > 25 * 1024 * 1024) { setAiMsg(`${file.name} is over 25 MB — split it and try again.`); continue; }
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setBusy({ id, name: file.name, status: "Starting…" });
      try {
        const { readFile } = await import("@/lib/titleSearch/ocr.client");
        const { text, method, pages } = await readFile(file, { onStatus: (s) => setBusy({ id, name: file.name, status: s }) });
        const type = detectType(text, file.name);
        let fields = parseByType(type, text, file.name);
        let source = "rules";
        if (aiOn && text.trim().length > 40) {
          setBusy({ id, name: file.name, status: "Structuring with AI…" });
          try {
            const r = await fetch("/api/title-search/extract", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, hint: type }) });
            const j = await r.json();
            if (j.data?.configured === false) { setAiOn(false); setAiMsg("AI reading is not set up on this server, so the built-in reader is used. Check every field."); }
            else if (j.data?.fields) {
              const ai = j.data.fields;
              const merged = { ...fields };
              for (const [k, v] of Object.entries(ai)) if (v !== "" && v !== null && !(Array.isArray(v) && !v.length)) merged[k] = v;
              fields = merged; source = "ai";
            }
          } catch { /* keep rule-based reading */ }
        }
        const finalType = fields.type && DOC_TYPES[fields.type] ? fields.type : type;
        setDocs((d) => [...d, { id, name: file.name, type: finalType, fields: { ...fields, type: finalType }, text, method, pages, source, confirmed: false }]);
        setOpen(id);
      } catch (e) {
        setAiMsg(`Could not read ${file.name}: ${e?.message || "unknown error"}.`);
      }
    }
    setBusy(null);
  }

  function updateDoc(nd) { setDocs((d) => d.map((x) => (x.id === nd.id ? nd : x))); }
  function changeType(doc, type) { updateDoc({ ...doc, type, fields: { ...parseByType(type, doc.text, doc.name), type } }); }
  function setFlag(f, patch) { setFlagState((s) => ({ ...s, [f.key]: { status: f.status, note: f.note, ...(s[f.key] || {}), ...patch } })); }
  function reset() {
    if (!window.confirm("Start a new title search? The current one on this device will be cleared.")) return;
    setP(EMPTY); setDocs([]); setFlagState({}); setEdited({ report: false, certificate: false }); setStep("property");
  }
  function printDraft() {
    const w = window.open("", "_blank");
    if (!w) return;
    const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${which === "report" ? "Title Search Report" : "Title Certificate"}</title>
      <style>body{font-family:${lang === "mr" ? "'Nirmala UI','Noto Sans Devanagari',Mangal," : ""}'Times New Roman',serif;font-size:12.5pt;line-height:1.6;margin:2.2cm;white-space:pre-wrap;text-align:justify}</style></head><body>${esc(draft[which])}</body></html>`);
    w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
  }

  const missing = ["district", "taluka", "village", "survey"].filter((k) => !p[k]);
  const confirmedDocs = docs.filter((d) => d.confirmed).length;

  return (
    <div className="lx-page ts-page">
      <div className="lx-head" style={{ marginBottom: 12 }}>
        <div>
          <div className="lx-eyebrow">Drafting · Property</div>
          <h1>Title Search</h1>
          <p className="lx-muted" style={{ maxWidth: 760 }}>Search on the official portals, drop in Index-II, 7/12, deeds and CERSAI / court reports. Lexifyi reads them (Marathi + English), lays out the chain of title, flags issues against the Element Library rules, and drafts the Title Search Report and Title Certificate for you to confirm and sign.</p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <select className="lx-select" style={{ height: 32 }} value={caseNo} onChange={(e) => setCaseNo(e.target.value)} aria-label="Matter">
            <option value="">Not linked to a matter</option>
            {cases.map((c) => <option key={c.no} value={c.no}>{c.parties} · {c.number || c.no}</option>)}
          </select>
          {matter && <button className="lx-btn sm" onClick={saveToMatter}>{recId ? "Update in matter" : "Save to matter"}</button>}
          {saveMsg && <span className="lx-badge green">{saveMsg}</span>}
          <button className="lx-btn ghost sm" onClick={reset}><RotateCcw size={14} /> New search</button>
        </div>
      </div>

      {caseNo && <div style={{ marginBottom: 12 }}><ConnectedTools caseNo={caseNo} compact /></div>}
      <nav className="ts-steps" aria-label="Title search steps">
        {STEPS.map((s, i) => {
          const Icon = s.icon;
          const badge = s.key === "docs" ? docs.length : s.key === "chain" ? chain.length : s.key === "issues" ? sum.open : null;
          return (
            <button key={s.key} className={`ts-step${step === s.key ? " on" : ""}`} onClick={() => setStep(s.key)}>
              <span className="ts-step-n">{i + 1}</span><Icon size={15} /> {s.label}
              {badge ? <span className={`lx-badge ${s.key === "issues" && sum.high ? "red" : ""}`}>{badge}</span> : null}
            </button>
          );
        })}
      </nav>

      {step === "property" && (
        <section className="lx-card lx-card-pad">
          <h3 className="ts-h">Property and matter</h3>
          <div className="ts-fields">
            <Field label="District" k="district" p={p} set={setP} ph="Akola" />
            <Field label="Taluka" k="taluka" p={p} set={setP} ph="Akola" />
            <Field label="Village / Mouje" k="village" p={p} set={setP} ph="Babhulgaon" />
            <Field label="Survey / Gat / CTS No." k="survey" p={p} set={setP} ph="45/2" />
            <Field label="Hissa No." k="hissa" p={p} set={setP} />
            <Field label="Area" k="area" p={p} set={setP} ph="1.20 हे.आर / 1200 sq.m" />
            <Field label="Present owner(s) / seller(s)" k="owners" p={p} set={setP} ph="Separate names with commas" wide />
            <Field label="Description (plot, flat, agricultural land…)" k="description" p={p} set={setP} wide />
            <Field label="Boundaries" k="boundaries" p={p} set={setP} ph="East: … West: … South: … North: …" wide area />
            <label className="ts-field"><span>Tribal land?</span>
              <select className="lx-select" value={p.tribal} onChange={(e) => setP({ ...p, tribal: e.target.value })}><option value="">Not known</option><option value="yes">Yes</option><option value="no">No</option></select></label>
            <Field label="Search period (years)" k="searchYears" p={p} set={setP} type="number" />
            <Field label="Sub-Registrar office searched" k="sro" p={p} set={setP} ph="Joint S.R. Akola-1" />
            <Field label="Search receipt no. / date" k="searchReceipt" p={p} set={setP} />
          </div>
          <h3 className="ts-h">Report details</h3>
          <div className="ts-fields">
            <Field label="Addressed to (bank / client)" k="addressee" p={p} set={setP} ph="The Branch Manager, … Bank, Akola" wide area />
            <Field label="Purpose" k="purpose" p={p} set={setP} ph="creating equitable mortgage / purchase" />
            <Field label="Reference / loan a/c" k="reference" p={p} set={setP} />
            <Field label="Advocate name" k="advocateName" p={p} set={setP} />
            <Field label="Enrolment No." k="enrolment" p={p} set={setP} ph="MAH/1234/2005" />
            <Field label="Office address" k="advocateAddress" p={p} set={setP} wide />
            <Field label="Place" k="place" p={p} set={setP} />
            <Field label="Report date" k="reportDate" p={p} set={setP} type="date" />
            <label className="ts-field"><span>Report language</span>
              <select className="lx-select" value={p.lang} onChange={(e) => setP({ ...p, lang: e.target.value })}><option value="en">English</option><option value="mr">मराठी (Marathi)</option></select></label>
          </div>
          <div className="ts-next"><button className="lx-btn" onClick={() => setStep("sources")}>Next: official search <ArrowRight size={15} /></button></div>
        </section>
      )}

      {step === "sources" && (
        <section>
          <div className="lx-note info" style={{ marginBottom: 14 }}>
            <Info size={14} style={{ verticalAlign: -2 }} /> Open each portal, enter the details below (tap to copy), solve the CAPTCHA and pay where needed, then download the PDF and drop it in <b>Documents</b>. Lexifyi does not log in to or read these sites for you.
            {missing.length ? <> Fill in {missing.map((k) => FIELD_LABEL[k]).join(", ")} on the Property step first.</> : null}
          </div>
          <div className="ts-sources">
            {SOURCES.map((s) => (
              <article key={s.key} className="lx-card lx-card-pad ts-source">
                <div className="ts-source-head">
                  <h4>{s.title}</h4>
                  <a className="lx-btn sm" href={s.url} target="_blank" rel="noopener noreferrer">Open <ExternalLink size={13} /></a>
                </div>
                <p className="lx-muted">{s.note}</p>
                <div className="ts-chips">{s.fields.map((f) => <CopyChip key={f} label={FIELD_LABEL[f]} value={p[f]} />)}</div>
              </article>
            ))}
          </div>
          <div className="ts-next"><button className="lx-btn" onClick={() => setStep("docs")}>Next: upload documents <ArrowRight size={15} /></button></div>
        </section>
      )}

      {step === "docs" && (
        <section>
          <div className="ts-drop lx-card" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (!busy) addFiles(e.dataTransfer.files); }}
            onClick={() => !busy && fileRef.current?.click()} role="button" tabIndex={0}>
            <input ref={fileRef} type="file" hidden multiple accept="application/pdf,image/*" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
            {busy ? <><Loader2 className="lx-spin" size={22} /><div><b>{busy.name}</b><div className="lx-muted">{busy.status}</div></div></>
              : <><ScanText size={26} /><div><b>Drop PDFs or photos here, or tap to choose</b><div className="lx-muted">Index-II, sale / gift / release deeds, 7/12, ferfar, property card, CERSAI report, eCourts result, search receipts. Read in your browser — files are not uploaded.</div></div></>}
          </div>
          <div className="ts-opts">
            <label><input type="checkbox" checked={aiOn} onChange={(e) => setAiOn(e.target.checked)} /> <Sparkles size={13} /> Use AI to structure the text (only the extracted text is sent)</label>
            {aiMsg && <span className="lx-muted">{aiMsg}</span>}
          </div>
          {!docs.length ? <p className="lx-muted" style={{ marginTop: 14 }}>No documents yet.</p> : (
            <ul className="ts-docs">
              {docs.map((d) => (
                <li key={d.id} className="lx-card">
                  <div className="ts-doc-head" onClick={() => setOpen(open === d.id ? null : d.id)}>
                    {d.confirmed ? <CheckCircle2 size={17} color="#059669" /> : <CircleDashed size={17} color="#b45309" />}
                    <span className="ts-doc-name">{d.name}</span>
                    <span className="lx-badge blue">{DOC_TYPES[d.type]}</span>
                    {d.fields?.nature ? <span className="lx-badge">{NATURE_LABEL[d.fields.nature]}</span> : null}
                    <span className="lx-badge">{d.method === "ocr" ? "OCR" : "Text"}{d.source === "ai" ? " + AI" : ""}</span>
                    <ChevronRight size={16} className={open === d.id ? "ts-rot" : ""} />
                  </div>
                  {open === d.id && (
                    <div className="ts-doc-body">
                      <div className="ts-doc-tools">
                        <label className="ts-field"><span>Document type</span>
                          <select className="lx-select" value={d.type} onChange={(e) => changeType(d, e.target.value)}>
                            {Object.entries(DOC_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                          </select></label>
                        <button className="lx-btn ghost sm" onClick={() => updateDoc({ ...d, fields: { ...parseByType(d.type, d.text, d.name), type: d.type } })}><RotateCcw size={13} /> Re-read</button>
                        <button className="lx-btn ghost sm" onClick={() => setDocs((x) => x.filter((y) => y.id !== d.id))}><Trash2 size={13} /> Remove</button>
                      </div>
                      <DocFields doc={d} onChange={updateDoc} />
                      <details className="ts-raw"><summary>Text read from the document ({d.pages} page{d.pages > 1 ? "s" : ""})</summary>
                        <textarea className="lx-input ts-ta tall" value={d.text} onChange={(e) => updateDoc({ ...d, text: e.target.value })} />
                        <div className="lx-muted" style={{ fontSize: 12 }}>Correct OCR errors here, then press Re-read.</div>
                      </details>
                      <label className="ts-confirm"><input type="checkbox" checked={!!d.confirmed} onChange={(e) => updateDoc({ ...d, confirmed: e.target.checked })} /> I have checked these details against the document</label>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {docs.length > 0 && <div className="ts-next"><span className="lx-muted">{confirmedDocs}/{docs.length} checked</span><button className="lx-btn" onClick={() => setStep("chain")}>Next: chain of title <ArrowRight size={15} /></button></div>}
        </section>
      )}

      {step === "chain" && (
        <section className="lx-card lx-card-pad">
          <h3 className="ts-h">Chain of title — {p.searchYears || 30}-year search</h3>
          {!chain.length ? <p className="lx-muted">Upload Index-II or deeds to build the chain.</p> : (
            <ol className="ts-timeline">
              {chain.map((l, i) => (
                <li key={i} className={`ts-tl ${l.continuity}`}>
                  <div className="ts-tl-date">{l.date ? l.date.split("-").reverse().join("/") : "date ?"}</div>
                  <div className="ts-tl-card">
                    <div className="ts-tl-top"><b>{l.natureLabel}</b>{l.docNo && <span className="lx-mono">Doc {l.docNo}</span>}
                      {!l.registered && <span className="lx-badge red">Not registered</span>}
                      {l.continuity === "break" && <span className="lx-badge red">Chain break</span>}
                      {l.continuity === "ok" && <span className="lx-badge green">Links to previous</span>}
                      {l.continuity === "unknown" && <span className="lx-badge amber">Check names</span>}
                    </div>
                    <div className="ts-tl-parties"><span>{l.from.join(", ") || "—"}</span><ArrowRight size={14} /><span><b>{l.to.join(", ") || "—"}</b></span></div>
                    <div className="lx-muted" style={{ fontSize: 12 }}>{l.docName}{l.sro ? " · " + l.sro : ""}{l.consideration ? " · Rs. " + l.consideration.toLocaleString("en-IN") : ""}</div>
                  </div>
                </li>
              ))}
            </ol>
          )}
          {docs.filter((d) => d.type === "satbara" || d.type === "propertyCard").map((d) => (
            <div key={d.id} className="ts-rec">
              <b>Current record — {d.name}</b>
              <div>Holder(s): {(d.fields.holders || []).join(", ") || "—"} · Tenure: {d.fields.tenure || "—"} · Area: {d.fields.area || "—"}</div>
              {d.fields.otherRights ? <div>Other rights: {d.fields.otherRights}</div> : null}
            </div>
          ))}
          <div className="ts-next"><button className="lx-btn" onClick={() => setStep("issues")}>Next: issues <ArrowRight size={15} /></button></div>
        </section>
      )}

      {step === "issues" && (
        <section>
          <div className="ts-sum">
            <div className="lx-card lx-card-pad"><div className="lx-muted">Open</div><b>{sum.open}</b></div>
            <div className="lx-card lx-card-pad"><div className="lx-muted">High (open)</div><b style={{ color: sum.high ? "#b91c1c" : undefined }}>{sum.high}</b></div>
            <div className="lx-card lx-card-pad"><div className="lx-muted">Confirmed for report</div><b>{sum.confirmed}</b></div>
            <div className="lx-card lx-card-pad"><div className="lx-muted">Resolved / N.A.</div><b>{sum.resolved}</b></div>
          </div>
          <ul className="ts-flags">
            {flags.map((f) => (
              <li key={f.key} className={`lx-card ts-flag ${f.severity} ${f.status}`}>
                <div className="ts-flag-top">
                  <span className={`lx-badge ${f.severity === "high" ? "red" : f.severity === "medium" ? "amber" : ""}`}>{f.severity}</span>
                  <b>{f.title}</b>
                  <Link className="ts-el" href={`/library/search?q=${encodeURIComponent(ELEMENT_LINK[f.rule] || f.title)}`} target="_blank">Element Library</Link>
                </div>
                <p>{f.text}</p>
                {f.quote && <blockquote>{f.quote}</blockquote>}
                <div className="ts-cite">{f.cite}</div>
                <div className="ts-flag-actions">
                  {[["confirmed", "Confirm (goes in report)", CheckCircle2], ["resolved", "Resolved", Check], ["na", "Not applicable", XCircle], ["open", "Open", CircleDashed]].map(([st, lab, Ic]) => (
                    <button key={st} className={`lx-btn sm ${f.status === st ? "" : "ghost"}`} onClick={() => setFlag(f, { status: st })}><Ic size={13} /> {lab}</button>
                  ))}
                </div>
                <input className="lx-input ts-note" placeholder="Note for the report (how it was resolved, documents obtained…)" value={f.note || ""} onChange={(e) => setFlag(f, { note: e.target.value })} />
              </li>
            ))}
          </ul>
          <div className="ts-next"><button className="lx-btn" onClick={() => setStep("report")}>Next: draft report <ArrowRight size={15} /></button></div>
        </section>
      )}

      {step === "report" && (
        <section className="lx-card lx-card-pad">
          <div className="ts-report-bar">
            <div className="lx-tabs" style={{ margin: 0 }}>
              <button className={`lx-tab${which === "report" ? " on" : ""}`} onClick={() => setWhich("report")}>{lang === "mr" ? "शोध अहवाल" : "Title Search Report"}</button>
              <button className={`lx-tab${which === "certificate" ? " on" : ""}`} onClick={() => setWhich("certificate")}>{lang === "mr" ? "मालकी हक्क प्रमाणपत्र" : "Title Certificate"}</button>
            </div>
            <div className="ts-report-actions">
              <select className="lx-select" value={lang} onChange={(e) => { setP({ ...p, lang: e.target.value }); setEdited({ report: false, certificate: false }); }}>
                <option value="en">English</option><option value="mr">मराठी</option>
              </select>
              {edited[which] && <button className="lx-btn ghost sm" onClick={() => setEdited({ ...edited, [which]: false })}><RotateCcw size={13} /> Regenerate</button>}
              <DownloadDocx title={which === "report" ? (lang === "mr" ? "मालकी हक्क शोध अहवाल" : "Title Search Report") : (lang === "mr" ? "मालकी हक्क प्रमाणपत्र" : "Title Certificate")}
                text={draft[which]} font={lang === "mr" ? "Nirmala UI" : "Times New Roman"} />
              <button className="lx-btn ghost sm" onClick={printDraft}><Printer size={13} /> Print / PDF</button>
            </div>
          </div>
          {sum.open > 0 && <div className="lx-note" style={{ margin: "12px 0" }}>{sum.open} issue(s) are still open and appear in the draft marked “to be verified”. {isClear(flags) ? "" : "Because a high-severity issue is open or confirmed, the opinion is drafted as conditional."}</div>}
          {docs.some((d) => !d.confirmed) && <div className="lx-note" style={{ margin: "12px 0" }}>{docs.filter((d) => !d.confirmed).length} document(s) have not been checked on the Documents step.</div>}
          <textarea className="lx-input ts-draft" lang={lang === "mr" ? "mr" : "en"} value={draft[which]}
            onChange={(e) => { setDraft({ ...draft, [which]: e.target.value }); setEdited({ ...edited, [which]: true }); }} />
          <p className="lx-muted" style={{ fontSize: 12.5, marginTop: 8 }}>
            Drafted from the built-in Lexifyi format. Edit freely — once edited, the draft stops updating from the steps until you press Regenerate.
            {tpl.length ? <> Your Template Bank also has: {tpl.map((t, i) => <span key={t.template_id}>{i ? ", " : " "}<Link href={`/legal-drafts/template/${encodeURIComponent(t.template_id)}`}>{t.name}</Link></span>)}.</>
              : <> Browse <Link href="/legal-drafts?q=title">Template Bank</Link> for other formats.</>}
          </p>
        </section>
      )}
    </div>
  );
}
