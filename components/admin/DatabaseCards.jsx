"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Database, Search, ArrowUpRight, Loader2 } from "lucide-react";

const NICE = {
  lx_acts: "Bare Acts", lx_sections: "Sections", lx_section_events: "Amendment history", lx_correspondence: "IPC→BNS correspondence", lx_judges: "Judges",
  lx_judgments: "Judgments", lx_terms: "Law Dictionary", lx_offences: "Element Library — offences", lx_ingredients: "Element Library — ingredients",
  lx_defences: "Element Library — defences", lx_presumptions: "Presumptions", lx_templates: "Template Bank", lx_clauses: "Clause Bank", lx_fee_bands: "Court-fee slabs",
  lx_limitation: "Limitation periods", legal_draft_categories: "Template Bank formats", legal_draft_subtypes: "Template Bank sub-formats", matters: "Matters",
  clients: "Clients", tasks: "Tasks", appointments: "Calendar", attachments: "Documents", matter_records: "Matter briefcase records", drafts: "Drafts", profiles: "Users",
};

// Every table in Supabase as a card — click to add, edit, delete or upload data.
export default function DatabaseCards() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    fetch("/api/admin/db").then((r) => r.json()).then((j) => (j.data ? setData(j.data) : setErr(j.error?.message || "Could not load."))).catch((e) => setErr(e.message));
  }, []);
  const tables = useMemo(() => (data?.tables || []).filter((t) => !q || t.name.includes(q.toLowerCase()) || (NICE[t.name] || "").toLowerCase().includes(q.toLowerCase())), [data, q]);
  return (
    <section className="dbc">
      <div className="dbc-head">
        <div><h2 className="section-title"><Database size={18} /> Database</h2><p className="page-subtitle">All data on the website, table by table. Add, edit or delete rows with cards, or upload / download Excel sheets.</p></div>
        <div className="dm-search"><Search size={15} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a table…" /></div>
      </div>
      {err && <div className="lx-note">{err}</div>}
      {!data && !err && <p className="lx-muted"><Loader2 size={14} className="lx-spin" /> Reading the database…</p>}
      {data && data.groups.map((g) => {
        const list = tables.filter((t) => t.group === g.key);
        if (!list.length) return null;
        return (
          <div key={g.key} className="dbc-group">
            <div className="fc-group-head">{g.label}</div>
            <div className="dbc-grid">
              {list.map((t) => (
                <Link key={t.name} href={`/admin/data/${encodeURIComponent(t.name)}`} className="dbc-card">
                  <b>{NICE[t.name] || t.name.replace(/_/g, " ")}</b>
                  <span className="lx-mono">{t.name}</span>
                  <span className="dbc-n">{t.approxRows.toLocaleString("en-IN")} rows · {t.columns.length} cols</span>
                  <ArrowUpRight size={14} className="go" />
                </Link>
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}
