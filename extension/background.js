// Lexifyi Filing Assistant — service worker.
//
// 1. Makes the toolbar icon open the side panel (e-filing).
// 2. Title Search: when a Lexifyi page asks (through lexifyi-bridge.js), opens the official
//    land-record portal in a new tab and remembers which title search asked. On that tab
//    landrecords.js fills the location fields. When the advocate downloads a 7/12 / 8A /
//    ferfar / Index-II there, the file is sent to Lexifyi (/api/ext/v1/title-docs) for that
//    title search. The advocate always logs in, solves the CAPTCHA and pays personally;
//    nothing here clicks, submits or reads credential fields.
importScripts("config.js");

const VERSION = chrome.runtime.getManifest().version;
const TASK_TTL_MS = 3 * 60 * 60 * 1000; // a portal task is forgotten after 3 hours
const MAX_UPLOAD = 4 * 1024 * 1024;

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});
chrome.runtime.onStartup.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});

// ------------------------------------------------------------- storage
async function settings() {
  const { settings: s } = await chrome.storage.local.get("settings");
  return s || {};
}
async function tasks() {
  const { tsTasks } = await chrome.storage.session.get("tsTasks");
  const now = Date.now();
  const out = {};
  for (const [k, v] of Object.entries(tsTasks || {})) if (v && now - v.at < TASK_TTL_MS) out[k] = v;
  return out;
}
async function saveTasks(t) {
  await chrome.storage.session.set({ tsTasks: t });
}

async function isAppOrigin(url) {
  let origin;
  try {
    origin = new URL(url).origin;
  } catch {
    return false;
  }
  const s = await settings();
  if (s.baseUrl && origin === s.baseUrl) return true;
  if (LEX_CONFIG.appOrigins.includes(origin)) return true;
  return /^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origin);
}

function validTask(task) {
  if (!task || task.v !== 1) return false;
  if (!/^[A-Za-z0-9_-]{6,80}$/.test(String(task.searchKey || ""))) return false;
  const portal = LEX_CONFIG.landPortals.find((p) => p.key === task.portal);
  if (!portal) return false;
  try {
    const u = new URL(task.url);
    return u.protocol === "https:" && portal.hosts.includes(u.hostname);
  } catch {
    return false;
  }
}

async function notifyApp(entry, msg) {
  if (!entry || entry.lexTabId == null) return;
  try {
    await chrome.tabs.sendMessage(entry.lexTabId, msg);
  } catch {
    /* the Lexifyi tab was closed — the document still appears when it is reopened */
  }
}

// ------------------------------------------------------------- uploads
async function upload(entry, { blob, fileName, pageText, title, sourceUrl }) {
  const s = await settings();
  if (!s.baseUrl || !s.token) throw new Error("Pair the Lexifyi Filing Assistant first (E-Filing → Extension in Lexifyi).");
  const t = entry.task;
  const kind = guessKind(t, fileName, pageText);
  const headers = { Authorization: `Bearer ${s.token}`, "X-Lexifyi-Ext-Version": VERSION };
  let body;
  if (blob) {
    body = new FormData();
    body.append("file", blob, fileName);
    for (const [k, v] of Object.entries({ searchKey: t.searchKey, portal: t.portal, kind, caseNo: t.caseNo || "", sourceUrl: sourceUrl || "" })) body.append(k, v);
  } else {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify({ searchKey: t.searchKey, portal: t.portal, kind, caseNo: t.caseNo || "", sourceUrl, pageText, title });
  }
  const res = await fetch(`${s.baseUrl}/api/ext/v1/title-docs`, { method: "POST", headers, body, credentials: "omit", cache: "no-store" });
  const payload = await res.json().catch(() => null);
  if (!res.ok) throw new Error(payload?.error?.message || `Lexifyi returned an error (${res.status}).`);
  return { ...payload.data, kind };
}

function guessKind(task, fileName, text) {
  const s = `${fileName || ""} ${String(text || "").slice(0, 3000)}`;
  if (/सूची\s*क्र|index[\s-]*(ii|2)\b/i.test(s) || task.portal.startsWith("igr")) return "index2";
  if (/फेरफार|mutation|ferfar/i.test(s)) return "ferfar";
  if (/मालमत्ता\s*पत्रक|property\s*card/i.test(s)) return "propertyCard";
  if (/(^|[^0-9])8\s*-?\s*a([^a-z]|$)|८\s*-?\s*अ|खाते\s*उतारा/i.test(s)) return "8a";
  if (/7\s*\/\s*12|७\s*\/\s*१२|सातबारा|satbara/i.test(s)) return "satbara";
  return task.kind || "other";
}

