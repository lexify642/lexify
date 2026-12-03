"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink, Save, Trash2, Upload } from "lucide-react";
import { useAttachments } from "@/components/chat/AttachmentsContext";
import { DOC_GROUPS, getPortal } from "@/lib/efiling/portals";
import { Card } from "@/components/library/ui";
import { efilingApi, fmtSize } from "./api";

const STATE_BADGE = {
  pending: { label: "Not attached yet", tone: "" },
  attached: { label: "Attached on portal", tone: "blue" },
  confirmed: { label: "Filed", tone: "green" },
};

function toRow(d) {
  return {
    attachmentId: d.attachmentId,
    docGroup: d.docGroup,
    label: d.label || "",
    required: Boolean(d.required),
    defectId: d.defectId || null,
    name: d.name,
    size: d.size,
    mimeCategory: d.mimeCategory,
    attachState: d.attachState || "pending",
    url: d.url || null,
  };
}

/**
 * The Filing Pack's document list. Files stay in the Document Library
 * (attachments); this only decides which go to the portal, in which upload
 * slot (doc group), with what label and in what order.
 */
export default function DocumentsEditor({ filingId, caseNo, documents, defects = [], portal, onSaved }) {
  const { attachments, addAttachment } = useAttachments();
  const [rows, setRows] = useState(() => documents.map(toRow));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [pick, setPick] = useState("");
  const fileRef = useRef(null);
  const limits = getPortal(portal).limits;

  const matterFiles = useMemo(
    () => attachments.filter((a) => a.linkedCaseNo === caseNo && !a.uploading && !rows.some((r) => r.attachmentId === a.id)),
    [attachments, caseNo, rows]
  );

  const change = (next) => {
    setRows(next);
    setDirty(true);
  };
  const update = (i, patch) => change(rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const move = (i, dir) => {
    const j = i + dir;
    if (j < 0 || j >= rows.length) return;
    const next = rows.slice();
    [next[i], next[j]] = [next[j], next[i]];
    change(next);
  };

  function guessGroup(name) {
    const n = String(name || "").toLowerCase();
    if (/vakal|memo of appearance/.test(n)) return "vakalatnama";
    if (/affidavit|verification/.test(n)) return "affidavit";
    if (/plaint|petition|complaint|appeal|application u\/s/.test(n)) return "main";
    if (/list of doc|index/.test(n)) return "list_of_documents";
    if (/annex|exhibit|exh/.test(n)) return "annexure";
    if (/court fee|e-?stamp|grn/.test(n)) return "court_fee";
    return "annexure";
  }

  function addExisting(id) {
    const a = attachments.find((x) => x.id === id);
    if (!a) return;
    change([
      ...rows,
      { attachmentId: a.id, docGroup: guessGroup(a.name), label: "", required: false, defectId: null, name: a.name, size: a.size, mimeCategory: a.mimeCategory, attachState: "pending", url: a.objectUrl },
    ]);
    setPick("");
  }

  async function uploadFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setUploading(true);
    setError("");
    const added = [];
    try {
      for (const file of files) {
        const created = await addAttachment(file, { linkedCaseNo: caseNo, category: "E-filing", tags: ["efiling"] });
        added.push({
          attachmentId: created.id,
          docGroup: guessGroup(created.name),
          label: "",
          required: false,
          defectId: null,
          name: created.name,
          size: created.size,
          mimeCategory: created.mimeCategory,
          attachState: "pending",
          url: created.objectUrl,
        });
      }
    } catch (err) {
      setError(err.message || "Upload failed.");
    } finally {
      if (added.length) change([...rows, ...added]);
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function save() {
    setSaving(true);
    setError("");
    try {
      const bundle = await efilingApi.setDocuments(
        filingId,
        rows.map((r) => ({ attachmentId: r.attachmentId, docGroup: r.docGroup, label: r.label || null, required: r.required, defectId: r.defectId || null }))
      );
      setRows(bundle.documents.map(toRow));
      setDirty(false);
      onSaved?.(bundle);
    } catch (err) {
      setError(err.message || "Could not save the filing pack.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="lx-grid" style={{ gap: 16 }}>
      <Card title="Filing pack documents" count={rows.length}>
        <p className="lx-muted" style={{ marginTop: 0, fontSize: 13 }}>
          Put the documents in the order the portal asks for them and pick the upload slot for each. The extension attaches them one by one into the matching
          upload field; you still click the portal&apos;s own Upload / Save buttons. Portal limit used: {limits.maxFileMB} MB per file,{" "}
          {(limits.acceptedExtensions || []).join(", ") || "any type"}
          {limits.verify ? " (verify on the portal)" : ""}.
        </p>

        {rows.length === 0 ? (
          <div className="lx-empty">No documents in the pack yet. Add files linked to this matter or upload new ones below.</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="lx-table">
              <thead>
                <tr>
                  <th style={{ width: 36 }}>#</th>
                  <th>File</th>
                  <th style={{ width: 230 }}>Upload slot</th>
                  <th style={{ width: 200 }}>Label on portal</th>
                  {defects.length > 0 && <th style={{ width: 180 }}>Cures defect</th>}
                  <th style={{ width: 130 }}>State</th>
                  <th style={{ width: 120 }} />
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const tooBig = limits.maxFileMB && r.size > limits.maxFileMB * 1048576;
                  const notPdf = (limits.acceptedExtensions || []).length && r.mimeCategory !== "pdf";
                  const st = STATE_BADGE[r.attachState] || STATE_BADGE.pending;
                  return (
                    <tr key={r.attachmentId} className="ef-doc-row">
                      <td className="lx-mono">{i + 1}</td>
                      <td>
                        <div className="lx-row-title" style={{ wordBreak: "break-word" }}>
                          {r.name}{" "}
                          {r.url && (
                            <a href={r.url} target="_blank" rel="noreferrer" aria-label={`Open ${r.name}`}>
                              <ExternalLink size={12} />
                            </a>
                          )}
                        </div>
                        <div className="lx-row-sub">
                          {fmtSize(r.size)}
                          {tooBig && <span className="ef-inline-err"> · over {limits.maxFileMB} MB</span>}
                          {notPdf && <span className="ef-inline-err"> · not a PDF</span>}
                        </div>
                      </td>
                      <td>
                        <select className="lx-select" value={r.docGroup} onChange={(e) => update(i, { docGroup: e.target.value })}>
                          {DOC_GROUPS.map((g) => (
                            <option key={g.key} value={g.key}>
                              {g.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input className="lx-input" value={r.label} placeholder="e.g. Annexure A" onChange={(e) => update(i, { label: e.target.value })} />
                      </td>
                      {defects.length > 0 && (
                        <td>
                          <select className="lx-select" value={r.defectId || ""} onChange={(e) => update(i, { defectId: e.target.value || null })}>
                            <option value="">—</option>
                            {defects.map((d, n) => (
                              <option key={d.id} value={d.id}>
                                Defect {n + 1}: {d.description.slice(0, 40)}
                              </option>
                            ))}
                          </select>
                        </td>
                      )}
                      <td>
                        <span className={`lx-badge ${st.tone}`}>{st.label}</span>
                      </td>
                      <td>
                        <div className="ef-actions">
                          <button type="button" className="lx-btn ghost sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">
                            <ArrowUp size={14} />
                          </button>
                          <button type="button" className="lx-btn ghost sm" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label="Move down">
                            <ArrowDown size={14} />
                          </button>
                          <button type="button" className="lx-btn ghost sm" onClick={() => change(rows.filter((_, idx) => idx !== i))} aria-label="Remove from pack">
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="ef-actions" style={{ marginTop: 14 }}>
          <select className="lx-select" value={pick} onChange={(e) => addExisting(e.target.value)} style={{ minWidth: 260 }} disabled={!matterFiles.length}>
            <option value="">{matterFiles.length ? "Add a file linked to this matter…" : "No other files linked to this matter"}</option>
            {matterFiles.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({fmtSize(a.size)})
              </option>
            ))}
          </select>
          <input ref={fileRef} type="file" multiple accept=".pdf,application/pdf" hidden onChange={(e) => uploadFiles(e.target.files)} />
          <button type="button" className="lx-btn ghost" onClick={() => fileRef.current?.click()} disabled={uploading}>
            <Upload size={15} /> {uploading ? "Uploading…" : "Upload new PDFs"}
          </button>
        </div>
        {error && <p className="ef-inline-err">{error}</p>}
      </Card>

      <div className="ef-savebar">
        {dirty && <span className="lx-muted" style={{ fontSize: 13 }}>Unsaved changes</span>}
        <button type="button" className="lx-btn" onClick={save} disabled={!dirty || saving}>
          <Save size={15} /> {saving ? "Saving…" : "Save filing pack"}
        </button>
      </div>
    </div>
  );
}
