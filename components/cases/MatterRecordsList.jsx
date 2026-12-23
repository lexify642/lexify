"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Trash2, Sparkles, LandPlot, Scale, FileText } from "lucide-react";
import { listRecords, deleteRecord } from "@/lib/matterRecords.client";

// Where each kind of saved research opens again.
const RESEARCH_PAGES = {
  ask: ["/library/ask", "?"],
  "arbitration-deadlines": ["/library/arbitration?tab=deadlines", "&"],
  "document-review": ["/drafting/check", "?"],
};
const META = {
  intelligence: { icon: Sparkles, label: "Case Intelligence", href: (no) => `/intelligence?case=${encodeURIComponent(no)}` },
  title_search: { icon: LandPlot, label: "Title search", href: (no) => `/title-search?case=${encodeURIComponent(no)}` },
  court_fee: { icon: Scale, label: "Court fee", href: (no) => `/library/fees?case=${encodeURIComponent(no)}` },
  research: { icon: FileText, label: "Research note", href: (no, r) => { const [path, sep] = RESEARCH_PAGES[r.data?.type] || []; return path ? `${path}${sep}case=${encodeURIComponent(no)}&record=${encodeURIComponent(r.id)}` : "/library"; } },
  note: { icon: FileText, label: "Note", href: () => "#" },
};

// Saved work from the other features, kept inside the matter.
export default function MatterRecordsList({ caseNo }) {
  const [rows, setRows] = useState(null);
  useEffect(() => { listRecords(caseNo).then((r) => setRows(r.filter((x) => META[x.kind]))).catch(() => setRows([])); }, [caseNo]);
  if (rows === null) return <p className="lx-muted">Loading…</p>;
  if (!rows.length) return <div className="hc-empty">Nothing saved yet. Use “Save to matter” in Ask, Arbitration, Document Review, Case Intelligence, Title Search or Court Fee.</div>;
  return (
    <div className="mr-list">
      {rows.map((r) => {
        const m = META[r.kind];
        return (
          <div key={r.id} className="mr-row">
            <span className="ic"><m.icon size={16} /></span>
            <div className="mr-main"><b>{r.title || m.label}</b><span>{m.label} · {new Date(r.updated_at).toLocaleString("en-IN")} · {r.created_by_name || ""}</span></div>
            <Link className="lx-btn ghost sm" href={m.href(caseNo, r)}>Open</Link>
            <button className="lx-btn ghost sm" aria-label="Delete" onClick={async () => { if (window.confirm("Delete this saved record from the matter?")) { await deleteRecord(r.id); setRows((x) => x.filter((y) => y.id !== r.id)); } }}><Trash2 size={13} /></button>
          </div>
        );
      })}
    </div>
  );
}
