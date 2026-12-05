"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Search, Pencil, Trash2, Loader2, RotateCcw, PenLine } from "lucide-react";

export default function EnginesAdmin() {
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const load = () => fetch("/api/admin/engines").then((r) => r.json()).then((j) => (j.data ? setRows(j.data) : setErr(j.error?.message || "Failed"))).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  async function act(id, method, body) {
    await fetch(`/api/admin/engines/${encodeURIComponent(id)}`, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    load();
  }
  async function create() {
    const id = window.prompt("ID for the new engine (e.g. NOTICE-001)");
    if (!id) return;
    const name = window.prompt("Document name (e.g. Legal Notice for Recovery of Money)") || id;
    const r = await fetch("/api/admin/engines", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, name }) });
    const j = await r.json();
    if (!r.ok) { setErr(j.error?.message); return; }
    window.location.href = `/admin/engines/${encodeURIComponent(j.data.id)}`;
  }
  const shown = (rows || []).filter((r) => !q || `${r.id} ${r.name} ${r.family}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="ad-page">
      <div className="ad-head">
        <div><h1>Drafting Engines</h1><p>{rows ? `${rows.filter((r) => !r.deleted).length} engines` : "Loading…"} · document details, fields, clause slots, options and fixed parts in 4 languages</p></div>
        <div className="ad-head-acts"><button className="ad-btn" onClick={create}><Plus size={17} /> New Engine</button></div>
      </div>
      <div className="ad-search"><Search size={17} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search engines…" /></div>
      {err && <div className="ad-alert">{err}</div>}
      {rows === null ? <p className="ad-muted"><Loader2 size={15} className="lx-spin" /> Loading…</p> : (
        <div className="ad-list">
          {shown.map((r) => (
            <div key={r.id} className={`ad-item${r.deleted ? " off" : ""}`}>
              <span className="ad-thumb"><PenLine size={19} /></span>
              <div className="ad-item-main">
                <Link href={`/admin/engines/${encodeURIComponent(r.id)}`} className="ad-item-title">{r.name}</Link>
                <div className="ad-item-sub"><span className="ad-mono">{r.id}</span><span>{r.family}</span><span>{r.fields} fields · {r.slots} clause slots</span>{r.edited && <span>Edited by {r.updatedBy} · {new Date(r.updatedAt).toLocaleDateString("en-IN")}</span>}</div>
              </div>
              <span className="ad-badge">{r.deleted ? "Hidden" : r.kind === "curated" ? "Curated" : "Auto"}</span>
              {r.edited && !r.created && <button className="ad-icon" title="Undo all edits (back to the shipped version)" onClick={() => window.confirm("Undo all admin edits to this engine?") && act(r.id, "PATCH", { restore: true })}><RotateCcw size={17} /></button>}
              {r.deleted ? <button className="ad-btn ghost" onClick={() => act(r.id, "PATCH", { undelete: true })}>Show again</button>
                : <button className="ad-icon" title="Delete (hide from the Drafting Engine)" onClick={() => window.confirm(`Delete ${r.name}?`) && act(r.id, "DELETE")}><Trash2 size={18} /></button>}
              <Link className="ad-btn" href={`/admin/engines/${encodeURIComponent(r.id)}`}><Pencil size={15} /> Edit</Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
