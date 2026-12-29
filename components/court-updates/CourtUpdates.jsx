"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RadioTower, RefreshCw, Settings2, AlertTriangle, Search, Zap, Plus, FileText, ChevronDown, ChevronUp } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

// Court Updates: one saved copy of each case's court record (by CNR) from a licensed court-data provider
// (eCourtsIndia). Tracked cases refresh every evening; searching and opening are free and unlimited.
// A provider call is made only for a CNR Lexifyi has never fetched, Refresh on an old copy, or Live.

const fmt = (d) => (d ? new Date(d + (String(d).length === 10 ? "T00:00:00" : "")).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "-");
const IST_TODAY = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
const normCnr = (v) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const cnrOf = (m) => normCnr(m?.case_details?.cnrNumber || m?.case_details?.cnr);
const isCnr = (c) => /^[A-Z]{4}\d{12}$/.test(c);
const ago = (iso) => {
  if (!iso) return "never";
  const h = (Date.now() - Date.parse(iso)) / 3600000;
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min ago`;
  if (h < 48) return `${Math.round(h)} h ago`;
  return `${Math.round(h / 24)} days ago`;
};

function CaseRecord({ rec, busy, onRefresh, onLive, onTrack, onPdf, matterFor }) {
  const [open, setOpen] = useState({});
  const c = rec.case;
  if (!c || !c.fetched_at) {
    return <div className="cl-card"><p>{rec.note || "Lexifyi has no court record for this CNR yet."}</p></div>;
  }
  const fresh = !!rec.fresh; // decided by the server against court.fresh_hours
  const m = matterFor(c.cnr);
  return (
    <div className="cl-card cu-record">
      <div className="cu-rec-head">
        <div>
          <h2 className="cu-h2">{[c.petitioners, c.respondents].filter(Boolean).join(" v. ") || c.cnr}</h2>
          <div className="cl-pg">CNR {c.cnr}{c.case_number ? ` · ${c.case_number}` : ""}{c.court_name ? ` · ${c.court_name}` : ""}</div>
        </div>
        <div className="cu-rec-actions">
          <span className={fresh ? "cu-fresh" : "cu-old"}>Saved copy · checked {ago(c.fetched_at)}</span>
          <button type="button" disabled={busy} onClick={onRefresh} title={fresh ? "Already up to date - no charge" : "Uses 1 manual check"}><RefreshCw size={14} /> Refresh</button>
          <button type="button" disabled={busy || c.live_refreshed_on === IST_TODAY()} onClick={onLive} title="Ask the provider to fetch it from the court first (once a day, uses 1 manual check)"><Zap size={14} /> Live</button>
          {m ? <Link className="cu-btn" href={`/cases/${encodeURIComponent(m.display_no)}`}>Open matter {m.display_no}</Link>
            : <button type="button" disabled={busy} onClick={onTrack} title="Add as a matter - then checked every evening and you get alerts"><Plus size={14} /> Track this case</button>}
        </div>
      </div>
      {rec.note && <div className="cu-note">{rec.note}</div>}
      <div className="cu-facts">
        <div><span>Status</span>{c.case_status || "-"}</div>
        <div><span>Next date</span><strong>{fmt(c.next_hearing_date)}</strong></div>
        <div><span>Purpose</span>{c.purpose || "-"}</div>
        <div><span>Last date</span>{fmt(c.last_hearing_date)}</div>
        <div><span>Court</span>{[c.court_no && "Court " + c.court_no, c.judges].filter(Boolean).join(" · ") || "-"}</div>
        <div><span>Filed / registered</span>{[c.filing_number && `${c.filing_number} (${fmt(c.filing_date)})`, c.registration_number && `${c.registration_number} (${fmt(c.registration_date)})`].filter(Boolean).join(" · ") || "-"}</div>
        {c.acts && <div className="wide"><span>Acts</span>{c.acts}</div>}
      </div>

      {rec.listings?.length > 0 && (
        <div className="cu-sec"><h3>Coming listings</h3>
          <ul className="cu-list">{rec.listings.map((l, i) => <li key={i}><strong>{fmt(l.list_date)}</strong>{l.listing_no ? ` · item ${l.listing_no}` : ""}{l.court_no ? ` · Court ${l.court_no}` : ""}{l.judge ? ` · ${l.judge}` : ""}{l.list_type ? ` · ${l.list_type}` : ""}</li>)}</ul>
        </div>
      )}

      <div className="cu-sec"><h3>Hearing history ({rec.hearings.length})</h3>
        {rec.hearings.length === 0 ? <p className="cl-hint">The court record has no hearing entries.</p> : (
          <table className="cl-table"><thead><tr><th>Date</th><th>Judge</th><th>Purpose</th><th>What happened (court&apos;s note)</th><th>Next date</th></tr></thead>
            <tbody>{rec.hearings.map((h) => <tr key={h.hearing_date}><td><strong>{fmt(h.hearing_date)}</strong></td><td>{h.judge || "-"}</td><td>{h.purpose || "-"}</td><td className="cl-txt">{h.business || <span className="cl-pg">No note entered by the court</span>}</td><td>{fmt(h.next_date)}</td></tr>)}</tbody></table>
        )}
      </div>

      <div className="cu-sec"><h3>Orders ({rec.orders.length})</h3>
        {rec.orders.length === 0 ? <p className="cl-hint">No orders uploaded by the court yet.</p> : (
          <ul className="cu-orders">{rec.orders.map((o) => (
            <li key={o.order_key}>
              <div className="cu-order-row">
                <FileText size={15} /> <strong>{fmt(o.order_date)}</strong> {o.title || o.kind || "Order"}
                <span className="cu-order-actions">
                  {o.has_text && <button type="button" onClick={() => setOpen((x) => ({ ...x, [o.order_key]: !x[o.order_key] }))}>{open[o.order_key] ? <ChevronUp size={14} /> : <ChevronDown size={14} />} Read</button>}
                  <button type="button" disabled={busy} onClick={() => onPdf(o)}>PDF</button>
                </span>
              </div>
              {open[o.order_key] && <pre className="cu-order-text">{o.text_md}</pre>}
            </li>))}</ul>
        )}
      </div>
    </div>
  );
}

export default function CourtUpdates() {
  const supabase = createSupabaseBrowserClient();
  const [cfg, setCfg] = useState(null);
  const [listings, setListings] = useState([]);
  const [cases, setCases] = useState([]);
  const [matters, setMatters] = useState([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [form, setForm] = useState({});
  const [q, setQ] = useState("");
  const [cnrInput, setCnrInput] = useState("");
  const [rec, setRec] = useState(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/court/settings"); const p = await res.json().catch(() => null);
    if (res.ok) { setCfg(p.data); setForm({ budgetRupees: p.data.budgetRupees, freshHours: p.data.freshHours, manualPerMonth: p.data.manualPerMonth, orderPdfRupees: p.data.orderPdfRupees }); }
    const [l, c, m] = await Promise.all([
      supabase.from("court_listings").select("cnr, list_date, listing_no, court_no, court_name, judge, list_type").gte("list_date", IST_TODAY()).order("list_date").limit(500),
      supabase.from("court_cases").select("cnr, case_status, next_hearing_date, purpose, fetched_at, last_error").limit(5000),
      supabase.from("matters").select("id, display_no, parties, hearing_date, stage, case_details").limit(5000),
    ]);
    setListings(l.data || []); setCases(c.data || []); setMatters(m.data || []);
  }, [supabase]);
  useEffect(() => { load(); }, [load]); // eslint-disable-line react-hooks/set-state-in-effect -- load once after mount

  const byCnr = useMemo(() => { const x = new Map(); for (const m of matters) { const c = cnrOf(m); if (isCnr(c) && !x.has(c)) x.set(c, m); } return x; }, [matters]);
  const caseByCnr = useMemo(() => new Map(cases.map((c) => [c.cnr, c])), [cases]);
  const tracked = matters.filter((m) => isCnr(cnrOf(m)));
  const shown = tracked.filter((m) => !q || (m.display_no + " " + m.parties + " " + cnrOf(m)).toLowerCase().includes(q.toLowerCase()));
  const tomorrow = new Date(Date.parse(IST_TODAY() + "T00:00:00Z") + 86400000).toISOString().slice(0, 10);

  async function call(body) {
    setBusy(true); setMsg("");
    const { data, error } = await supabase.functions.invoke("court-sync", { body });
    setBusy(false);
    if (error) {
      let text = error.message;
      try { const j = await error.context?.json?.(); if (j?.error) text = j.error; } catch {}
      setMsg(text); return null;
    }
    if (data?.error) { setMsg(data.error); return null; }
    return data;
  }
  async function lookup(cnr) {
    const c = normCnr(cnr);
    if (!isCnr(c)) { setMsg("A CNR has 16 characters: 4 letters and 12 digits, e.g. MHAU010012342023."); return; }
    const r = await call({ action: "lookup", cnr: c });
    if (r) { setRec(r); if (r.source === "fetched") load(); }
  }
  async function refresh(live) {
    const r = await call({ action: "refresh", cnr: rec.case.cnr, live });
    if (r) { setRec(r); if (r.source === "fetched") load(); }
  }
  async function pdf(o) {
    const r = await call({ action: "order", cnr: rec.case.cnr, orderKey: o.order_key });
    if (r?.url) window.open(r.url, "_blank", "noopener");
  }
  async function track() {
    const c = rec.case;
    const res = await fetch("/api/matters", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      parties: ([c.petitioners, c.respondents].filter(Boolean).join(" v. ") || c.cnr).slice(0, 500),
      number: (c.case_number || c.registration_number || "").slice(0, 200), court: (c.court_name || "").slice(0, 300), room: (c.court_no || "").slice(0, 200), judge: (c.judges || "").slice(0, 200),
      date: c.next_hearing_date || null, stage: (c.purpose || "").slice(0, 200), caseDetails: { cnrNumber: c.cnr },
      activity: "Added from Court Updates (court record, eCourtsIndia)",
    }) });
    const p = await res.json().catch(() => null);
    if (!res.ok) { setMsg(p?.error?.message || "Could not add the matter."); return; }
    setMsg(`Added as matter ${p.data.no}. It is now checked every evening.`); load();
  }
  async function runJob(action) {
    const r = await call({ action });
    if (r) { setMsg(action === "listings" ? `Listing check: ${r.checked} of ${r.due} CNRs checked, ${r.found} listings found, ${r.updated} matters updated${r.stopped ? " - stopped: monthly limit reached" : ""}.` : `Status check: ${r.due} CNRs due, ${r.ok} fetched, ${r.errors} errors, ${r.refreshAsked} asked to refresh${r.stopped ? " - stopped: monthly limit reached" : ""}.`); load(); }
  }
  async function save(patch) {
    const res = await fetch("/api/court/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
    const p = await res.json().catch(() => null);
    if (!res.ok) setMsg(p?.error?.message || "Could not save."); else { setMsg("Saved."); load(); }
  }

  return (
    <div className="page cu-page">
      <div className="cl-head">
        <h1><RadioTower size={22} /> Court Updates</h1>
        <p>Court records by CNR from a licensed court-data provider: next date, status, every hearing with the court&apos;s note, orders and coming listings. Tracked cases are refreshed every evening (listings 7:30 pm, status 9:00 pm). Searching and opening are free. Always confirm with the court&apos;s own records before relying on them.</p>
      </div>

      {cfg && !cfg.enabled && <div className="cl-card cu-warn"><AlertTriangle size={16} /> Court data is switched off. {cfg.isAdmin ? "Add the provider key in Supabase, then switch it on in Settings." : "Ask an admin to switch it on."}</div>}

      <div className="cl-card cu-search">
        <label>Look up a case by CNR
          <div className="cu-search-row">
            <input value={cnrInput} onChange={(e) => setCnrInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && lookup(cnrInput)} placeholder="e.g. MHAU010012342023" />
            <button type="button" disabled={busy} onClick={() => lookup(cnrInput)}><Search size={15} /> Search</button>
          </div>
        </label>
        <p className="cl-hint">Free if Lexifyi already has the case. A CNR Lexifyi has never seen is fetched once (1 manual check) and saved for everyone.{cfg ? ` Manual checks this month: ${cfg.manualUsed} of ${cfg.manualPerMonth} used.` : ""}</p>
      </div>

      {msg && <div className="cl-card">{msg}</div>}
      {rec && <CaseRecord rec={rec} busy={busy} onRefresh={() => refresh(false)} onLive={() => refresh(true)} onTrack={track} onPdf={pdf} matterFor={(c) => byCnr.get(c)} />}

      <div className="cl-card cu-stats">
        <div><strong>{tracked.length}</strong> matters tracked ({byCnr.size} distinct CNRs)</div>
        <div><strong>{matters.length - tracked.length}</strong> matters without a CNR</div>
        {cfg && <div>Spent this month: <strong>₹{cfg.spentRupees.toLocaleString("en-IN")}</strong> of ₹{cfg.budgetRupees.toLocaleString("en-IN")}</div>}
        {cfg?.isAdmin && <button type="button" onClick={() => setShowSettings(!showSettings)}><Settings2 size={15} /> Settings</button>}
      </div>

      {showSettings && cfg?.isAdmin && (
        <div className="cl-card cu-settings">
          <label><input type="checkbox" checked={cfg.enabled} onChange={(e) => save({ enabled: e.target.checked })} /> Court data on (evening checks run, searches can fetch)</label>
          <label><input type="checkbox" checked={cfg.autoUpdate} onChange={(e) => save({ autoUpdate: e.target.checked })} /> Update matters automatically (next date, stage, court room). If off, alerts only.</label>
          <div className="cu-grid">
            <label>Monthly limit (₹)<input type="number" min="0" value={form.budgetRupees ?? ""} onChange={(e) => setForm({ ...form, budgetRupees: e.target.value })} /></label>
            <label>A saved copy counts as fresh for (hours)<input type="number" min="1" max="168" value={form.freshHours ?? ""} onChange={(e) => setForm({ ...form, freshHours: e.target.value })} /></label>
            <label>Manual checks per month<input type="number" min="0" value={form.manualPerMonth ?? ""} onChange={(e) => setForm({ ...form, manualPerMonth: e.target.value })} /></label>
            <label>Order PDF price (₹, ask the provider)<input type="number" min="0" step="0.05" value={form.orderPdfRupees ?? ""} onChange={(e) => setForm({ ...form, orderPdfRupees: e.target.value })} /></label>
          </div>
          <div><button type="button" onClick={() => save({ budgetRupees: Number(form.budgetRupees), freshHours: Number(form.freshHours), manualPerMonth: Number(form.manualPerMonth), orderPdfRupees: Number(form.orderPdfRupees) })}>Save settings</button></div>
          <div className="cu-run">
            <button type="button" disabled={busy} onClick={() => runJob("listings")}><RefreshCw size={14} /> Run listing check now</button>
            <button type="button" disabled={busy} onClick={() => runJob("status")}><RefreshCw size={14} /> Run status check now</button>
          </div>
          <p className="cl-hint">Limit uses pay-as-you-go prices: case ₹1.50, live refresh ₹0.15, cause-list check ₹0.30 per CNR. Each CNR is fetched at most once within the fresh time, however many matters or searches use it.</p>
          {cfg.calls?.length > 0 && (
            <table className="cl-table"><thead><tr><th>When</th><th>Call</th><th>CNRs</th><th>Cost</th><th>Note</th></tr></thead>
              <tbody>{cfg.calls.map((c, i) => <tr key={i}><td>{new Date(c.called_at).toLocaleString("en-IN")}</td><td>{c.endpoint}</td><td>{c.units}</td><td>₹{(c.cost_paise / 100).toFixed(2)}</td><td>{c.ok ? c.note || "" : c.note || "failed"}</td></tr>)}</tbody></table>
          )}
        </div>
      )}

      <div className="cl-card">
        <h2 className="cu-h2">Coming listings of tracked matters</h2>
        {listings.filter((l) => byCnr.has(l.cnr)).length === 0 ? <p className="cl-hint">No coming listings found yet.</p> : (
          <table className="cl-table"><thead><tr><th>Date</th><th>Matter</th><th>Item</th><th>Court</th><th>Judge</th><th>List</th></tr></thead>
            <tbody>{listings.filter((l) => byCnr.has(l.cnr)).map((l, i) => { const m = byCnr.get(l.cnr); return (
              <tr key={i} className={l.list_date === tomorrow ? "sure" : ""}>
                <td><strong>{l.list_date === tomorrow ? "Tomorrow" : fmt(l.list_date)}</strong></td>
                <td><Link href={`/cases/${encodeURIComponent(m.display_no)}`}>{m.display_no}</Link><div className="cl-pg">{m.parties}</div></td>
                <td>{l.listing_no || "-"}</td><td>{[l.court_name, l.court_no && "Court " + l.court_no].filter(Boolean).join(" · ") || "-"}</td><td>{l.judge || "-"}</td><td>{l.list_type || "-"}</td>
              </tr>); })}</tbody></table>
        )}
      </div>

      <div className="cl-card">
        <div className="cu-row"><h2 className="cu-h2">Tracked matters</h2><input placeholder="Search matter, party or CNR" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <table className="cl-table"><thead><tr><th>Matter</th><th>Next date (Lexifyi)</th><th>Court record</th><th>Checked</th><th></th></tr></thead>
          <tbody>{shown.slice(0, 300).map((m) => { const c = caseByCnr.get(cnrOf(m)); return (
            <tr key={m.id}>
              <td><Link href={`/cases/${encodeURIComponent(m.display_no)}`}>{m.display_no}</Link><div className="cl-pg">{m.parties}</div><div className="cl-pg">CNR {cnrOf(m)}</div></td>
              <td>{fmt(m.hearing_date)}</td>
              <td>{c?.fetched_at ? <>{c.next_hearing_date ? <>Next {fmt(c.next_hearing_date)}</> : "No next date"}{c.purpose ? <div className="cl-pg">{c.purpose}</div> : null}{c.case_status ? <div className="cl-pg">{c.case_status}</div> : null}</> : <span className="cl-pg">Not fetched yet - checked this evening</span>}{c?.last_error ? <div className="cl-pg cu-err">{c.last_error}</div> : null}</td>
              <td>{c?.fetched_at ? ago(c.fetched_at) : "-"}</td>
              <td><button type="button" className="cu-btn" disabled={busy} onClick={() => { setCnrInput(cnrOf(m)); lookup(cnrOf(m)); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Open record</button></td>
            </tr>); })}</tbody></table>
        {shown.length > 300 && <p className="cl-hint">Showing 300 of {shown.length}. Search to find a matter.</p>}
      </div>
    </div>
  );
}
