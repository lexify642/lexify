"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, BellRing, Check, Settings2, X } from "lucide-react";

// The bell in the top bar: hearing / task / appointment / reminder alerts for the signed-in person,
// a switch to get them as phone or browser notifications (Web Push), and the alert settings.

async function api(url, options) {
  const res = await fetch(url, options);
  const payload = await res.json().catch(() => null);
  if (!res.ok) throw new Error(payload?.error?.message || "Request failed");
  return payload?.data;
}

function urlB64ToUint8Array(b64) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

function ago(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

const PREF_LABELS = [
  ["hearing_evening", "Hearing tomorrow (6 pm the evening before)"],
  ["hearing_morning", "Hearing today (7 am)"],
  ["tasks", "Tasks due"],
  ["appointments", "Appointments"],
  ["matter_reminders", "Matter reminders"],
  ["push", "Send to my phone / browser"],
];

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("alerts");
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [prefs, setPrefs] = useState(null);
  const [push, setPush] = useState("unknown"); // unknown | unsupported | off | on | denied | no-key
  const [msg, setMsg] = useState("");
  const box = useRef(null);

  const load = useCallback(() => {
    api("/api/notifications").then((d) => { setItems(d.items || []); setUnread(d.unread || 0); }).catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    let alive = true;
    (async () => {
      let state = "off";
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) state = "unsupported";
      else if (Notification.permission === "denied") state = "denied";
      else {
        try {
          const reg = await navigator.serviceWorker.getRegistration("/sw.js");
          const sub = reg ? await reg.pushManager.getSubscription() : null;
          state = sub ? "on" : "off";
        } catch { state = "off"; }
      }
      if (alive) setPush(state);
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    function onDoc(e) { if (open && box.current && !box.current.contains(e.target)) setOpen(false); }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  async function markAll() {
    await api("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ all: true }) }).catch(() => {});
    load();
  }
  async function markOne(id) {
    await api("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: [id] }) }).catch(() => {});
    load();
  }

  async function turnOnPush() {
    setMsg("");
    try {
      const { publicKey } = await api("/api/notifications/subscribe");
      if (!publicKey) { setPush("no-key"); setMsg("Phone / browser alerts are being set up on the server. Try again in a few minutes."); return; }
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setPush(perm === "denied" ? "denied" : "off"); return; }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(publicKey) }));
      await api("/api/notifications/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
      setPush("on"); setMsg("Alerts are on for this device.");
    } catch (e) {
      setMsg(e.message || "Could not turn on alerts.");
    }
  }
  async function turnOffPush() {
    const reg = await navigator.serviceWorker.getRegistration("/sw.js");
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub) {
      await api("/api/notifications/subscribe", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
    setPush("off"); setMsg("Alerts are off for this device.");
  }

  async function openSettings() {
    setTab("settings");
    if (!prefs) api("/api/notifications/prefs").then(setPrefs).catch(() => setPrefs({}));
  }
  async function togglePref(k) {
    const next = { ...prefs, [k]: !prefs[k] };
    setPrefs(next);
    await api("/api/notifications/prefs", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [k]: next[k] }) }).catch(() => {});
  }

  return (
    <div className="lx-bell" ref={box}>
      <button type="button" className="lx-bell-btn" onClick={() => { setOpen(!open); setTab("alerts"); }} aria-label={`Alerts${unread ? `, ${unread} unread` : ""}`}>
        {unread ? <BellRing size={18} /> : <Bell size={18} />}
        {unread > 0 && <span className="lx-bell-count">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && (
        <div className="lx-bell-panel" role="dialog" aria-label="Alerts">
          <div className="lx-bell-head">
            <strong>{tab === "alerts" ? "Alerts" : "Alert settings"}</strong>
            <div className="lx-bell-head-actions">
              {tab === "alerts" && unread > 0 && <button type="button" onClick={markAll} title="Mark all as read"><Check size={15} /> All read</button>}
              {tab === "alerts" ? <button type="button" onClick={openSettings} aria-label="Alert settings"><Settings2 size={15} /></button>
                : <button type="button" onClick={() => setTab("alerts")} aria-label="Back to alerts"><X size={15} /></button>}
            </div>
          </div>

          {tab === "alerts" && (
            <>
              {push !== "on" && push !== "unsupported" && (
                <div className="lx-bell-push">
                  {push === "denied"
                    ? <span>Notifications are blocked for Lexifyi in this browser. Allow them in the browser&apos;s site settings to get alerts.</span>
                    : <><span>Get hearing and task alerts on this phone or computer, even when Lexifyi is closed.</span>
                      <button type="button" onClick={turnOnPush}>Turn on</button></>}
                </div>
              )}
              {msg && <div className="lx-bell-msg">{msg}</div>}
              <ul className="lx-bell-list">
                {items.length === 0 && <li className="lx-bell-empty">No alerts yet. Hearings, tasks and reminders show here.</li>}
                {items.map((n) => (
                  <li key={n.id} className={n.read_at ? "" : "unread"}>
                    <Link href={n.url || "/"} onClick={() => { if (!n.read_at) markOne(n.id); setOpen(false); }}>
                      <span className="t">{n.title}</span>
                      {n.body && <span className="b">{n.body}</span>}
                      <span className="w">{ago(n.created_at)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}

          {tab === "settings" && (
            <div className="lx-bell-settings">
              {!prefs && <p>Loading…</p>}
              {prefs && PREF_LABELS.map(([k, label]) => (
                <label key={k}><input type="checkbox" checked={prefs[k] !== false} onChange={() => togglePref(k)} /> {label}</label>
              ))}
              <div className="lx-bell-device">
                {push === "on" && <button type="button" onClick={turnOffPush}>Turn off alerts on this device</button>}
                {(push === "off" || push === "no-key") && <button type="button" onClick={turnOnPush}>Turn on alerts on this device</button>}
                {push === "unsupported" && <span>This browser cannot show push alerts. On iPhone, add Lexifyi to the Home Screen first.</span>}
              </div>
              {msg && <div className="lx-bell-msg">{msg}</div>}
              <p className="lx-bell-note">Times are India time. Hearings come from each matter&apos;s next date; tasks and appointments go to the person named on them.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
