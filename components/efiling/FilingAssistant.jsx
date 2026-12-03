"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, ExternalLink, FileUp, Plus, Save, Trash2 } from "lucide-react";
import { useCases } from "@/components/cases/CasesContext";
import { useCurrentUser } from "@/components/auth/AuthProvider";
import { MANAGER_ROLES } from "@/lib/roles";
import { PORTAL_OPTIONS, getPortal, docGroupLabel } from "@/lib/efiling/portals";
import { Card, Crumbs, Head } from "@/components/library/ui";
import { efilingApi, fmtDateTime } from "./api";
import { Field, Reminders, StatusBadge } from "./bits";
import PackEditor from "./PackEditor";
import DocumentsEditor from "./DocumentsEditor";
import ChecklistPanel from "./ChecklistPanel";
import TrackingPanel from "./TrackingPanel";
import HowToFile from "./HowToFile";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "details", label: "Filing details" },
  { key: "documents", label: "Documents" },
  { key: "tracking", label: "Tracking" },
  { key: "guide", label: "How to file" },
];

const STEPS = [
  { key: "prepare", label: "1 · Prepare in Lexifyi", statuses: ["draft", "ready"] },
  { key: "file", label: "2 · File on portal", statuses: ["in_progress"] },
  { key: "track", label: "3 · Scrutiny & defects", statuses: ["submitted", "pending_scrutiny", "defective", "deficit_court_fee", "refiled"] },
  { key: "done", label: "4 · Registered → case tracking", statuses: ["registered", "rejected", "withdrawn"] },
];

