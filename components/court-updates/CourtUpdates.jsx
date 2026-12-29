"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RadioTower, RefreshCw, Settings2, AlertTriangle } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

// Court Updates: case status and tomorrow's listing from a licensed court-data provider (eCourtsIndia).
// Runs by itself every evening; this page shows the results and lets staff check one matter now.

const fmt = (d) => (d ? new Date(d + (d.length === 10 ? "T00:00:00" : "")).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "-");
const IST_TODAY = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);

export default function CourtUpdates() {
  const supabase = createSupabaseBrowserClient();
  const [cfg, setCfg] = useState(null);
  const [listings, setListings] = useState([]);
  const [status, setStatus] = useState([]);
  const [matters, setMatters] = useState([]);
  const [busy, setBusy] = useState({});
  const [msg, setMsg] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [budget, setBudget] = useState("");
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/court/settings"); const p = await res.json().catch(() => null);
    if (res.ok) { setCfg(p.data); setBudget(String(p.data.budgetRupees)); }
    const today = IST_TODAY();
    const [l, s, m] = await Promise.all([
      supabase.from("court_listings").select("matter_id, list_date, listing_no, court_no, court_name, judge, list_type, found_at").gte("list_date", today).order("list_date").limit(300),
      supabase.from("court_case_status").select("matter_id, case_status, next_hearing_date, last_hearing_date, purpose, court_no, court_name, judges, checked_at, last_error").limit(2000),
      supabase.from("matters").select("id, display_no, parties, hearing_date, case_details").limit(5000),
    ]);
    setListings(l.data || []); setStatus(s.data || []); setMatters(m.data || []);
  }, [supabase]);

  useEffect(() => { load(); }, [load]); // eslint-disable-line react-hooks/set-state-in-effect -- load once after mount

  const byId = useMemo(() => new Map(matters.map((m) => [m.id, m])), [matters]);
  const statusById = useMemo(() => new Map(status.map((s) => [s.matter_id, s])), [status]);
  const cnrOf = (m) => String(m?.case_details?.cnrNumber || m?.case_details?.cnr || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const withCnr = matters.filter((m) => /^[A-Z]{4}\d{12}$/.test(cnrOf(m)));
  const noCnr = matters.length - withCnr.length;
  const shown = withCnr.filter((m) => !q || (m.display_no + " " + m.parties).toLowerCase().includes(q.toLowerCase()));

  async function invoke(body, key) {
    setBusy((b) => ({ ...b, [key]: true })); setMsg("");
    const { data, error } = await supabase.functions.invoke("court-sync", { body });
    setBusy((b) => ({ ...b, [key]: false }));
    if (error) {
      let text = error.message;
      try { const j = await error.context?.json?.(); if (j?.error) text = j.error; } catch {}
      setMsg(text); return null;
    }
    if (data?.error) { setMsg(data.error); return null; }
    return data;
  }
  async function checkMatter(m, live) {
    const r = await invoke({ action: "case", displayNo: m.display_no, live }, m.id);
    if (r) { setMsg(r.changed ? `${m.display_no}: next date updated to ${fmt(r.status.next_hearing_date)}.` : `${m.display_no}: checked${r.staleRefreshAsked ? " - court record looked old, asked the provider to fetch it again (shows tomorrow)" : ""}.`); load(); }
  }
  async function runJob(action) {
    const r = await invoke({ action }, action);
    if (r) { setMsg(action === "listings" ? `Listing check: ${r.checked} CNRs checked, ${r.found} listings found, ${r.updated} matters updated${r.stopped ? " - stopped: monthly budget reached" : ""}.` : `Status check: ${r.due} matters due, ${r.ok} checked, ${r.changed} next dates changed, ${r.errors} errors${r.stopped ? " - stopped: monthly budget reached" : ""}.`); load(); }
  }
  async function save(patch) {
    const res = await fetch("/api/court/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
    const p = await res.json().catch(() => null);
    if (!res.ok) setMsg(p?.error?.message || "Could not save."); else load();
  }

  const tomorrow = new Date(Date.parse(IST_TODAY() + "T00:00:00Z") + 86400000).toISOString().slice(0, 10);

  return (
    <div className="page cu-page">
      <div className="cl-head">
        <h1><RadioTower size={22} /> Court Updates</h1>
        <p>Next dates, case status and tomorrow&apos;s cause-list listings for matters with a CNR, from a licensed court-data provider. Checked automatically every evening (listings 7:30 pm, status 9:00 pm). Always confirm against the court&apos;s own records before relying on it.</p>
      </div>

      {cfg && !cfg.enabled && (
        <div className="cl-card cu-warn"><AlertTriangle size={16} /> Court data is switched off. {cfg.isAdmin ? "Add the provider key in Supabase, then switch it on in settings below." : "Ask an admin to switch it on."}</div>
      )}

      <div className="cl-card cu-stats">
        <div><strong>{withCnr.length}</strong> matters tracked (with CNR)</div>
        <div><strong>{noCnr}</strong> matters without a CNR - add the CNR in the matter&apos;s case details to track them</div>
        {cfg && <div>Spent this month: <strong>₹{cfg.spentRupees.toLocaleString("en-IN")}</strong> of ₹{cfg.budgetRupees.toLocaleString("en-IN")}</div>}
        {cfg?.isAdmin && <button type="button" onClick={() => setShowSettings(!showSettings)}><Settings2 size={15} /> Settings</button>}
      </div>

      {showSettings && cfg?.isAdmin && (
        <div className="cl-card cu-settings">
          <label><input type="checkbox" checked={cfg.enabled} onChange={(e) => save({ enabled: e.target.checked })} /> Court data on (evening checks run)</label>
          <label><input type="checkbox" checked={cfg.autoUpdate} onChange={(e) => save({ autoUpdate: e.target.checked })} /> Update matters automatically (next date, stage, court room). If off, you only get alerts.</label>
          <label>Monthly limit (₹) <input type="number" min="0" value={budget} onChange={(e) => setBudget(e.target.value)} /> <button type="button" onClick={() => save({ budgetRupees: Number(budget) })}>Save</button></label>
          <div className="cu-run">
            <button type="button" disabled={busy.listings} onClick={() => runJob("listings")}><RefreshCw size={14} /> Run listing check now</button>
            <button type="button" disabled={busy.status} onClick={() => runJob("status")}><RefreshCw size={14} /> Run status check now</button>
          </div>
          <p className="cl-hint">Prices used for the limit (pay-as-you-go): case check ₹1.50, live refresh ₹0.15, cause-list check ₹0.30 per CNR.</p>
          {cfg.calls?.length > 0 && (
            <table className="cl-table"><thead><tr><th>When</th><th>Call</th><th>CNRs</th><th>Cost</th><th>Note</th></tr></thead>
              <tbody>{cfg.calls.map((c, i) => <tr key={i}><td>{new Date(c.called_at).toLocaleString("en-IN")}</td><td>{c.endpoint}</td><td>{c.units}</td><td>₹{(c.cost_paise / 100).toFixed(2)}</td><td>{c.ok ? c.note || "" : c.note || "failed"}</td></tr>)}</tbody></table>
          )}
        </div>
      )}

      {msg && <div className="cl-card">{msg}</div>}

      <div className="cl-card">
        <h2 className="cu-h2">Upcoming listings</h2>
        {listings.length === 0 ? <p className="cl-hint">No upcoming listings found yet.</p> : (
          <table className="cl-table"><thead><tr><th>Date</th><th>Matter</th><th>Item</th><th>Court</th><th>Judge</th><th>List</th></tr></thead>
            <tbody>{listings.map((l, i) => { const m = byId.get(l.matter_id); return (
              <tr key={i} className={l.list_date === tomorrow ? "sure" : ""}>
                <td><strong>{l.list_date === tomorrow ? "Tomorrow" : fmt(l.list_date)}</strong></td>
                <td>{m ? <Link href={`/cases/${encodeURIComponent(m.display_no)}`}>{m.display_no}</Link> : "-"}<div className="cl-pg">{m?.parties}</div></td>
                <td>{l.listing_no || "-"}</td><td>{[l.court_name, l.court_no && "Court " + l.court_no].filter(Boolean).join(" · ") || "-"}</td><td>{l.judge || "-"}</td><td>{l.list_type || "-"}</td>
              </tr>); })}</tbody></table>
        )}
      </div>

      <div className="cl-card">
        <div className="cu-row"><h2 className="cu-h2">Tracked matters</h2><input placeholder="Search matter or party" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <table className="cl-table"><thead><tr><th>Matter</th><th>Next date (Lexifyi)</th><th>Court record</th><th>Last checked</th><th></th></tr></thead>
          <tbody>{shown.slice(0, 300).map((m) => { const s = statusById.get(m.id); return (
            <tr key={m.id}>
              <td><Link href={`/cases/${encodeURIComponent(m.display_no)}`}>{m.display_no}</Link><div className="cl-pg">{m.parties}</div><div className="cl-pg">CNR {cnrOf(m)}</div></td>
              <td>{fmt(m.hearing_date)}</td>
              <td>{s ? <>{s.next_hearing_date ? <>Next {fmt(s.next_hearing_date)}</> : "No next date"}{s.purpose ? <div className="cl-pg">{s.purpose}</div> : null}{s.case_status ? <div className="cl-pg">{s.case_status}</div> : null}{s.last_error ? <div className="cl-pg cu-err">{s.last_error}</div> : null}</> : <span className="cl-pg">Not checked yet</span>}</td>
              <td>{s?.checked_at && Date.parse(s.checked_at) > 0 ? new Date(s.checked_at).toLocaleString("en-IN") : "-"}</td>
              <td className="cu-actions">
                <button type="button" disabled={busy[m.id] || !cfg?.enabled} onClick={() => checkMatter(m, false)} title="Read the provider's copy (₹1.50)">Check</button>
                <button type="button" disabled={busy[m.id] || !cfg?.enabled} onClick={() => checkMatter(m, true)} title="Ask the provider to fetch it from the court first (₹1.65)">Live</button>
              </td>
            </tr>); })}</tbody></table>
        {shown.length > 300 && <p className="cl-hint">Showing 300 of {shown.length}. Search to find a matter.</p>}
      </div>
    </div>
  );
}
