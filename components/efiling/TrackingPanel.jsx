"use client";

import { useRef, useState } from "react";
import { BellPlus, CheckCircle2, ExternalLink, FileUp, Gavel, RotateCcw, Save } from "lucide-react";
import Link from "next/link";
import { useAttachments } from "@/components/chat/AttachmentsContext";
import { STATUSES } from "@/lib/efiling/portals";
import { Card } from "@/components/library/ui";
import { efilingApi, fmtDate, fmtDateTime, todayIso } from "./api";
import { Field, Reminders, StatusBadge } from "./bits";

function useAction(onBundle) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function run(key, fn, success) {
    setBusy(key);
    setError("");
    setNotice("");
    try {
      const result = await fn();
      if (result && result.filing) onBundle(result);
      if (success) setNotice(typeof success === "function" ? success(result) : success);
      return result;
    } catch (err) {
      setError(err.message || "Something went wrong.");
      return null;
    } finally {
      setBusy("");
    }
  }
  return { busy, error, notice, run, setError };
}

function ReminderButton({ filingId, defaultText, defaultDate }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(defaultText);
  const [date, setDate] = useState(defaultDate || todayIso(2));
  const [state, setState] = useState("");
  if (!open) {
    return (
      <button
        type="button"
        className="lx-btn ghost sm"
        onClick={() => {
          setText(defaultText);
          setDate(defaultDate || todayIso(2));
          setOpen(true);
          setState("");
        }}
      >
        <BellPlus size={14} /> Add reminder to case diary
      </button>
    );
  }
  return (
    <div className="ef-actions" style={{ marginTop: 8 }}>
      <input className="lx-input grow" value={text} onChange={(e) => setText(e.target.value)} aria-label="Reminder text" />
      <input className="lx-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Reminder date" />
      <button
        type="button"
        className="lx-btn sm"
        disabled={state === "saving" || !text.trim() || !date}
        onClick={async () => {
          setState("saving");
          try {
            await efilingApi.addReminder(filingId, { text: text.trim(), dueDate: date });
            setState("saved");
            setOpen(false);
          } catch (err) {
            setState(err.message || "Failed");
          }
        }}
      >
        Save
      </button>
      <button type="button" className="lx-btn ghost sm" onClick={() => setOpen(false)}>
        Cancel
      </button>
      {state && state !== "saving" && state !== "saved" && <span className="ef-inline-err">{state}</span>}
    </div>
  );
}

