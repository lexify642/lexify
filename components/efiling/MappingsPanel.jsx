"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useCurrentUser } from "@/components/auth/AuthProvider";
import { MANAGER_ROLES } from "@/lib/roles";
import { PAGE_KEYS, PORTALS } from "@/lib/efiling/portals";
import { Card } from "@/components/library/ui";
import { efilingApi, fmtDateTime } from "./api";
import { Field } from "./bits";

const STATUS_TONE = { active: "green", draft: "amber", retired: "" };

export default function MappingsPanel() {
  const user = useCurrentUser();
  const isManager = MANAGER_ROLES.includes(user?.role);
  const [list, setList] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [portal, setPortal] = useState("ecourts");
  const [pageKey, setPageKey] = useState(PAGE_KEYS[0].key);
  const [json, setJson] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setList(await efilingApi.mappings());
    } catch (err) {
      setError(err.message);
      setList([]);
    }
  }, []);
  useEffect(() => {
    let cancelled = false;
    efilingApi
      .mappings()
      .then((l) => !cancelled && setList(l))
      .catch((err) => {
        if (cancelled) return;
        setError(err.message);
        setList([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const grouped = useMemo(() => {
    const g = new Map();
    for (const m of list || []) {
      const k = `${m.portal}::${m.pageKey}`;
      if (!g.has(k)) g.set(k, []);
      g.get(k).push(m);
    }
    return [...g.entries()];
  }, [list]);

  async function save(activate) {
    setError("");
    setNotice("");
    let mapping;
    try {
      mapping = JSON.parse(json);
    } catch {
      setError("That isn't valid JSON.");
      return;
    }
    setBusy(true);
    try {
      const saved = await efilingApi.saveMapping({ portal, pageKey, mapping, notes: notes || null, activate });
      setNotice(`Saved ${saved.pageKey} v${saved.version} as ${saved.status}.`);
      setJson("");
      setNotes("");
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="lx-split">
      <Card title="Portal page mappings" count={list?.length ?? null}>
        <p className="lx-muted" style={{ marginTop: 0, fontSize: 13 }}>
          A mapping tells the extension which Lexifyi field goes into which field on one portal page. Lexifyi ships no guessed selectors for the live portal:
          mappings are taught with the extension&apos;s <b>Teach this page</b> recorder on a real (or dummy) filing, saved here as drafts and switched on by a
          Senior Advocate or Admin. Re-teach a page whenever the portal changes it.
        </p>
        {error && <div className="lx-note" style={{ marginBottom: 10 }}>{error}</div>}
        {notice && <div className="lx-note info" style={{ marginBottom: 10 }}>{notice}</div>}
        {list === null ? (
          <div className="lx-empty">Loading…</div>
        ) : grouped.length === 0 ? (
          <div className="lx-empty">No mappings yet. Teach the first portal page with the extension.</div>
        ) : (
          grouped.map(([k, versions]) => {
            const [p, pk] = k.split("::");
            return (
              <div key={k} style={{ marginBottom: 16 }}>
                <h3 style={{ fontSize: 14, margin: "0 0 6px" }}>
                  {PAGE_KEYS.find((x) => x.key === pk)?.label || pk} <span className="lx-muted" style={{ fontWeight: 400 }}>· {PORTALS[p]?.shortLabel || p}</span>
                </h3>
                <table className="lx-table">
                  <tbody>
                    {versions.map((m) => (
                      <tr key={m.id}>
                        <td style={{ width: 60 }} className="lx-mono">
                          v{m.version}
                        </td>
                        <td style={{ width: 90 }}>
                          <span className={`lx-badge ${STATUS_TONE[m.status]}`}>{m.status}</span>
                        </td>
                        <td>
                          <div className="lx-row-sub" style={{ marginTop: 0 }}>
                            {(m.mapping.fields || []).length} field(s), {(m.mapping.uploads || []).length} upload slot(s)
                            {m.mapping.status ? ", status list" : ""}
                            {m.mapping.defects ? ", defects" : ""} · {m.createdBy} · {fmtDateTime(m.createdAt)}
                          </div>
                          {m.notes && <div className="lx-row-sub">{m.notes}</div>}
                          <details>
                            <summary className="lx-muted" style={{ fontSize: 12, cursor: "pointer" }}>
                              JSON
                            </summary>
                            <pre className="ef-pre">{JSON.stringify(m.mapping, null, 2)}</pre>
                          </details>
                        </td>
                        <td style={{ width: 170, textAlign: "right" }}>
                          {isManager && m.status !== "active" && (
                            <button type="button" className="lx-btn ghost sm" onClick={() => efilingApi.setMappingStatus(m.id, "active").then(load, (e) => setError(e.message))}>
                              Activate
                            </button>
                          )}
                          {isManager && m.status === "active" && (
                            <button type="button" className="lx-btn ghost sm" onClick={() => efilingApi.setMappingStatus(m.id, "retired").then(load, (e) => setError(e.message))}>
                              Retire
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })
        )}
      </Card>

      {isManager ? (
      <Card>
        <details>
          <summary style={{ cursor: "pointer", fontWeight: 600, color: "var(--ink)" }}>Advanced: import a mapping (JSON)</summary>
        <div className="lx-grid" style={{ gap: 10, marginTop: 12 }}>
          <Field label="Portal">
            <select className="lx-select" value={portal} onChange={(e) => setPortal(e.target.value)}>
              {Object.values(PORTALS).map((p) => (
                <option key={p.key} value={p.key}>
                  {p.shortLabel}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Page">
            <select className="lx-select" value={pageKey} onChange={(e) => setPageKey(e.target.value)}>
              {PAGE_KEYS.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Mapping JSON">
            <textarea className="lx-input lx-mono" rows={10} value={json} onChange={(e) => setJson(e.target.value)} placeholder='{"match":{"textIncludes":["Petitioner"]},"fields":[...]}' />
          </Field>
          <Field label="Notes">
            <input className="lx-input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. taught on dummy filing, Dec 2026" />
          </Field>
          <div className="ef-actions">
            <button type="button" className="lx-btn ghost" disabled={busy || !json.trim()} onClick={() => save(false)}>
              Save as draft
            </button>
            <button type="button" className="lx-btn" disabled={busy || !json.trim()} onClick={() => save(true)}>
              Save &amp; activate
            </button>
          </div>
        </div>
        </details>
      </Card>
      ) : (
        <Card title="How mappings are added">
          <p className="lx-muted" style={{ margin: 0, fontSize: 13 }}>
            Use <b>Teach this page</b> in the Filing Assistant extension on a computer. A Senior Advocate or Admin then switches the mapping on here.
          </p>
        </Card>
      )}
    </div>
  );
}