// ------------------------------------------------------------- messages
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !msg || typeof msg.type !== "string" || !msg.type.startsWith("lex-ts:")) return false;
  (async () => {
    const tabId = sender.tab?.id;
    switch (msg.type) {
      // From a Lexifyi page (via lexifyi-bridge.js)
      case "lex-ts:ping": {
        if (!(await isAppOrigin(sender.tab?.url))) return { ok: false };
        const s = await settings();
        return { ok: true, version: VERSION, paired: Boolean(s.token), baseUrl: s.baseUrl || null };
      }
      case "lex-ts:open": {
        if (!(await isAppOrigin(sender.tab?.url))) return { ok: false, error: "This page cannot use the extension." };
        if (!validTask(msg.task)) return { ok: false, error: "Unsupported portal request." };
        const s = await settings();
        if (!s.token) return { ok: false, error: "Pair the Lexifyi Filing Assistant first (E-Filing → Extension)." };
        const tab = await chrome.tabs.create({ url: msg.task.url, active: true, openerTabId: tabId });
        const t = await tasks();
        t[tab.id] = { task: msg.task, lexTabId: tabId, at: Date.now(), filled: [] };
        await saveTasks(t);
        return { ok: true, tabId: tab.id };
      }
      // From a portal tab (landrecords.js)
      case "lex-ts:task": {
        const t = await tasks();
        const e = t[tabId];
        return e ? { ok: true, task: e.task, filled: e.filled || [] } : { ok: false };
      }
      case "lex-ts:filled": {
        const t = await tasks();
        if (t[tabId]) {
          t[tabId].filled = Array.from(new Set([...(t[tabId].filled || []), ...(msg.keys || [])]));
          await saveTasks(t);
        }
        return { ok: true };
      }
      case "lex-ts:send-page": {
        const t = await tasks();
        const e = t[tabId];
        if (!e) return { ok: false, error: "Open this portal from Lexifyi Title Search first." };
        const res = await upload(e, { pageText: String(msg.text || "").slice(0, 60000), title: String(msg.title || "").slice(0, 200), sourceUrl: sender.tab?.url });
        await notifyApp(e, { type: "lex-ts:doc", id: res.id, kind: res.kind, capture: "page" });
        return { ok: true, kind: res.kind };
      }
      case "lex-ts:stop": {
        const t = await tasks();
        delete t[tabId];
        await saveTasks(t);
        return { ok: true };
      }
      default:
        return { ok: false, error: "Unknown request." };
    }
  })().then(sendResponse, (err) => sendResponse({ ok: false, error: String(err?.message || err) }));
  return true;
});

// A portal often opens the record in a new tab or window: carry the task over.
chrome.tabs.onCreated.addListener(async (tab) => {
  if (tab.openerTabId == null) return;
  const t = await tasks();
  const parent = t[tab.openerTabId];
  if (!parent) return;
  t[tab.id] = { ...parent, filled: [], at: Date.now() };
  await saveTasks(t);
});
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const t = await tasks();
  if (t[tabId]) {
    delete t[tabId];
    await saveTasks(t);
  }
});

// ------------------------------------------------------------- downloads
// When a download from a land-record portal finishes while a title-search task is open,
// fetch the same URL with the advocate's portal session (the browser's own cookies) and send
// the PDF to Lexifyi. If the portal does not allow that (blob/data URLs, POST-only downloads),
// the Lexifyi page is told to ask for the file to be dropped in instead.
async function entryForDownload(item) {
  const t = await tasks();
  const hostOf = (u) => {
    try {
      return new URL(u).hostname;
    } catch {
      return "";
    }
  };
  const hosts = [hostOf(item.referrer), hostOf(item.finalUrl || item.url)];
  const candidates = Object.values(t).filter((e) => {
    const p = LEX_CONFIG.landPortals.find((x) => x.key === e.task.portal);
    return p && hosts.some((h) => h && p.hosts.includes(h));
  });
  return candidates.sort((a, b) => b.at - a.at)[0] || null;
}

chrome.downloads.onChanged.addListener(async (delta) => {
  if (!delta.state || delta.state.current !== "complete") return;
  const [item] = await chrome.downloads.search({ id: delta.id });
  if (!item) return;
  const entry = await entryForDownload(item);
  if (!entry) return;
  const fileName = String(item.filename || "").split(/[\\/]/).pop() || `${entry.task.kind || "record"}.pdf`;
  const url = item.finalUrl || item.url;
  try {
    if (!/^https:/.test(url)) throw new Error("not refetchable");
    if (item.fileSize > MAX_UPLOAD) throw new Error("too large");
    const res = await fetch(url, { credentials: "include", cache: "no-store" });
    if (!res.ok) throw new Error(`portal ${res.status}`);
    const blob = await res.blob();
    const head = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
    const isPdf = String.fromCharCode(...head) === "%PDF-";
    const isImage = /^image\/(png|jpe?g|webp)$/.test(blob.type);
    if (!isPdf && !isImage) throw new Error("not a PDF");
    const typed = isPdf ? new Blob([blob], { type: "application/pdf" }) : blob;
    const out = await upload(entry, { blob: typed, fileName: isPdf && !/\.pdf$/i.test(fileName) ? `${fileName}.pdf` : fileName, sourceUrl: url });
    await notifyApp(entry, { type: "lex-ts:doc", id: out.id, kind: out.kind, capture: "download", fileName });
  } catch (err) {
    await notifyApp(entry, { type: "lex-ts:manual", fileName, reason: String(err?.message || err) });
  }
});