export default function TrackingPanel({ bundle, caseNo, onBundle }) {
  const { filing, defects, events, reminders, ack } = bundle;
  const { addAttachment } = useAttachments();
  const { busy, error, notice, run } = useAction(onBundle);

  const [efilingNo, setEfilingNo] = useState(filing.efilingNo);
  const [status, setStatus] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [portalLabel, setPortalLabel] = useState("");
  const [newDefects, setNewDefects] = useState("");
  const [defectDue, setDefectDue] = useState(filing.defectDueDate || "");
  const [feeAmount, setFeeAmount] = useState(filing.deficitFeeAmount ?? "");
  const [feeDue, setFeeDue] = useState(filing.deficitFeeDue || "");
  const [cnr, setCnr] = useState(filing.cnr);
  const [regNo, setRegNo] = useState(filing.registrationNo);
  const [regOn, setRegOn] = useState(filing.registeredOn || "");
  const [updateMatter, setUpdateMatter] = useState(true);
  const ackRef = useRef(null);

  const closed = ["registered", "rejected", "withdrawn"].includes(filing.status);
  const openDefects = defects.filter((d) => d.status === "open");

  async function uploadAck(file) {
    if (!file) return;
    await run(
      "ack",
      async () => {
        const created = await addAttachment(file, {
          linkedCaseNo: caseNo,
          category: "E-filing acknowledgement",
          tags: ["efiling", "acknowledgement"],
          description: filing.efilingNo ? `Acknowledgement for e-filing no. ${filing.efilingNo}` : "E-filing acknowledgement",
        });
        return efilingApi.setAck(filing.id, created.id);
      },
      "Acknowledgement saved to the matter's documents."
    );
    if (ackRef.current) ackRef.current.value = "";
  }

  return (
    <div className="lx-split">
      <div className="lx-grid" style={{ gap: 16 }}>
        {(error || notice) && <div className={`lx-note${notice && !error ? " info" : ""}`}>{error || notice}</div>}

        <Card title="Where this filing stands">
          <dl className="lx-kv">
            <dt>Status</dt>
            <dd>
              <StatusBadge status={filing.status} />
              {filing.portalStatusLabel && <span className="lx-muted" style={{ marginLeft: 8, fontSize: 12.5 }}>Portal says “{filing.portalStatusLabel}”</span>}
            </dd>
            <dt>E-filing no.</dt>
            <dd className="lx-mono">{filing.efilingNo || "—"}</dd>
            <dt>Submitted</dt>
            <dd>{fmtDateTime(filing.submittedAt)}</dd>
            <dt>Last portal check</dt>
            <dd>{filing.lastSyncedAt ? fmtDateTime(filing.lastSyncedAt) : "Never — open the portal's filing list with the extension"}</dd>
            {filing.cnr && (
              <>
                <dt>CNR</dt>
                <dd className="lx-mono">{filing.cnr}</dd>
              </>
            )}
          </dl>
          <div style={{ marginTop: 14 }}>
            <Reminders items={reminders} />
          </div>
          <p className="lx-muted" style={{ fontSize: 12.5, marginBottom: 0 }}>
            Lexifyi can&apos;t log in to the court portal by itself. Status updates arrive when you (or a colleague) open the portal&apos;s filing list with the
            Filing Assistant extension, or when you record them below.
          </p>
        </Card>

        <Card title="E-filing number">
          <div className="ef-actions">
            <input
              className="lx-input grow lx-mono"
              value={efilingNo}
              onChange={(e) => setEfilingNo(e.target.value)}
              placeholder="From the portal's acknowledgement"
              aria-label="E-filing number"
            />
            <button
              type="button"
              className="lx-btn"
              disabled={busy === "no" || efilingNo.trim() === filing.efilingNo}
              onClick={() =>
                run("no", () => efilingApi.update(filing.id, { efilingNo: efilingNo.trim() }), (r) =>
                  r?.matterChanged?.length ? `Saved. Also filled on the matter: ${r.matterChanged.join(", ")}.` : "Saved."
                )
              }
            >
              <Save size={15} /> Save
            </button>
          </div>
        </Card>

        <Card title="Acknowledgement">
          {ack ? (
            <p style={{ margin: "0 0 10px" }}>
              <CheckCircle2 size={15} style={{ color: "#059669", verticalAlign: "-3px" }} /> {ack.name}{" "}
              {ack.url && (
                <a className="link" href={ack.url} target="_blank" rel="noreferrer">
                  Open <ExternalLink size={12} />
                </a>
              )}
            </p>
          ) : (
            <p className="lx-muted" style={{ marginTop: 0, fontSize: 13 }}>
              Download the acknowledgement PDF from the portal after Final Submit and save it here (or from the extension&apos;s side panel).
            </p>
          )}
          <input ref={ackRef} type="file" accept=".pdf,application/pdf" hidden onChange={(e) => uploadAck(e.target.files?.[0])} />
          <button type="button" className="lx-btn ghost sm" onClick={() => ackRef.current?.click()} disabled={busy === "ack"}>
            <FileUp size={14} /> {busy === "ack" ? "Uploading…" : ack ? "Replace acknowledgement" : "Upload acknowledgement PDF"}
          </button>
        </Card>

        <Card title="Defects / objections" count={defects.length}>
          {defects.length === 0 && <p className="lx-muted" style={{ marginTop: 0, fontSize: 13 }}>No defects recorded.</p>}
          <ul className="lx-list">
            {defects.map((d, i) => (
              <li key={d.id} className="lx-row" style={{ alignItems: "center" }}>
                <span className="lx-num">D{i + 1}</span>
                <div style={{ flex: 1 }}>
                  <div className="lx-row-title">{d.description}</div>
                  <div className="lx-row-sub">
                    {d.portalRef && `${d.portalRef} · `}
                    {d.source === "extension" ? "Captured from portal" : "Entered manually"} · {fmtDate(d.createdAt)}
                    {d.curedAt && ` · cured ${fmtDate(d.curedAt)}`}
                  </div>
                </div>
                <span className={`lx-badge ${d.status === "open" ? "red" : d.status === "cured" ? "amber" : "green"}`}>{d.status}</span>
                {d.status === "open" ? (
                  <button type="button" className="lx-btn ghost sm" disabled={!!busy} onClick={() => run(`d-${d.id}`, () => efilingApi.updateDefect(filing.id, d.id, { status: "cured" }))}>
                    Mark cured
                  </button>
                ) : (
                  <button type="button" className="lx-btn ghost sm" disabled={!!busy} onClick={() => run(`d-${d.id}`, () => efilingApi.updateDefect(filing.id, d.id, { status: "open" }))}>
                    <RotateCcw size={13} /> Reopen
                  </button>
                )}
              </li>
            ))}
          </ul>
          {!closed && (
            <>
              <Field label="Add defects (one per line, as worded by the registry)" wide>
                <textarea className="lx-input" rows={3} value={newDefects} onChange={(e) => setNewDefects(e.target.value)} />
              </Field>
              <div className="ef-actions" style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className="lx-btn sm"
                  disabled={!newDefects.trim() || busy === "defects"}
                  onClick={async () => {
                    const items = newDefects
                      .split(/\n+/)
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .map((description) => ({ description }));
                    const r = await run("defects", () => efilingApi.addDefects(filing.id, items), `${items.length} defect(s) recorded.`);
                    if (r) setNewDefects("");
                  }}
                >
                  Record defects
                </button>
              </div>
              <div className="ef-actions" style={{ marginTop: 12 }}>
                <Field label="Cure by (date given by the registry)">
                  <input className="lx-input" type="date" value={defectDue} onChange={(e) => setDefectDue(e.target.value)} />
                </Field>
                <button
                  type="button"
                  className="lx-btn ghost sm"
                  style={{ alignSelf: "flex-end" }}
                  disabled={busy === "due" || defectDue === (filing.defectDueDate || "")}
                  onClick={() => run("due", () => efilingApi.update(filing.id, { defectDueDate: defectDue || null }), "Cure date saved.")}
                >
                  Save date
                </button>
              </div>
              {openDefects.length > 0 && (
                <>
                  <p className="lx-muted" style={{ fontSize: 12.5 }}>
                    To cure: fix the documents in Lexifyi, add the corrected PDFs to the pack (Documents tab → “Cures defect”), then open the portal&apos;s
                    defect page with the extension and use “Attach cured documents”.
                  </p>
                  <ReminderButton filingId={filing.id} defaultText={`Cure ${openDefects.length} e-filing defect(s) and re-file`} defaultDate={filing.defectDueDate} />
                </>
              )}
            </>
          )}
        </Card>

        {(filing.status === "deficit_court_fee" || filing.deficitFeeAmount) && (
          <Card title="Deficit court fee">
            <div className="ef-actions">
              <Field label="Amount (₹)">
                <input className="lx-input" inputMode="decimal" value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} />
              </Field>
              <Field label="Pay by">
                <input className="lx-input" type="date" value={feeDue} onChange={(e) => setFeeDue(e.target.value)} />
              </Field>
              <button
                type="button"
                className="lx-btn sm"
                style={{ alignSelf: "flex-end" }}
                disabled={busy === "fee"}
                onClick={() => run("fee", () => efilingApi.update(filing.id, { deficitFeeAmount: feeAmount === "" ? null : feeAmount, deficitFeeDue: feeDue || null }), "Saved.")}
              >
                Save
              </button>
            </div>
            <p className="lx-muted" style={{ fontSize: 12.5 }}>
              Pay the deficit on the portal yourself (Lexifyi never handles payments). Check the amount in{" "}
              <Link className="link" href="/library/fees">
                Court Fee &amp; Limitation
              </Link>
              .
            </p>
            <ReminderButton filingId={filing.id} defaultText={`Pay deficit court fee${feeAmount ? ` ₹${feeAmount}` : ""} on the e-filing portal`} defaultDate={filing.deficitFeeDue} />
          </Card>
        )}

        {!closed && (
          <Card title="Record a status from the portal">
            <div className="ef-form">
              <Field label="New status">
                <select className="lx-select" value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="">Choose…</option>
                  {STATUSES.filter((s) => s.key !== "registered" && s.key !== filing.status).map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Exact wording on the portal (optional)">
                <input className="lx-input" value={portalLabel} onChange={(e) => setPortalLabel(e.target.value)} />
              </Field>
              <Field label="Note (optional)" wide>
                <input className="lx-input" value={statusNote} onChange={(e) => setStatusNote(e.target.value)} />
              </Field>
            </div>
            <div className="ef-actions" style={{ marginTop: 10 }}>
              <button
                type="button"
                className="lx-btn sm"
                disabled={!status || busy === "status"}
                onClick={async () => {
                  const r = await run("status", () => efilingApi.setStatus(filing.id, { status, note: statusNote || null, portalLabel: portalLabel || null }), "Status recorded.");
                  if (r) {
                    setStatus("");
                    setStatusNote("");
                    setPortalLabel("");
                  }
                }}
              >
                Record status
              </button>
            </div>
          </Card>
        )}

        <Card title={filing.status === "registered" ? "Registered" : "Registered? Hand over to case tracking"}>
          <p className="lx-muted" style={{ marginTop: 0, fontSize: 13 }}>
            Once the registry registers the case and a CNR is assigned, record it here. Lexifyi fills the matter&apos;s CNR, filing and registration fields
            (only where they are still blank) and the matter&apos;s normal hearing/case tracking takes over.
          </p>
          <div className="ef-form">
            <Field label="CNR number" required>
              <input className="lx-input lx-mono" value={cnr} onChange={(e) => setCnr(e.target.value.toUpperCase())} placeholder="16 characters, e.g. MHPU010012342026" />
            </Field>
            <Field label="Case / registration no.">
              <input className="lx-input" value={regNo} onChange={(e) => setRegNo(e.target.value)} placeholder="e.g. R.C.S. 123/2026" />
            </Field>
            <Field label="Registered on">
              <input className="lx-input" type="date" value={regOn} onChange={(e) => setRegOn(e.target.value)} />
            </Field>
          </div>
          <label className="ef-check" style={{ marginTop: 10 }}>
            <input type="checkbox" checked={updateMatter} onChange={(e) => setUpdateMatter(e.target.checked)} /> Fill blank fields on the matter with these
          </label>
          <div className="ef-actions" style={{ marginTop: 10 }}>
            <button
              type="button"
              className="lx-btn"
              disabled={!cnr.trim() || busy === "reg"}
              onClick={() =>
                run(
                  "reg",
                  () => efilingApi.register(filing.id, { cnr: cnr.trim(), registrationNo: regNo || null, registeredOn: regOn || null, updateMatter }),
                  (r) =>
                    [
                      "Marked registered.",
                      r?.matterChanged?.length ? `Matter updated: ${r.matterChanged.join(", ")} (reload the case page to see it).` : "",
                      r && !r.cnrLooksValid ? "Note: that CNR doesn't look like the usual 16-character format — double-check it." : "",
                    ]
                      .filter(Boolean)
                      .join(" ")
                )
              }
            >
              <Gavel size={15} /> {filing.status === "registered" ? "Update registration" : "Mark registered"}
            </button>
          </div>
        </Card>
      </div>

      <Card title="History" count={events.length}>
        {events.length === 0 ? (
          <div className="lx-empty">Nothing yet.</div>
        ) : (
          <ol className="ef-timeline">
            {events.map((e) => (
              <li key={e.id}>
                <div>
                  <StatusBadge status={e.status} /> {e.note}
                </div>
                {e.portalLabel && <div className="meta">Portal: “{e.portalLabel}”</div>}
                <div className="meta">
                  {fmtDateTime(e.at)} · {e.source === "extension" ? "via extension" : e.source === "system" ? "Lexifyi" : "manual"}
                  {e.by && ` · ${e.by}`}
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