function StartFiling({ caseNo, onCreated, existing }) {
  const [title, setTitle] = useState(existing ? "" : "Main filing");
  const [portal, setPortal] = useState("ecourts");
  const [filingSide, setFilingSide] = useState("petitioner");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Card title={existing ? "Start another filing for this matter" : "Start e-filing for this matter"}>
      <p className="lx-muted" style={{ marginTop: 0, fontSize: 13 }}>
        Lexifyi copies the parties, court and case details from the matter into a filing pack you can edit. Nothing is sent anywhere until you open the
        portal yourself.
      </p>
      <div className="ef-form">
        <Field label="Name for this filing">
          <input className="lx-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Main suit, IA for injunction" />
        </Field>
        <Field label="Portal">
          <select className="lx-select" value={portal} onChange={(e) => setPortal(e.target.value)}>
            {PORTAL_OPTIONS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="We are filing for">
          <select className="lx-select" value={filingSide} onChange={(e) => setFilingSide(e.target.value)}>
            <option value="petitioner">Petitioner / plaintiff side</option>
            <option value="respondent">Respondent / defendant side</option>
          </select>
        </Field>
      </div>
      <div className="ef-actions" style={{ marginTop: 14 }}>
        <button
          type="button"
          className="lx-btn"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              const created = await efilingApi.create({ caseNo, title: title || null, portal, filingSide });
              onCreated(created.id);
            } catch (err) {
              setError(err.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Plus size={15} /> {busy ? "Starting…" : "Start filing"}
        </button>
        {error && <span className="ef-inline-err">{error}</span>}
      </div>
    </Card>
  );
}

function Overview({ bundle, onBundle, goTo, canDelete, onDeleted }) {
  const { filing, checklist, reminders, documents, defects } = bundle;
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const portal = getPortal(filing.portal);

  async function act(key, fn) {
    setBusy(key);
    setError("");
    try {
      const r = await fn();
      if (r?.filing) onBundle(r);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="lx-split">
      <div className="lx-grid" style={{ gap: 16 }}>
        {error && <div className="lx-note">{error}</div>}
        <Card title="Next steps">
          <Reminders items={reminders} />
          {reminders.length === 0 && <p className="lx-muted" style={{ marginTop: 0 }}>Nothing waiting on you right now.</p>}
          <div className="ef-actions" style={{ marginTop: 8 }}>
            {filing.status === "draft" && (
              <button type="button" className="lx-btn" disabled={!checklist.ready || busy === "ready"} onClick={() => act("ready", () => efilingApi.setStatus(filing.id, { status: "ready" }))}>
                <CheckCircle2 size={15} /> Mark ready to file
              </button>
            )}
            {filing.status === "ready" && (
              <button type="button" className="lx-btn ghost" disabled={busy === "draft"} onClick={() => act("draft", () => efilingApi.setStatus(filing.id, { status: "draft", note: "Back to preparation" }))}>
                Back to draft
              </button>
            )}
            {portal.origin && ["draft", "ready", "in_progress", "defective", "deficit_court_fee"].includes(filing.status) && (
              <a className="lx-btn ghost" href={portal.origin} target="_blank" rel="noreferrer">
                <ExternalLink size={15} /> Open {portal.shortLabel}
              </a>
            )}
            <button type="button" className="lx-btn ghost" onClick={() => goTo("guide")}>
              How to file
            </button>
          </div>
          {filing.status === "draft" && !checklist.ready && (
            <p className="lx-muted" style={{ fontSize: 12.5, marginBottom: 0 }}>
              Clear the checklist errors to mark this ready. You can still open the portal at any time.
            </p>
          )}
        </Card>
        <ChecklistPanel checklist={checklist} onGoTo={goTo} />
      </div>
      <div className="lx-grid" style={{ gap: 16 }}>
        <Card title="This filing">
          <dl className="lx-kv">
            <dt>Status</dt>
            <dd>
              <StatusBadge status={filing.status} />
            </dd>
            <dt>Portal</dt>
            <dd>{portal.shortLabel}</dd>
            <dt>Court</dt>
            <dd>{filing.pack.court.establishment || "—"}</dd>
            <dt>Case type</dt>
            <dd>{filing.pack.case.caseType || "—"}</dd>
            <dt>Parties</dt>
            <dd>
              {filing.pack.petitioners.length} petitioner(s), {filing.pack.respondents.length} respondent(s)
            </dd>
            <dt>Documents</dt>
            <dd>
              {documents.length} in pack
              {documents.length > 0 && (
                <div className="lx-row-sub">{[...new Set(documents.map((d) => docGroupLabel(d.docGroup)))].join(" · ")}</div>
              )}
            </dd>
            <dt>Open defects</dt>
            <dd>{defects.filter((d) => d.status === "open").length}</dd>
            <dt>E-filing no.</dt>
            <dd className="lx-mono">{filing.efilingNo || "—"}</dd>
            <dt>Updated</dt>
            <dd>{fmtDateTime(filing.updatedAt)}</dd>
          </dl>
        </Card>
        {canDelete && (
          <Card>
            <button
              type="button"
              className="lx-btn ghost sm"
              disabled={busy === "delete"}
              onClick={async () => {
                if (!window.confirm("Delete this e-filing record? The documents stay in the Document Library.")) return;
                setBusy("delete");
                try {
                  await efilingApi.remove(filing.id);
                  onDeleted();
                } catch (err) {
                  setError(err.message);
                  setBusy("");
                }
              }}
            >
              <Trash2 size={14} /> Delete filing record
            </button>
          </Card>
        )}
      </div>
    </div>
  );
}

function DetailsTab({ bundle, onBundle }) {
  const [pack, setPack] = useState(bundle.filing.pack);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const locked = ["registered", "rejected", "withdrawn"].includes(bundle.filing.status);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  return (
    <>
      <PackEditor
        pack={pack}
        disabled={locked}
        onChange={(p) => {
          setPack(p);
          setDirty(true);
        }}
      />
      {!locked && (
        <div className="ef-savebar">
          {error && <span className="ef-inline-err">{error}</span>}
          {dirty && <span className="lx-muted" style={{ fontSize: 13 }}>Unsaved changes</span>}
          <button
            type="button"
            className="lx-btn"
            disabled={!dirty || saving}
            onClick={async () => {
              setSaving(true);
              setError("");
              try {
                const b = await efilingApi.update(bundle.filing.id, { pack });
                onBundle(b);
                setPack(b.filing.pack);
                setDirty(false);
              } catch (err) {
                setError(err.message);
              } finally {
                setSaving(false);
              }
            }}
          >
            <Save size={15} /> {saving ? "Saving…" : "Save filing details"}
          </button>
        </div>
      )}
    </>
  );
}

export default function FilingAssistant({ caseNo }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { cases, loading: casesLoading } = useCases();
  const user = useCurrentUser();
  const matter = useMemo(() => cases.find((c) => c.no === caseNo) || null, [cases, caseNo]);

  const [filings, setFilings] = useState(null);
  const [listError, setListError] = useState("");
  const [loadedBundle, setBundle] = useState(null);
  const [bundleError, setBundleError] = useState("");
  const [adding, setAdding] = useState(false);

  const selectedId = searchParams.get("filing") || filings?.[0]?.id || null;
  const tab = TABS.some((t) => t.key === searchParams.get("tab")) ? searchParams.get("tab") : "overview";

  const setQuery = useCallback(
    (patch) => {
      const sp = new URLSearchParams(searchParams.toString());
      Object.entries(patch).forEach(([k, v]) => (v ? sp.set(k, v) : sp.delete(k)));
      router.replace(`/cases/${encodeURIComponent(caseNo)}/efiling?${sp.toString()}`, { scroll: false });
    },
    [router, searchParams, caseNo]
  );

  // Event handlers call this; the initial load happens in the effect below.
  const loadList = useCallback(async () => {
    try {
      setListError("");
      setFilings(await efilingApi.list({ caseNo }));
    } catch (err) {
      setListError(err.message);
      setFilings([]);
    }
  }, [caseNo]);

  useEffect(() => {
    let cancelled = false;
    efilingApi
      .list({ caseNo })
      .then((list) => {
        if (!cancelled) setFilings(list);
      })
      .catch((err) => {
        if (cancelled) return;
        setListError(err.message);
        setFilings([]);
      });
    return () => {
      cancelled = true;
    };
  }, [caseNo]);

  useEffect(() => {
    if (!selectedId) return undefined;
    let cancelled = false;
    efilingApi
      .get(selectedId)
      .then((b) => {
        if (cancelled) return;
        setBundleError("");
        setBundle(b);
      })
      .catch((err) => !cancelled && setBundleError(err.message));
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const onBundle = useCallback(
    (b) => {
      setBundle(b);
      setFilings((list) =>
        (list || []).map((f) =>
          f.id === b.filing.id ? { ...f, status: b.filing.status, statusLabel: b.filing.statusLabel, efilingNo: b.filing.efilingNo, title: b.filing.title } : f
        )
      );
    },
    []
  );

  const bundle = loadedBundle && loadedBundle.filing.id === selectedId ? loadedBundle : null;
  const canDelete = MANAGER_ROLES.includes(user?.role);
  const docsKey = bundle ? `${bundle.filing.id}:${bundle.documents.map((d) => `${d.id}${d.attachState}${d.defectId || ""}`).join(",")}` : "none";
  const step = bundle ? STEPS.findIndex((s) => s.statuses.includes(bundle.filing.status)) : 0;

  return (
    <div className="lx-page">
      <Crumbs
        items={[
          { label: "Matters", href: "/cases" },
          { label: matter?.parties || caseNo, href: `/cases/${encodeURIComponent(caseNo)}` },
          { label: "E-filing" },
        ]}
      />
      <Head
        eyebrow="Filing Assistant"
        title={matter ? matter.parties : casesLoading ? "Loading…" : `Matter ${caseNo}`}
        sub={matter ? [matter.number, matter.court, matter.city].filter(Boolean).join(" · ") : null}
      >
        {filings && filings.length > 0 && (
          <>
            <select className="lx-select" value={selectedId || ""} onChange={(e) => setQuery({ filing: e.target.value, tab: "overview" })} aria-label="Choose filing">
              {filings.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.title || "Filing"} · {f.statusLabel}
                </option>
              ))}
            </select>
            <button type="button" className="lx-btn ghost" onClick={() => setAdding((v) => !v)}>
              <Plus size={15} /> New filing
            </button>
          </>
        )}
        <Link className="lx-btn ghost" href="/efiling">
          <FileUp size={15} /> All e-filings
        </Link>
      </Head>

      {listError && <div className="lx-note" style={{ marginBottom: 16 }}>{listError}</div>}
      {filings === null && <div className="lx-empty">Loading…</div>}

      {filings && (filings.length === 0 || adding) && (
        <div style={{ marginBottom: 16 }}>
          <StartFiling
            caseNo={caseNo}
            existing={filings.length > 0}
            onCreated={async (id) => {
              setAdding(false);
              await loadList();
              setQuery({ filing: id, tab: "details" });
            }}
          />
        </div>
      )}

      {bundleError && <div className="lx-note">{bundleError}</div>}

      {bundle && (
        <>
          <ol className="ef-steps" aria-label="Filing progress">
            {STEPS.map((s, i) => (
              <li key={s.key} className={i === step ? "on" : i < step ? "done" : ""}>
                {s.label}
              </li>
            ))}
          </ol>
          <div className="lx-tabs" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                className={`lx-tab${tab === t.key ? " on" : ""}`}
                onClick={() => setQuery({ tab: t.key })}
                style={{ background: "none", border: 0, cursor: "pointer" }}
              >
                {t.label}
                {t.key === "overview" && bundle.checklist.errors > 0 && <span className="lx-badge red" style={{ marginLeft: 6 }}>{bundle.checklist.errors}</span>}
                {t.key === "tracking" && bundle.defects.some((d) => d.status === "open") && <span className="lx-badge red" style={{ marginLeft: 6 }}>!</span>}
              </button>
            ))}
          </div>

          {tab === "overview" && (
            <Overview
              bundle={bundle}
              onBundle={onBundle}
              goTo={(t) => setQuery({ tab: t })}
              canDelete={canDelete}
              onDeleted={async () => {
                setBundle(null);
                await loadList();
                setQuery({ filing: null, tab: null });
              }}
            />
          )}
          {tab === "details" && <DetailsTab key={bundle.filing.id} bundle={bundle} onBundle={onBundle} />}
          {tab === "documents" && (
            <DocumentsEditor
              key={docsKey}
              filingId={bundle.filing.id}
              caseNo={caseNo}
              documents={bundle.documents}
              defects={bundle.defects}
              portal={bundle.filing.portal}
              onSaved={onBundle}
            />
          )}
          {tab === "tracking" && <TrackingPanel key={bundle.filing.id} bundle={bundle} caseNo={caseNo} onBundle={onBundle} />}
          {tab === "guide" && <HowToFile filing={bundle.filing} />}
        </>
      )}
    </div>
  );
}
