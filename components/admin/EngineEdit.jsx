"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Save, Loader2, Plus, Trash2, ChevronDown, ChevronRight, ArrowUp, ArrowDown, Check } from "lucide-react";

const LANGS = [["en", "English"], ["hi", "Hindi"], ["mr", "Marathi"], ["gu", "Gujarati"]];
const isLang = (v) => v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).every((k) => ["en", "hi", "mr", "gu"].includes(k));
const asText = (v) => (v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));

function LangText({ label, value, onChange, long }) {
  const v = isLang(value) ? value : { en: asText(value) };
  return (
    <div className="ad-field wide">
      <span>{label}</span>
      <div className="ad-lang">
        {LANGS.map(([k, l]) => (
          <label key={k}><em>{l}</em>
            {long ? <textarea rows={3} value={v[k] || ""} onChange={(e) => onChange({ ...v, [k]: e.target.value })} /> : <input value={v[k] || ""} onChange={(e) => onChange({ ...v, [k]: e.target.value })} />}
          </label>
        ))}
      </div>
    </div>
  );
}
function T({ label, value, onChange, long, wide }) {
  const v = asText(value);
  return (
    <label className={`ad-field${long || wide || v.length > 90 ? " wide" : ""}`}><span>{label}</span>
      {long || v.length > 90 ? <textarea rows={Math.min(10, Math.max(2, Math.ceil(v.length / 110)))} value={v} onChange={(e) => onChange(e.target.value)} /> : <input value={v} onChange={(e) => onChange(e.target.value)} />}
    </label>
  );
}
function J({ label, value, onChange }) {
  const [txt, setTxt] = useState(() => JSON.stringify(value ?? null, null, 1));
  const [bad, setBad] = useState(false);
  return (
    <label className="ad-field wide"><span>{label} {bad && <b className="ad-red">not valid JSON</b>}</span>
      <textarea className="ad-json" rows={6} value={txt} onChange={(e) => { setTxt(e.target.value); try { onChange(JSON.parse(e.target.value)); setBad(false); } catch { setBad(true); } }} />
    </label>
  );
}
const move = (arr, i, d) => { const a = [...arr]; const j = i + d; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a; };

function Collapsible({ title, sub, children, actions, defaultOpen }) {
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <div className={`ad-child${open ? " open" : ""}`}>
      <div className="ad-child-head">
        <button type="button" className="ad-child-toggle" onClick={() => setOpen(!open)}>{open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}<span className="t">{title}</span>{sub && <span className="s">{sub}</span>}</button>
        <span className="ad-child-tools">{actions}</span>
      </div>
      {open && <div className="ad-child-body">{children}</div>}
    </div>
  );
}

