"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Bell, FileUp, Info, Puzzle } from "lucide-react";
import { STATUSES, isClosedStatus } from "@/lib/efiling/portals";
import { Card, Head } from "@/components/library/ui";
import { efilingApi, fmtDateTime } from "./api";
import { StatusBadge } from "./bits";
import ExtensionSetup from "./ExtensionSetup";
import MappingsPanel from "./MappingsPanel";

const TABS = [
  { key: "filings", label: "Filings" },
  { key: "extension", label: "Extension" },
  { key: "mappings", label: "Portal mappings" },
];

const LEVEL_ICON = { urgent: AlertTriangle, due: Bell, info: Info };

function FilingsTab() {
  const [filings, setFilings] = useState(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("open");

  useEffect(() => {
    efilingApi
      .list()
      .then(setFilings)
      .catch((err) => {
        setError(err.message);
        setFilings([]);
      });
  }, []);

  const attention = useMemo(
    () =>
      (filings || [])
        .flatMap((f) => f.reminders.filter((r) => r.level !== "info" || r.action === "check-status").map((r) => ({ ...r, filing: f })))
        .sort((a, b) => ({ urgent: 0, due: 1, info: 2 })[a.level] - ({ urgent: 0, due: 1, info: 2 })[b.level]),
    [filings]
  );

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (filings || []).filter((f) => {
      if (status === "open" && isClosedStatus(f.status)) return false;
      if (status !== "open" && status !== "all" && f.status !== status) return false;
      if (!needle) return true;
      return [f.matter?.caseNo, f.matter?.parties, f.efilingNo, f.title, f.courtEstablishment].filter(Boolean).some((v) => String(v).toLowerCase().includes(needle));
    });
  }, [filings, q, status]);

  const counts = useMemo(() => {
    const c = {};
    for (const f of filings || []) c[f.status] = (c[f.status] || 0) + 1;
    return c;
  }, [filings]);

  return (
    <div className="lx-grid" style={{ gap: 16 }}>
      {error && <div className="lx-note">{error}</div>}
      <div className="lx-grid ef-stats">
        {[
          ["Being prepared", (counts.draft || 0) + (counts.ready || 0)],
          ["Awaiting scrutiny", (counts.submitted || 0) + (counts.pending_scrutiny || 0) + (counts.refiled || 0) + (counts.in_progress || 0)],
          ["Defective / fee due", (counts.defective || 0) + (counts.deficit_court_fee || 0)],
          ["Registered", counts.registered || 0],
        ].map(([label, n]) => (
          <div key={label} className="lx-card lx-stat">
            <div className="n">{filings ? n : "–"}</div>
            <div className="l">{label}</div>
          </div>
        ))}
      </div>

      <Card title="Needs attention" count={attention.length}>
        {filings === null ? (
          <div className="lx-empty">Loading…</div>
        ) : attention.length === 0 ? (
          <div className="lx-empty">Nothing needs attention.</div>
        ) : (
          <ul className="lx-list">
            {attention.map((r, i) => {
              const Icon = LEVEL_ICON[r.level];
              return (
                <li key={i}>
                  <Link className="lx-row" href={`/cases/${encodeURIComponent(r.filing.matter?.caseNo || "")}/efiling?filing=${r.filing.id}&tab=${r.action === "prepare" || r.action === "file" ? "overview" : "tracking"}`}>
                    <Icon size={16} style={{ color: r.level === "urgent" ? "#b91c1c" : r.level === "due" ? "#b45309" : "#3b5bdb", marginTop: 2 }} />
                    <div>
                      <div className="lx-row-title">{r.filing.matter?.parties || "Matter"}</div>
                      <div className="lx-row-sub">{r.text}</div>
                    </div>
                    <div className="lx-row-meta">
                      <StatusBadge status={r.filing.status} />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card title="All e-filings" count={shown.length}>
        <div className="lx-search">
          <input className="lx-input grow" placeholder="Search matter, parties, e-filing no.…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="lx-select" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="open">Open filings</option>
            <option value="all">All</option>
            {STATUSES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        {filings !== null && shown.length === 0 ? (
          <div className="lx-empty">
            No e-filings here. Start one from a matter: open the matter and click <b>E-Filing</b>.
          </div>
        ) : (
          <>
          <ul className="lx-list ef-cards">
            {shown.map((f) => (
              <li key={f.id}>
                <Link className="ef-card-row" href={`/cases/${encodeURIComponent(f.matter?.caseNo || "")}/efiling?filing=${f.id}`}>
                  <div className="top">
                    <span className="lx-row-title">{f.matter?.parties || "—"}</span>
                    <StatusBadge status={f.status} />
                  </div>
                  <div className="lx-row-sub">
                    {[f.matter?.caseNo, f.title, f.efilingNo].filter(Boolean).join(" · ")}
                    {f.openDefects > 0 && ` · ${f.openDefects} open defect(s)`}
                  </div>
                  <div className="lx-row-sub">Updated {fmtDateTime(f.updatedAt)}</div>
                </Link>
              </li>
            ))}
          </ul>
          <div className="ef-table-wide" style={{ overflowX: "auto" }}>
            <table className="lx-table">
              <thead>
                <tr>
                  <th>Matter</th>
                  <th>Filing</th>
                  <th>Status</th>
                  <th>E-filing no.</th>
                  <th>Last portal check</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((f) => (
                  <tr key={f.id}>
                    <td>
                      <Link className="link" href={`/cases/${encodeURIComponent(f.matter?.caseNo || "")}/efiling?filing=${f.id}`}>
                        {f.matter?.parties || "—"}
                      </Link>
                      <div className="lx-row-sub">{f.matter?.caseNo}</div>
                    </td>
                    <td>
                      {f.title || "—"}
                      <div className="lx-row-sub">{f.courtEstablishment}</div>
                    </td>
                    <td>
                      <StatusBadge status={f.status} />
                      {f.openDefects > 0 && <div className="lx-row-sub">{f.openDefects} open defect(s)</div>}
                    </td>
                    <td className="lx-mono">{f.efilingNo || "—"}</td>
                    <td>{f.lastSyncedAt ? fmtDateTime(f.lastSyncedAt) : "—"}</td>
                    <td>{fmtDateTime(f.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Card>
    </div>
  );
}

export default function EfilingDashboard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = TABS.some((t) => t.key === searchParams.get("tab")) ? searchParams.get("tab") : "filings";
  return (
    <div className="lx-page">
      <Head
        eyebrow="Practice"
        title="E-Filing"
        sub="Prepare filings in Lexifyi, file them on the court portal with the Filing Assistant extension, and track scrutiny, defects and registration here."
      >
        <Link className="lx-btn ghost" href="/efiling?tab=extension">
          <Puzzle size={15} /> Extension setup
        </Link>
        <Link className="lx-btn" href="/cases">
          <FileUp size={15} /> Start from a matter
        </Link>
      </Head>
      <div className="lx-tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            className={`lx-tab${tab === t.key ? " on" : ""}`}
            style={{ background: "none", border: 0, cursor: "pointer" }}
            onClick={() => router.replace(`/efiling?tab=${t.key}`, { scroll: false })}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "filings" && <FilingsTab />}
      {tab === "extension" && <ExtensionSetup />}
      {tab === "mappings" && <MappingsPanel />}
    </div>
  );
}
