"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { FileSearch, Download, CalendarCheck, Upload } from "lucide-react";
import { useCases } from "@/components/cases/CasesContext";
import { useCurrentUser } from "@/components/auth/AuthProvider";
import { matchCauseList, listDate, courtRoom } from "@/lib/causeList/match";

// Upload a cause list PDF (downloaded by you from the court website or received on WhatsApp/email).
// Everything is read in this browser - the PDF is not uploaded to any server.
// Lexifyi finds your matters in it, shows item number and court, can set each matter's next date,
// and gives back the same PDF with your items highlighted.

const PDFJS_VERSION = "4.10.38";
async function pdfjs() {
  const lib = await import("pdfjs-dist");
  lib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/pdf.worker.min.mjs`;
  return lib;
}

// Text lines with their position on each page (PDF units, origin bottom-left).
async function readLines(bytes) {
  const lib = await pdfjs();
  const doc = await lib.getDocument({ data: bytes.slice() }).promise;
  const lines = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const rows = [];
    for (const it of tc.items) {
      if (!it.str || !it.str.trim()) continue;
      const x = it.transform[4], y = it.transform[5], h = Math.abs(it.transform[3]) || it.height || 8;
      let row = rows.find((r) => Math.abs(r.y - y) <= Math.max(2, h * 0.35));
      if (!row) { row = { y, h, parts: [] }; rows.push(row); }
      row.parts.push({ x, w: it.width || 0, s: it.str });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows) {
      r.parts.sort((a, b) => a.x - b.x);
      const text = r.parts.map((q) => q.s).join(" ").replace(/\s+/g, " ").trim();
      const x0 = r.parts[0].x, x1 = Math.max(...r.parts.map((q) => q.x + q.w));
      lines.push({ page: p, x0, x1, y0: r.y - r.h * 0.25, y1: r.y + r.h, text });
    }
  }
  return { lines, pages: doc.numPages };
}

async function highlightedPdf(bytes, results) {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  for (const r of results) {
    const color = r.sure ? rgb(1, 0.92, 0.2) : rgb(1, 0.75, 0.45);
    const byPage = new Map();
    for (const l of r.lines) byPage.set(l.page, [...(byPage.get(l.page) || []), l]);
    for (const [pno, ls] of byPage) {
      const pg = pages[pno - 1]; if (!pg) continue;
      const x0 = Math.min(...ls.map((l) => l.x0)) - 3, x1 = Math.max(...ls.map((l) => l.x1)) + 3;
      const y0 = Math.min(...ls.map((l) => l.y0)) - 2, y1 = Math.max(...ls.map((l) => l.y1)) + 2;
      pg.drawRectangle({ x: x0, y: y0, width: x1 - x0, height: y1 - y0, color, opacity: 0.38, borderColor: color, borderWidth: 0 });
    }
  }
  return doc.save();
}

const KIND_LABEL = { cnr: "CNR match", number: "Case number match", numyear: "Number + year match - check the case type", parties: "Party names match - check", advocate: "Your name is in this item" };

export default function CauseListMatcher() {
  const { cases, setCases } = useCases();
  const user = useCurrentUser();
  const [file, setFile] = useState(null);
  const [bytes, setBytes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [names, setNames] = useState(user?.name || "");
  const [res, setRes] = useState(null);
  const [date, setDate] = useState("");
  const [done, setDone] = useState({});

  const matters = useMemo(() => cases || [], [cases]);

  async function run(f, nameStr) {
    setErr(""); setRes(null); setDone({});
    if (!f) return;
    if (f.type && f.type !== "application/pdf") { setErr("Please choose a PDF cause list."); return; }
    setBusy(true);
    try {
      const buf = new Uint8Array(await f.arrayBuffer());
      setBytes(buf);
      const { lines, pages } = await readLines(buf);
      if (lines.length < 5) { setErr("This PDF has no readable text (it may be a scan). Lexifyi can only read cause lists with a text layer for now."); setBusy(false); return; }
      const out = matchCauseList(lines, matters, String(nameStr || "").split(","));
      setDate(listDate(lines));
      setRes({ ...out, pages });
    } catch (e) {
      setErr("Could not read this PDF: " + (e.message || e));
    }
    setBusy(false);
  }

  function setNextDate(r) {
    if (!r.matterNo || !date) return;
    const room = courtRoom(r.court);
    setCases((prev) => prev.map((c) => (c.no === r.matterNo ? { ...c, date, room: room || c.room, activity: `Listed ${date} at item ${r.item}${r.court ? ", " + r.court : ""} (from cause list)` } : c)));
    fetch("/api/notifications", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "cause_list", refKey: `causelist:${r.matterNo}:${date}:${r.item}`, title: `Listed ${date}: ${r.matterNo} at item ${r.item}`, body: [r.court, r.parties].filter(Boolean).join(" · "), url: `/cases/${encodeURIComponent(r.matterNo)}` }),
    }).catch(() => {});
    setDone((d) => ({ ...d, [r.matterNo + ":" + r.item]: true }));
  }

  async function download() {
    if (!bytes || !res?.results?.length) return;
    const out = await highlightedPdf(bytes, res.results);
    const url = URL.createObjectURL(new Blob([out], { type: "application/pdf" }));
    const a = document.createElement("a"); a.href = url; a.download = (file?.name || "cause-list").replace(/\.pdf$/i, "") + " - highlighted.pdf"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  return (
    <div className="page cl-page">
      <div className="cl-head">
        <h1><FileSearch size={22} /> Cause List</h1>
        <p>Upload a cause list PDF. Lexifyi finds your matters in it, shows the item number and court, can set each matter&apos;s next date and gives back the PDF with your items highlighted. The PDF is read in your browser and is not uploaded.</p>
      </div>

      <div className="cl-card">
        <label className="cl-drop">
          <Upload size={18} />
          <span>{file ? file.name : "Choose cause list PDF"}</span>
          <input type="file" accept="application/pdf,.pdf" onChange={(e) => { const f = e.target.files?.[0] || null; setFile(f); run(f, names); }} />
        </label>
        <div className="cl-row">
          <label>Also look for these advocate names (comma separated)
            <input value={names} onChange={(e) => setNames(e.target.value)} placeholder="e.g. K. Jain, Kushal Jain" />
          </label>
          <button type="button" disabled={!file || busy} onClick={() => run(file, names)}>Search again</button>
        </div>
        <p className="cl-hint">{matters.length} matters in Lexifyi will be checked. Matching works best when each matter has its case number or CNR filled in.</p>
      </div>

      {busy && <div className="cl-card">Reading the cause list…</div>}
      {err && <div className="cl-card cl-err">{err}</div>}

      {res && (
        <div className="cl-card">
          <div className="cl-sum">
            <div><strong>{res.results.filter((r) => r.matterNo).length}</strong> of your matters found · <strong>{res.results.filter((r) => !r.matterNo).length}</strong> other items with your name · {res.items} items on {res.pages} pages</div>
            <div className="cl-sum-actions">
              <label>List date <input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
              <button type="button" onClick={download} disabled={!res.results.length}><Download size={15} /> Highlighted PDF</button>
            </div>
          </div>
          {res.results.length === 0 && <p>None of your matters or names were found in this list. Check that the matters have case numbers or CNRs, or add your name as it is printed in cause lists.</p>}
          <table className="cl-table">
            <thead><tr><th>Item</th><th>Court</th><th>Matter</th><th>How found</th><th>Text in the list</th><th></th></tr></thead>
            <tbody>
              {res.results.map((r, i) => (
                <tr key={i} className={r.sure ? "sure" : "check"}>
                  <td><strong>{r.item}</strong><div className="cl-pg">page {r.page}</div></td>
                  <td>{r.court || "-"}</td>
                  <td>{r.matterNo ? <Link href={`/cases/${encodeURIComponent(r.matterNo)}`}>{r.matterNo}</Link> : <em>Not in Lexifyi</em>}<div className="cl-pg">{r.parties}</div></td>
                  <td>{KIND_LABEL[r.kind]}{r.advocate ? `: ${r.advocate}` : ""}</td>
                  <td className="cl-txt">{r.text}</td>
                  <td>{r.matterNo && (done[r.matterNo + ":" + r.item]
                    ? <span className="cl-ok">Next date set</span>
                    : <button type="button" disabled={!date} onClick={() => setNextDate(r)} title="Set this matter's next date to the list date and add an alert"><CalendarCheck size={15} /> Set next date</button>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="cl-hint">Yellow = sure match. Orange = please check (number with a different case type, party names, or only your name). Always confirm against the court&apos;s own list.</p>
        </div>
      )}
    </div>
  );
}