// Structured editor for one drafting engine: document, fields, clause slots and their options, fixed parts, checks.
export default function EngineEdit({ id }) {
  const [E, setE] = useState(null);
  const [meta, setMeta] = useState({});
  const [state, setState] = useState("loading");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => {
    fetch(`/api/admin/engines/${encodeURIComponent(id)}`).then((r) => r.json()).then((j) => {
      if (!j.data) { setErr(j.error?.message || "Not found."); setState("error"); return; }
      setE(j.data.data); setMeta(j.data); setState("ready");
    }).catch((e) => { setErr(e.message); setState("error"); });
  }, [id]);
  const up = (patch) => setE((x) => ({ ...x, ...patch }));
  const doc = E?.document || {};
  const setDoc = (k, v) => up({ document: { ...doc, [k]: v } });

  async function save() {
    setState("saving"); setErr("");
    try {
      const r = await fetch(`/api/admin/engines/${encodeURIComponent(id)}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: E }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error?.message || "Save failed.");
      setMsg("Saved — the Drafting Engine uses this version now."); setTimeout(() => setMsg(""), 4000);
    } catch (e) { setErr(e.message); }
    setState("ready");
  }

  if (state === "loading") return <div className="ad-page"><p className="ad-muted"><Loader2 size={15} className="lx-spin" /> Loading…</p></div>;
  if (!E) return <div className="ad-page"><div className="ad-alert">{err}</div></div>;

  const DOC_KEYS = ["doc_id", "family", "category", "language", "template_id", "source_path", "source_path_desktop", "governing_law", "min_parties", "max_parties", "version", "status"];
  const setField = (i, f) => up({ fields: E.fields.map((x, j) => (j === i ? f : x)) });
  const setSlot = (i, s) => up({ slots: E.slots.map((x, j) => (j === i ? s : x)) });
  const clauseOrder = (E.layout || []).find((b) => b.t === "clauses")?.slots || [];

  return (
    <div className="ad-page ad-edit">
      <Link href="/admin/engines" className="ad-back"><ArrowLeft size={14} /> Drafting Engines</Link>
      <div className="ad-head">
        <div><h1>{doc.name?.en || id}</h1><p className="ad-mono">{id} · {E.kind}{meta.updatedBy ? ` · last edited by ${meta.updatedBy}` : " · shipped version"}</p></div>
      </div>
      {err && <div className="ad-alert">{err}</div>}

      <section className="ad-card">
        <div className="ad-card-head"><h2>Document</h2></div>
        <div className="ad-grid">
          <LangText label="doc_name" value={doc.name} onChange={(v) => setDoc("name", v)} />
          {DOC_KEYS.map((k) => <T key={k} label={k} value={doc[k]} onChange={(v) => setDoc(k, v)} long={k === "governing_law"} />)}
          <LangText label="execution_notes" value={doc.execution_notes} onChange={(v) => setDoc("execution_notes", v)} long />
          <LangText label="party_label" value={doc.party_label} onChange={(v) => setDoc("party_label", v)} />
          <T label="kind (curated / auto)" value={E.kind} onChange={(v) => up({ kind: v })} />
          <label className="ad-field"><span>Has partners list</span><select value={E.partners ? "yes" : "no"} onChange={(e) => up({ partners: e.target.value === "yes" })}><option value="no">No</option><option value="yes">Yes</option></select></label>
        </div>
      </section>

      <section className="ad-card">
        <div className="ad-card-head"><h2>Fields <span className="ad-count">{E.fields.length}</span></h2>
          <button className="ad-btn ghost sm" onClick={() => up({ fields: [...E.fields, { id: `field_${E.fields.length + 1}`, label: { en: "New field" }, type: "text", scope: "doc", group: "Case details", required: false }] })}><Plus size={14} /> Add field</button></div>
        <div className="ad-children">
          {E.fields.map((f, i) => (
            <Collapsible key={i} title={`${f.id} — ${f.label?.en || ""}`} sub={`${f.type} · ${f.group || ""}${f.required ? " · required" : ""}`}
              actions={<><button className="ad-icon" onClick={() => up({ fields: move(E.fields, i, -1) })}><ArrowUp size={14} /></button><button className="ad-icon" onClick={() => up({ fields: move(E.fields, i, 1) })}><ArrowDown size={14} /></button><button className="ad-icon" onClick={() => window.confirm("Delete this field?") && up({ fields: E.fields.filter((_, j) => j !== i) })}><Trash2 size={14} /></button></>}>
              <div className="ad-grid">
                <T label="field_id" value={f.id} onChange={(v) => setField(i, { ...f, id: v })} />
                <T label="type (text / textarea / number / money / date / select / percent / partner_select / partner_multi)" value={f.type} onChange={(v) => setField(i, { ...f, type: v })} />
                <T label="scope (doc / partner)" value={f.scope} onChange={(v) => setField(i, { ...f, scope: v })} />
                <T label="group" value={f.group} onChange={(v) => setField(i, { ...f, group: v })} />
                <label className="ad-field"><span>required</span><select value={f.required ? "yes" : "no"} onChange={(e) => setField(i, { ...f, required: e.target.value === "yes" })}><option value="no">No</option><option value="yes">Yes</option></select></label>
                <T label="default" value={f.default} onChange={(v) => setField(i, { ...f, default: v })} />
                <T label="context (words before the blank) / placeholder" value={f.placeholder} onChange={(v) => setField(i, { ...f, placeholder: v })} wide />
                <T label="needed_by (show only when option chosen — option IDs, comma separated)" value={(f.needed_by || []).join(", ")} onChange={(v) => setField(i, { ...f, needed_by: v.split(/\s*,\s*/).filter(Boolean) })} wide />
                <LangText label="label" value={f.label} onChange={(v) => setField(i, { ...f, label: v })} />
                <J label="choices (JSON list)" value={f.choices || []} onChange={(v) => setField(i, { ...f, choices: v })} />
              </div>
            </Collapsible>
          ))}
        </div>
      </section>

      <section className="ad-card">
        <div className="ad-card-head"><h2>Clause slots &amp; options <span className="ad-count">{E.slots.length}</span></h2>
          <button className="ad-btn ghost sm" onClick={() => { const sid = `SLOT${E.slots.length + 1}`; up({ slots: [...E.slots, { id: sid, title: { en: "New clause" }, options: [{ id: `${sid}-A`, label: { en: "Option 1" }, text: { en: "" } }], default: `${sid}-A` }], layout: (E.layout || []).map((b) => (b.t === "clauses" ? { ...b, slots: [...b.slots, sid] } : b)) }); }}><Plus size={14} /> Add clause</button></div>
        <div className="ad-children">
          {E.slots.map((s, i) => (
            <Collapsible key={s.id + i} title={`${clauseOrder.indexOf(s.id) >= 0 ? clauseOrder.indexOf(s.id) + 1 + ". " : ""}${s.title?.en || s.id}`} sub={`${s.id} · ${s.options.length} option(s)`}
              actions={<button className="ad-icon" onClick={() => window.confirm("Delete this clause slot?") && up({ slots: E.slots.filter((_, j) => j !== i), layout: (E.layout || []).map((b) => (b.t === "clauses" ? { ...b, slots: b.slots.filter((x) => x !== s.id) } : b)) })}><Trash2 size={14} /></button>}>
              <div className="ad-grid">
                <T label="slot_id" value={s.id} onChange={(v) => setSlot(i, { ...s, id: v })} />
                <T label="default_option" value={s.default} onChange={(v) => setSlot(i, { ...s, default: v })} />
                <label className="ad-field"><span>can choose several (multi)</span><select value={s.multi ? "yes" : "no"} onChange={(e) => setSlot(i, { ...s, multi: e.target.value === "yes" })}><option value="no">No</option><option value="yes">Yes</option></select></label>
                <label className="ad-field"><span>can_omit</span><select value={s.can_omit ? "yes" : "no"} onChange={(e) => setSlot(i, { ...s, can_omit: e.target.value === "yes" })}><option value="no">No</option><option value="yes">Yes</option></select></label>
                <LangText label="clause_title" value={s.title} onChange={(v) => setSlot(i, { ...s, title: v })} />
                <LangText label="jump_label" value={s.jump} onChange={(v) => setSlot(i, { ...s, jump: v })} />
                <LangText label="help" value={s.help} onChange={(v) => setSlot(i, { ...s, help: v })} long />
                <LangText label="text after the chosen option (suffix)" value={s.suffix} onChange={(v) => setSlot(i, { ...s, suffix: v })} long />
              </div>
              <div className="ad-sub-head">Options <button className="ad-btn ghost sm" onClick={() => setSlot(i, { ...s, options: [...s.options, { id: `${s.id}-${String.fromCharCode(65 + s.options.length)}`, label: { en: `Option ${s.options.length + 1}` }, text: { en: "" } }] })}><Plus size={13} /> Add option</button></div>
              {s.options.map((o, k) => {
                const setO = (no) => setSlot(i, { ...s, options: s.options.map((x, j) => (j === k ? no : x)) });
                return (
                  <Collapsible key={o.id + k} title={`${o.id} — ${o.label?.en || ""}`} sub={[o.risk, o.status].filter(Boolean).join(" · ")}
                    actions={<button className="ad-icon" onClick={() => window.confirm("Delete this option?") && setSlot(i, { ...s, options: s.options.filter((_, j) => j !== k) })}><Trash2 size={14} /></button>}>
                    <div className="ad-grid">
                      <T label="option_id" value={o.id} onChange={(v) => setO({ ...o, id: v })} />
                      <T label="risk" value={o.risk} onChange={(v) => setO({ ...o, risk: v })} />
                      <T label="status" value={o.status} onChange={(v) => setO({ ...o, status: v })} />
                      <T label="source_clause_ids" value={Array.isArray(o.source_clauses) ? o.source_clauses.join(", ") : o.source_clauses} onChange={(v) => setO({ ...o, source_clauses: v.split(/\s*,\s*/).filter(Boolean) })} />
                      <LangText label="dropdown_label" value={o.label} onChange={(v) => setO({ ...o, label: v })} />
                      <LangText label="clause_text ({{field_id}} marks a blank)" value={o.text} onChange={(v) => setO({ ...o, text: v })} long />
                      <T label="practice_note" value={o.note} onChange={(v) => setO({ ...o, note: v })} long />
                      <T label="legal_basis" value={o.basis} onChange={(v) => setO({ ...o, basis: v })} long />
                      <J label="parts (sub-texts used elsewhere in the draft, by language)" value={o.parts || {}} onChange={(v) => setO({ ...o, parts: v })} />
                      <T label="fields_used (comma separated)" value={(o.fields_used || []).join?.(", ") ?? o.fields_used} onChange={(v) => setO({ ...o, fields_used: v.split(/\s*,\s*/).filter(Boolean) })} wide />
                    </div>
                  </Collapsible>
                );
              })}
            </Collapsible>
          ))}
        </div>
      </section>

      <section className="ad-card">
        <div className="ad-card-head"><h2>Fixed parts <span className="ad-count">{Object.keys(E.fixed || {}).length}</span></h2>
          <button className="ad-btn ghost sm" onClick={() => { const k = window.prompt("Name of the new part (e.g. prayer)"); if (k) up({ fixed: { ...(E.fixed || {}), [k]: { en: "" } } }); }}><Plus size={14} /> Add part</button></div>
        <div className="ad-children">
          {Object.entries(E.fixed || {}).map(([k, v]) => (
            <Collapsible key={k} title={k} sub={(v?.en || "").slice(0, 80)} actions={<button className="ad-icon" onClick={() => { if (!window.confirm("Delete this part?")) return; const f = { ...E.fixed }; delete f[k]; up({ fixed: f }); }}><Trash2 size={14} /></button>}>
              <LangText label={`part: ${k}`} value={v} onChange={(nv) => up({ fixed: { ...E.fixed, [k]: nv } })} long />
            </Collapsible>
          ))}
        </div>
      </section>

      <section className="ad-card">
        <div className="ad-card-head"><h2>Checks and layout (advanced)</h2></div>
        <J label="checks (warnings shown with the draft)" value={E.checks || []} onChange={(v) => up({ checks: v })} />
        <J label="layout (order of parts and clauses)" value={E.layout || []} onChange={(v) => up({ layout: v })} />
      </section>

      <div className="ad-savebar">
        {msg && <span className="ad-ok"><Check size={14} /> {msg}</span>}
        <button className="ad-btn" onClick={save} disabled={state === "saving"}>{state === "saving" ? <Loader2 size={15} className="lx-spin" /> : <Save size={15} />} Save Changes</button>
      </div>
    </div>
  );
}
