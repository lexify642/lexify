"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PenLine, X, Loader2 } from "lucide-react";
import { editHref, TemplateBody } from "./templateBody";

export { editHref, TemplateBody };

export async function getJson(url) {
  const r = await fetch(url);
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw new Error(j?.error?.message || "Something went wrong.");
  return j;
}

export function TemplatePreviewModal({ id, onClose }) {
  const [t, setT] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!id) return;
    setT(null); setErr("");
    getJson(`/api/template-bank/${encodeURIComponent(id)}`).then((j) => setT(j.data)).catch((e) => setErr(e.message));
  }, [id]);
  if (!id) return null;
  return (
    <div className="tb-modal-back" onClick={onClose} role="presentation">
      <div className="tb-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <header>
          <div><div className="lx-eyebrow">{t?.docType || "Template"}</div><h3>{t?.name || "Loading…"}</h3></div>
          <div style={{ display: "flex", gap: 8 }}>
            <Link className="lx-btn sm" href={editHref(id)}><PenLine size={14} /> Edit in Drafting Engine</Link>
            <button className="lx-btn ghost sm" onClick={onClose} aria-label="Close"><X size={14} /></button>
          </div>
        </header>
        <div className="tb-modal-body">
          {err ? <p className="lx-note">{err}</p> : !t ? <p className="lx-muted"><Loader2 size={15} className="lx-spin" /> Loading…</p> : <TemplateBody template={t} />}
        </div>
      </div>
    </div>
  );
}
