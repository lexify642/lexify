"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Save, Trash2, Plus, ChevronDown, ChevronRight, Upload, Loader2, Search, Check, X } from "lucide-react";
import { FEATURES, allFields, getVal, setVal } from "@/lib/adminFeatures";
import FeatureExcelImport from "./FeatureExcelImport";

async function api(url, opts) {
  const r = await fetch(url, opts);
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw new Error(j?.error?.message || "Request failed.");
  return j;
}
const asText = (v) => (v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
const send = (method, table, body) => api(`/api/admin/db/${table}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

function Field({ f, row, onChange }) {
  const v = asText(getVal(row, f));
  const long = f.type === "long" || v.length > 90;
  return (
    <label className={`ad-field${long ? " wide" : ""}`}>
      <span>{f.label}</span>
      {long ? <textarea rows={Math.min(14, Math.max(3, Math.ceil(v.length / 110) + (v.split("\n").length > 1 ? v.split("\n").length : 0)))} value={v} onChange={(e) => onChange(setVal(row, f, e.target.value))} />
        : <input type={f.type === "number" ? "text" : f.type === "date" ? "date" : "text"} inputMode={f.type === "number" ? "decimal" : undefined} value={v} onChange={(e) => onChange(setVal(row, f, e.target.value))} />}
    </label>
  );
}

// Keys in row.extra that no field covers (extra columns that came with an Excel sheet).
function ExtraFields({ fields, row, onChange }) {
  const known = new Set(fields.filter((f) => f.extra).map((f) => f.key));
  const keys = Object.keys(row.extra || {}).filter((k) => !known.has(k));
  const [nk, setNk] = useState("");
  return (
    <div className="ad-extra">
      {keys.map((k) => (
        <label key={k} className="ad-field wide">
          <span>{k.replace(/_/g, " ")} <button type="button" className="ad-x" onClick={() => { const e = { ...row.extra }; delete e[k]; onChange({ ...row, extra: e }); }} title="Remove this field"><X size={12} /></button></span>
          <textarea rows={2} value={asText(row.extra[k])} onChange={(e) => onChange({ ...row, extra: { ...row.extra, [k]: e.target.value } })} />
        </label>
      ))}
      <div className="ad-extra-add"><input value={nk} onChange={(e) => setNk(e.target.value)} placeholder="Add another field (name)" /><button type="button" className="ad-btn ghost sm" disabled={!nk.trim()} onClick={() => { onChange({ ...row, extra: { ...(row.extra || {}), [nk.trim()]: "" } }); setNk(""); }}><Plus size={13} /> Add field</button></div>
    </div>
  );
}

function ChildList({ cfg, parent, items, setItems, dirty, setDirty }) {
  const [open, setOpen] = useState(null);
  const [q, setQ] = useState("");
  const [importing, setImporting] = useState(false);
  const [limit, setLimit] = useState(60);
  const list = useMemo(() => items.map((r, i) => ({ r, i })).filter(({ r }) => !q || JSON.stringify(r).toLowerCase().includes(q.toLowerCase())), [items, q]);
  const keyOf = (r, i) => r.__new || r[cfg.pk] || i;
  async function remove(r, i) {
    if (!window.confirm("Delete this item?")) return;
    if (!r.__new) {
      try { await send("DELETE", cfg.table, { pks: [{ [cfg.pk]: r[cfg.pk] }] }); } catch (e) { alert(e.message); return; }
    }
    setItems(items.filter((_, j) => j !== i));
  }
  return (
    <section className="ad-card">
      <div className="ad-card-head">
        <h2>{cfg.label} <span className="ad-count">{items.length}</span></h2>
        <div className="ad-head-acts">
          {items.length > 8 && <div className="ad-search sm"><Search size={14} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter…" /></div>}
          {!parent.__isNew && <button className="ad-btn ghost sm" onClick={() => setImporting(true)}><Upload size={14} /> Upload Excel</button>}
          <button className="ad-btn ghost sm" onClick={() => { const nr = { __new: `n${Date.now()}`, [cfg.fk]: parent[cfg.fk], extra: {} }; setItems([...items, nr]); setOpen(nr.__new); setDirty(new Set([...dirty, nr.__new])); }}><Plus size={14} /> Add</button>
        </div>
      </div>
      {!items.length && <p className="ad-muted">None yet. Add one, or upload an Excel sheet.</p>}
      <div className="ad-children">
        {list.slice(0, limit).map(({ r, i }) => {
          const k = keyOf(r, i);
          const isOpen = open === k;
          return (
            <div key={k} className={`ad-child${isOpen ? " open" : ""}${dirty.has(k) ? " dirty" : ""}`}>
              <button type="button" className="ad-child-head" onClick={() => setOpen(isOpen ? null : k)}>
                {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                <span className="t">{cfg.title(r) || "(new)"}</span>
                {cfg.sub && <span className="s">{cfg.sub(r)}</span>}
                {dirty.has(k) && <span className="ad-badge warn">unsaved</span>}
              </button>
              {isOpen && (
                <div className="ad-child-body">
                  <div className="ad-grid">{cfg.fields.map((f) => <Field key={f.key} f={f} row={r} onChange={(nr) => { setItems(items.map((x, j) => (j === i ? nr : x))); setDirty(new Set([...dirty, k])); }} />)}</div>
                  <ExtraFields fields={cfg.fields} row={r} onChange={(nr) => { setItems(items.map((x, j) => (j === i ? nr : x))); setDirty(new Set([...dirty, k])); }} />
                  <div className="ad-child-acts"><button className="ad-icon" onClick={() => remove(r, i)} title="Delete"><Trash2 size={16} /> Delete</button></div>
                </div>
              )}
            </div>
          );
        })}
        {list.length > limit && <button className="ad-btn ghost sm" onClick={() => setLimit(limit + 100)}>Show more ({list.length - limit} more)</button>}
      </div>
      {importing && <FeatureExcelImport target={cfg} parent={parent} onClose={() => setImporting(false)} onDone={() => { setImporting(false); window.location.reload(); }} />}
    </section>
  );
}

// Edit page for one item, with every Excel column as a field, and its child lists (sections, ingredients…).
export default function FeatureEdit({ featureKey, id }) {
  const f = FEATURES[featureKey];
  const router = useRouter();
  const isNew = id === "new";
  const fields = allFields(f);
  const [row, setRow] = useState(isNew ? { extra: {}, __isNew: true } : null);
  const [orig, setOrig] = useState(null);
  const [kids, setKids] = useState({});
  const [dirtyKids, setDirtyKids] = useState({});
  const [state, setState] = useState(isNew ? "ready" : "loading");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try {
      const j = await api(`/api/admin/db/${f.table}?f.${f.pk}=${encodeURIComponent(id)}&per=1`);
      const r = j.data.rows[0];
      if (!r) { setErr("Not found."); setState("ready"); return; }
      setRow({ ...r, extra: r.extra || {} }); setOrig(r);
      const k = {};
      for (const c of f.children || []) {
        const cj = await api(`/api/admin/db/${c.table}?f.${c.fk}=${encodeURIComponent(r[c.fk])}&per=1000&sort=${c.order}`);
        k[c.key] = cj.data.rows.map((x) => ({ ...x, extra: x.extra || {} }));
      }
      setKids(k); setDirtyKids({}); setState("ready");
    } catch (e) { setErr(e.message); setState("ready"); }
  }, [f, id]);
  useEffect(() => { if (!isNew) load(); }, [isNew, load]);

  async function save() {
    setState("saving"); setErr("");
    try {
      const { __isNew, ...clean } = row;
      if (isNew) {
        if (!clean[f.pk]) throw new Error(`Fill in “${fields.find((x) => x.col === f.pk)?.label || f.pk}”.`);
        await send("POST", f.table, { rows: [clean], mode: "insert" });
        router.replace(`/admin/c/${f.key}/${encodeURIComponent(clean[f.pk])}`);
        return;
      }
      const changed = Object.fromEntries(Object.entries(clean).filter(([k, v]) => k !== f.pk && asText(v) !== asText(orig[k])));
      if (Object.keys(changed).length) await send("PATCH", f.table, { pk: { [f.pk]: row[f.pk] }, values: changed });
      for (const c of f.children || []) {
        const d = dirtyKids[c.key] || new Set();
        for (const r of kids[c.key] || []) {
          const key = r.__new || r[c.pk];
          if (!d.has(key)) continue;
          const { __new, ...vals } = r;
          if (__new) {
            if (c.newId && !vals[c.pk]) vals[c.pk] = c.newId(row, vals);
            await send("POST", c.table, { rows: [{ ...vals, [c.fk]: row[c.fk] }], mode: "insert" });
          } else {
            const { [c.pk]: pkv, ...rest } = vals;
            await send("PATCH", c.table, { pk: { [c.pk]: pkv }, values: rest });
          }
        }
      }
      setMsg("All changes saved."); setTimeout(() => setMsg(""), 3000);
      await load();
    } catch (e) { setErr(e.message); setState("ready"); }
  }
  async function del() {
    if (!window.confirm(`Delete this ${f.singular.toLowerCase()}${f.children ? " and everything under it" : ""}? This cannot be undone.`)) return;
    try {
      for (const c of f.children || []) {
        const ids = (kids[c.key] || []).filter((r) => !r.__new).map((r) => ({ [c.pk]: r[c.pk] }));
        for (let i = 0; i < ids.length; i += 900) await send("DELETE", c.table, { pks: ids.slice(i, i + 900) });
      }
      await send("DELETE", f.table, { pks: [{ [f.pk]: row[f.pk] }] });
      router.replace(`/admin/c/${f.key}`);
    } catch (e) { setErr(e.message); }
  }

  if (state === "loading") return <div className="ad-page"><p className="ad-muted"><Loader2 size={15} className="lx-spin" /> Loading…</p></div>;
  if (!row) return <div className="ad-page"><div className="ad-alert">{err}</div><Link href={`/admin/c/${f.key}`} className="ad-btn ghost">Back</Link></div>;
  const dirtyCount = Object.values(dirtyKids).reduce((a, s) => a + s.size, 0) + (orig ? Object.keys(row).filter((k) => k !== "__isNew" && asText(row[k]) !== asText(orig[k])).length : 0);

  return (
    <div className="ad-page ad-edit">
      <Link href={`/admin/c/${f.key}`} className="ad-back"><ArrowLeft size={14} /> Back to {f.label}</Link>
      <div className="ad-head">
        <div><h1>{isNew ? `New ${f.singular}` : `Edit ${f.singular}`}</h1><p className="ad-mono">{isNew ? "" : row[f.pk]}</p></div>
        {!isNew && <button className="ad-btn danger ghost" onClick={del}><Trash2 size={15} /> Delete</button>}
      </div>
      {err && <div className="ad-alert">{err}</div>}

      {f.sections.map((s) => (
        <section key={s.title} className="ad-card">
          <div className="ad-card-head"><h2>{s.title}</h2></div>
          <div className="ad-grid">{s.fields.map((fd) => <Field key={fd.key} f={fd} row={row} onChange={setRow} />)}</div>
        </section>
      ))}
      <section className="ad-card">
        <div className="ad-card-head"><h2>Other information from Excel</h2></div>
        <ExtraFields fields={fields} row={row} onChange={setRow} />
      </section>

      {!isNew && (f.children || []).map((c) => (
        <ChildList key={c.key} cfg={c} parent={row} items={kids[c.key] || []}
          setItems={(v) => setKids((k) => ({ ...k, [c.key]: v }))}
          dirty={dirtyKids[c.key] || new Set()} setDirty={(s) => setDirtyKids((d) => ({ ...d, [c.key]: s }))} />
      ))}

      <div className="ad-savebar">
        {msg && <span className="ad-ok"><Check size={14} /> {msg}</span>}
        {!isNew && dirtyCount > 0 && <span className="ad-muted">{dirtyCount} unsaved change(s)</span>}
        <button className="ad-btn" onClick={save} disabled={state === "saving"}>{state === "saving" ? <Loader2 size={15} className="lx-spin" /> : <Save size={15} />} {isNew ? `Create ${f.singular}` : "Save Changes"}</button>
      </div>
    </div>
  );
}
