// Lexifyi Filing Assistant — side panel.
//
// Talks to two things only: the Lexifyi server the advocate paired with
// (/api/ext/v1, bearer token) and the content script in the active portal
// tab (chrome.tabs.sendMessage). Everything is rendered with textContent —
// no HTML from the portal or from Lexifyi is ever injected.
/* global LEX_CONFIG, LexMapping, LEX_BUILTIN_MAPPINGS */

const VERSION = chrome.runtime.getManifest().version;

const PAGE_KEYS = [
  ["court-selection", "Court / establishment selection", "form"],
  ["petitioner", "Petitioner / plaintiff details", "party"],
  ["respondent", "Respondent / defendant details", "party"],
  ["case-details", "Case details", "form"],
  ["act-section", "Act & section", "act"],
  ["advocate", "Advocate details", "form"],
  ["upload", "Document upload", "upload"],
  ["fee-summary", "Court fee / payment summary", "readonly"],
  ["acknowledgement", "Acknowledgement", "ack"],
  ["dashboard", "My filings list (status sync)", "status"],
  ["defect-view", "Defects / objections view", "defects"],
  ["defect-cure", "Defect cure re-upload", "upload"],
];
const PAGE = Object.fromEntries(PAGE_KEYS.map(([key, label, kind]) => [key, { key, label, kind }]));

const DOC_GROUPS = {
  main: "Plaint / Petition / Main document",
  vakalatnama: "Vakalatnama / Memo of appearance",
  affidavit: "Affidavit / Verification",
  list_of_documents: "List of documents / Index",
  annexure: "Annexures / Exhibits",
  court_fee: "Court fee proof / e-stamp",
  application: "Interim application",
  id_proof: "Party ID / authority letter",
  other: "Other",
};

const FILL_KEYS = [
  ["court.state", "Court · State"], ["court.district", "Court · District"], ["court.establishment", "Court · Establishment"], ["court.courtComplex", "Court · Complex"],
  ["case.caseType", "Case · Case type"], ["case.natureOfSuit", "Case · Nature / subject"], ["case.causeOfActionDate", "Case · Cause of action date"],
  ["case.valuation", "Case · Valuation"], ["case.courtFee", "Case · Court fee"], ["case.reliefSought", "Case · Relief sought"], ["case.urgent", "Case · Urgent"], ["case.remarks", "Case · Remarks"],
  ["advocate.name", "Advocate · Name"], ["advocate.enrollmentNo", "Advocate · Enrolment no."], ["advocate.mobile", "Advocate · Mobile"], ["advocate.email", "Advocate · Email"],
  ["party.{i}.kind", "Party · Type"], ["party.{i}.name", "Party · Name"], ["party.{i}.relation", "Party · Relation (S/o…)"], ["party.{i}.relativeName", "Party · Father/husband name"],
  ["party.{i}.age", "Party · Age"], ["party.{i}.gender", "Party · Gender"], ["party.{i}.designation", "Party · Designation"], ["party.{i}.mobile", "Party · Mobile"],
  ["party.{i}.email", "Party · Email"], ["party.{i}.address", "Party · Address"], ["party.{i}.taluka", "Party · Taluka"], ["party.{i}.district", "Party · District"],
  ["party.{i}.state", "Party · State"], ["party.{i}.pincode", "Party · PIN code"],
  ["act.{i}.act", "Act · Act name"], ["act.{i}.section", "Act · Section"],
];

const STATUS_TONE = {
  draft: "", ready: "blue", in_progress: "blue", submitted: "green", pending_scrutiny: "amber", defective: "red",
  deficit_court_fee: "red", refiled: "amber", registered: "green", rejected: "red", withdrawn: "",
};

// ------------------------------------------------------------------ state
const state = {
  settings: { baseUrl: "", token: "", user: null, autoSync: true, noticeAccepted: false },
  view: "loading", // loading | notice | setup | main | settings
  message: null, // { tone, text }
  tabId: null,
  page: null, // content script describe() result, or null when not a portal tab
  serverMappings: [],
  filing: null, // GET /filings/:id
  filings: [],
  search: "",
  party: { role: "petitioner", index: 0 },
  actIndex: 0,
  overwrite: false,
  lastFill: null,
  attachBusy: null,
  ack: { suggestion: "", confirm: false, busy: false },
  sync: { lastUrl: "", result: null, busy: false },
  defects: { items: [], picked: new Set(), busy: false },
  teach: { on: false, pageKey: "", fields: [], uploads: [], match: { urlIncludes: [], textIncludes: [] }, pendingKey: "party.{i}.name", pendingGroup: "main", extra: {} },
  openedPortalSent: new Set(),
};

// --------------------------------------------------------------- helpers
function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "value") el.value = v;
    else if (k === "checked") el.checked = Boolean(v);
    else if (k === "disabled") el.disabled = Boolean(v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

function badge(text, tone) {
  return h("span", { class: `badge ${tone || ""}` }, text);
}

function note(text, tone) {
  return h("div", { class: `note ${tone || ""}` }, text);
}

function flash(text, tone = "info") {
  state.message = { text, tone };
  render();
}

async function saveSettings() {
  await chrome.storage.local.set({ settings: state.settings });
}

function normalizeBaseUrl(raw) {
  let u;
  try {
    u = new URL(String(raw || "").trim());
  } catch {
    return null;
  }
  const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
  if (u.protocol !== "https:" && !(local && u.protocol === "http:")) return null;
  return u.origin;
}

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function api(path, { method = "GET", body, form } = {}) {
  const headers = { "X-Lexifyi-Ext-Version": VERSION };
  if (state.settings.token) headers.Authorization = `Bearer ${state.settings.token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  let res;
  try {
    res = await fetch(`${state.settings.baseUrl}/api/ext/v1${path}`, {
      method,
      headers,
      body: form || (body !== undefined ? JSON.stringify(body) : undefined),
      credentials: "omit",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(`Can't reach Lexifyi at ${state.settings.baseUrl}. Check your internet connection.`, 0);
  }
  const payload = await res.json().catch(() => null);
  if (res.status === 401 && state.settings.token) {
    state.settings.token = "";
    state.settings.user = null;
    await saveSettings();
    state.view = "setup";
    state.message = { tone: "err", text: payload?.error?.message || "This extension was unpaired. Pair it again." };
    render();
  }
  if (!res.ok || !payload) throw new ApiError(payload?.error?.message || `Lexifyi returned an error (${res.status}).`, res.status);
  return payload.data;
}

async function activeTabId() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab ? tab.id : null;
}

async function toTab(msg) {
  if (state.tabId === null) throw new Error("No active tab.");
  return chrome.tabs.sendMessage(state.tabId, msg);
}

function allMappings() {
  const server = state.serverMappings.map((m) => ({ portal: m.portal, pageKey: m.pageKey, version: m.version, mapping: m.mapping, source: "lexifyi" }));
  // Built-ins only for pages the server hasn't got an active mapping for.
  const builtins = (LEX_BUILTIN_MAPPINGS || []).filter((b) => !server.some((s) => s.portal === b.portal && s.pageKey === b.pageKey));
  const list = [...server, ...builtins];
  const draft = teachMapping();
  if (state.teach.pageKey && (draft.fields.length || draft.uploads.length || draft.status || draft.defects || draft.ack)) {
    list.unshift({ portal: state.page?.portalKey, pageKey: state.teach.pageKey, version: "draft", mapping: draft, source: "draft" });
  }
  return list;
}

function currentMapping() {
  if (!state.page || !state.page.pageKey) return null;
  return allMappings().find((m) => m.pageKey === state.page.pageKey && (m.portal === state.page.portalKey || !m.portal) && String(m.version) === String(state.page.mappingVersion)) || null;
}

function toBase64(bytes) {
  let s = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) s += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
  return btoa(s);
}

// ------------------------------------------------------------ lifecycle
async function init() {
  const stored = await chrome.storage.local.get(["settings", "selectedFilingId"]);
  state.settings = { ...state.settings, ...(stored.settings || {}) };
  if (!state.settings.noticeAccepted) state.view = "notice";
  else if (!state.settings.token || !state.settings.baseUrl) state.view = "setup";
  else state.view = "main";
  render();

  chrome.tabs.onActivated.addListener(() => refreshPage());
  chrome.tabs.onUpdated.addListener((tabId, info) => {
    if (tabId === state.tabId && info.status === "complete") refreshPage();
  });
  chrome.runtime.onMessage.addListener((msg, sender) => {
    if (sender.id !== chrome.runtime.id) return;
    if (msg?.type === "lex:page-ready" && sender.tab && sender.tab.id === state.tabId) refreshPage();
    if (msg?.type === "lex:picked") onPicked(msg);
  });
  document.getElementById("settings-btn").addEventListener("click", () => {
    state.view = state.view === "settings" ? "main" : "settings";
    render();
  });

  if (state.view === "main") await startMain(stored.selectedFilingId);
}

async function startMain(selectedFilingId) {
  try {
    const me = await api("/me");
    state.settings.user = me.user;
    await saveSettings();
  } catch (err) {
    if (err.status !== 401) flash(err.message, "err");
    if (err.status === 401) return;
  }
  await loadMappings();
  if (selectedFilingId) await selectFiling(selectedFilingId, { quiet: true });
  await refreshPage();
  if (!state.filing) await searchFilings("");
}

async function loadMappings() {
  const lists = await Promise.all(
    LEX_CONFIG.portals.map((p) => api(`/mappings?portal=${encodeURIComponent(p.key)}`).catch(() => []))
  );
  state.serverMappings = lists.flat();
}

async function refreshPage() {
  state.tabId = await activeTabId();
  try {
    state.page = await toTab({ type: "lex:describe", mappings: allMappings() });
  } catch {
    state.page = null;
  }
  // Keep the party selector in step with the page.
  const kind = state.page?.pageKey && PAGE[state.page.pageKey]?.kind;
  if (kind === "party" && state.page.pageKey !== state.party.role) state.party = { role: state.page.pageKey, index: 0 };
  render();
  maybeAutoSync();
  maybeReadAck();
}

// -------------------------------------------------------------- actions
async function pair(baseUrlRaw, code, label) {
  const baseUrl = normalizeBaseUrl(baseUrlRaw);
  if (!baseUrl) return flash("Enter your Lexifyi address, e.g. https://lexifyi.vercel.app", "err");
  state.settings.baseUrl = baseUrl;
  state.settings.token = "";
  try {
    const res = await api("/pair", { method: "POST", body: { code, label, extensionVersion: VERSION } });
    state.settings.token = res.token;
    state.settings.user = res.user;
    await saveSettings();
    state.view = "main";
    state.message = { tone: "ok", text: `Paired as ${res.user.name}.` };
    render();
    await startMain(null);
  } catch (err) {
    flash(err.message, "err");
  }
}

async function unpair() {
  try {
    await api("/me", { method: "DELETE" });
  } catch {
    /* revoke from Lexifyi if this fails */
  }
  state.settings.token = "";
  state.settings.user = null;
  await saveSettings();
  await chrome.storage.local.remove("selectedFilingId");
  state.filing = null;
  state.view = "setup";
  state.message = { tone: "info", text: "Unpaired. The key was deleted from this browser." };
  render();
}

let searchTimer = null;
async function searchFilings(q) {
  state.search = q;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(async () => {
    try {
      state.filings = await api(`/filings?q=${encodeURIComponent(q)}`);
      render();
    } catch (err) {
      flash(err.message, "err");
    }
  }, q ? 300 : 0);
}

async function selectFiling(id, { quiet } = {}) {
  try {
    state.filing = await api(`/filings/${id}`);
    await chrome.storage.local.set({ selectedFilingId: id });
    state.party = { role: state.page?.pageKey === "respondent" ? "respondent" : "petitioner", index: 0 };
    state.actIndex = 0;
    state.lastFill = null;
    state.defects = { items: [], picked: new Set(), busy: false };
    render();
    maybeReadAck();
  } catch (err) {
    state.filing = null;
    await chrome.storage.local.remove("selectedFilingId");
    if (!quiet) flash(err.message, "err");
    render();
  }
}

async function reloadFiling() {
  if (state.filing) await selectFiling(state.filing.filing.id, { quiet: true });
}

async function sendEvent(body) {
  return api(`/filings/${state.filing.filing.id}/events`, { method: "POST", body });
}

async function noteOpenedPortal() {
  const f = state.filing?.filing;
  if (!f || state.openedPortalSent.has(f.id)) return;
  state.openedPortalSent.add(f.id);
  if (["draft", "ready"].includes(f.status)) {
    await sendEvent({ kind: "opened_portal" }).catch(() => {});
  }
}

async function fillPage() {
  const m = currentMapping();
  if (!m || !state.filing) return;
  const kind = PAGE[state.page.pageKey]?.kind;
  const ctx = kind === "act" ? { role: "act", index: state.actIndex } : { role: state.party.role, index: state.party.index };
  try {
    const res = await toTab({ type: "lex:fill", mapping: m.mapping, values: state.filing.values, ctx, overwrite: state.overwrite });
    if (!res?.ok) return flash(res?.error || "Couldn't fill this page.", "err");
    state.lastFill = { results: res.results, ctx, pageKey: state.page.pageKey };
    render();
    await noteOpenedPortal();
    const filled = res.results.filter((r) => r.status === "filled").length;
    const who =
      kind === "party" ? ` (${state.party.role} ${state.party.index + 1})` : kind === "act" ? ` (Act row ${state.actIndex + 1})` : "";
    sendEvent({ kind: "filled", pageKey: state.page.pageKey, note: `Filled ${filled} field(s) on “${PAGE[state.page.pageKey].label}”${who}` }).catch(() => {});
  } catch (err) {
    flash(`The portal page didn't respond (${err.message}). Reload the portal tab and try again.`, "err");
  }
}

function uploadFor(mapping, doc) {
  const ups = mapping?.uploads || [];
  return ups.find((u) => u.docGroup === doc.docGroup) || ups.find((u) => u.docGroup === "any") || null;
}

async function attachDoc(doc) {
  const m = currentMapping();
  const upload = uploadFor(m?.mapping, doc);
  if (!upload) return flash(`This page has no taught upload slot for “${DOC_GROUPS[doc.docGroup] || doc.docGroup}”.`, "err");
  state.attachBusy = doc.id;
  render();
  try {
    const link = await api(`/filings/${state.filing.filing.id}/documents/${doc.id}`);
    const res = await fetch(link.url, { credentials: "omit", cache: "no-store" });
    if (!res.ok) throw new Error(`Couldn't download ${doc.name} from Lexifyi storage (${res.status}).`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const transferId = `${doc.id}-${Date.now()}`;
    await toTab({ type: "lex:attach-begin", transferId });
    const step = LEX_CONFIG.chunkSize;
    for (let i = 0, n = 0; i < bytes.length; i += step, n++) {
      const r = await toTab({ type: "lex:attach-chunk", transferId, index: n, data: toBase64(bytes.subarray(i, i + step)) });
      if (!r?.ok) throw new Error(r?.error || "Transfer failed.");
    }
    const done = await toTab({
      type: "lex:attach-end",
      transferId,
      upload,
      name: link.name || doc.name,
      mime: link.mime || "application/pdf",
      typeLabel: DOC_GROUPS[doc.docGroup] || doc.label,
    });
    if (!done?.ok) throw new Error(done?.error || "The portal didn't accept the file.");
    doc.attachState = "attached";
    await noteOpenedPortal();
    sendEvent({ kind: "attached", documentIds: [doc.id], note: `Attached “${doc.label || doc.name}” on the portal` }).catch(() => {});
    state.message = { tone: "ok", text: `“${doc.label || doc.name}” is in the upload field. Now click the portal's own Upload button.` };
  } catch (err) {
    state.message = { tone: "err", text: err.message };
  } finally {
    state.attachBusy = null;
    render();
  }
}

async function maybeAutoSync(force) {
  if (!state.page || state.page.pageKey !== "dashboard" || !state.settings.token) return;
  if (!force && (!state.settings.autoSync || state.sync.lastUrl === state.page.url)) return;
  const m = currentMapping();
  if (!m?.mapping?.status) return;
  state.sync = { ...state.sync, busy: true, lastUrl: state.page.url };
  render();
  try {
    const known = await api("/known");
    const knownSet = new Set(known.map((k) => k.efilingNo));
    const read = await toTab({ type: "lex:read-status", config: m.mapping.status });
    if (!read?.ok) throw new Error(read?.error || "Couldn't read the filing list.");
    // Only rows Lexifyi already tracks ever leave this browser.
    const rows = read.rows.filter((r) => knownSet.has(r.efilingNo));
    const result = rows.length ? await api("/status-sync", { method: "POST", body: { portal: state.page.portalKey, rows } }) : { matched: 0, changed: 0, unrecognised: [] };
    state.sync = { ...state.sync, busy: false, result: { ...result, seen: read.rows.length, at: new Date() } };
    if (state.filing) await reloadFiling();
  } catch (err) {
    state.sync = { ...state.sync, busy: false, result: { error: err.message } };
  }
  render();
}

async function maybeReadAck() {
  if (!state.page || state.page.pageKey !== "acknowledgement" || !state.filing) return;
  const m = currentMapping();
  try {
    const r = await toTab({ type: "lex:read-ack", config: m?.mapping?.ack });
    if (r?.ok && r.suggestion && !state.ack.suggestion) {
      state.ack.suggestion = r.suggestion;
      render();
    }
  } catch {
    /* ignore */
  }
}

async function confirmSubmitted(efilingNo) {
  state.ack.busy = true;
  render();
  try {
    await sendEvent({ kind: "submitted", efilingNo: efilingNo.trim() });
    state.message = { tone: "ok", text: `Saved e-filing no. ${efilingNo.trim()} to Lexifyi. Now save the acknowledgement PDF below.` };
    state.ack.confirm = false;
    await reloadFiling();
  } catch (err) {
    state.message = { tone: "err", text: err.message };
  } finally {
    state.ack.busy = false;
    render();
  }
}

async function uploadAck(file) {
  if (!file) return;
  if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") return flash("Choose the acknowledgement PDF.", "err");
  const form = new FormData();
  form.append("file", file, file.name);
  try {
    await api(`/filings/${state.filing.filing.id}/ack`, { method: "POST", form });
    state.message = { tone: "ok", text: "Acknowledgement saved to the matter's documents." };
    await reloadFiling();
  } catch (err) {
    state.message = { tone: "err", text: err.message };
  }
  render();
}

async function captureDefects() {
  const m = currentMapping();
  try {
    const r = await toTab({ type: "lex:read-defects", config: m?.mapping?.defects });
    if (!r?.ok) return flash(r?.error || "Couldn't read defects.", "err");
    state.defects = { items: r.items, picked: new Set(r.items.map((_, i) => i)), busy: false };
    render();
  } catch (err) {
    flash(err.message, "err");
  }
}

async function saveDefects() {
  const items = state.defects.items.filter((_, i) => state.defects.picked.has(i)).map((description) => ({ description: description.slice(0, 2000) }));
  if (!items.length) return;
  state.defects.busy = true;
  render();
  try {
    const r = await api(`/filings/${state.filing.filing.id}/defects`, { method: "POST", body: { items } });
    state.message = { tone: "ok", text: `${r.added} defect(s) saved to Lexifyi${r.skipped ? `, ${r.skipped} already there` : ""}. Fix them in Lexifyi, then come back to the re-upload page.` };
    state.defects = { items: [], picked: new Set(), busy: false };
    await reloadFiling();
  } catch (err) {
    state.message = { tone: "err", text: err.message };
    state.defects.busy = false;
  }
  render();
}

// ------------------------------------------------------------ teach mode
function teachMapping() {
  const t = state.teach;
  const kind = PAGE[t.pageKey]?.kind;
  const m = {
    match: t.match,
    repeat: kind === "party" ? t.pageKey : kind === "act" ? "act" : null,
    fields: t.fields,
    uploads: t.uploads,
  };
  if (kind === "status" && t.extra.rowSelector) m.status = { rowSelector: t.extra.rowSelector, efilingNoCell: t.extra.efilingNoCell || "", statusCell: t.extra.statusCell || "" };
  if (kind === "defects" && t.extra.itemSelector) m.defects = { itemSelector: t.extra.itemSelector };
  if (kind === "ack") m.ack = { textSelector: t.extra.textSelector || "body" };
  return m;
}

async function startTeach(pageKey) {
  state.teach = { ...state.teach, on: true, pageKey, fields: [], uploads: [], extra: {} };
  // Start from the existing mapping for this page, if any, so re-teaching edits it.
  const existing = allMappings().find((m) => m.pageKey === pageKey && m.portal === state.page?.portalKey && m.source !== "draft");
  if (existing) {
    state.teach.fields = JSON.parse(JSON.stringify(existing.mapping.fields || []));
    state.teach.uploads = JSON.parse(JSON.stringify(existing.mapping.uploads || []));
    state.teach.match = JSON.parse(JSON.stringify(existing.mapping.match || { urlIncludes: [], textIncludes: [] }));
    Object.assign(state.teach.extra, existing.mapping.status || {}, existing.mapping.defects || {}, existing.mapping.ack || {});
  }
  try {
    const r = await toTab({ type: "lex:teach", on: false });
    if (!existing && r?.match) state.teach.match = r.match;
  } catch {
    flash("Open the portal page you want to teach in this tab first.", "err");
  }
  render();
}

async function armPicker(on) {
  try {
    await toTab({ type: "lex:teach", on });
    state.teach.picking = on;
  } catch (err) {
    flash(err.message, "err");
  }
  render();
}

function onPicked(msg) {
  if (!state.teach.on) return;
  state.teach.picking = false;
  toTab({ type: "lex:teach", on: false }).catch(() => {});
  if (msg.error) return flash(msg.error, "err");
  const info = msg.info;
  if (state.teach.pickTypeFor !== undefined) {
    const idx = state.teach.pickTypeFor;
    state.teach.pickTypeFor = undefined;
    if (info.kind !== "select") return flash("That isn't a dropdown.", "err");
    if (idx === "all") state.teach.uploads.forEach((u) => (u.typeTarget = info.target));
    else if (state.teach.uploads[idx]) state.teach.uploads[idx].typeTarget = info.target;
    return render();
  }
  if (info.kind === "file") {
    state.teach.uploads.push({ docGroup: state.teach.pendingGroup, target: info.target, label: info.label || undefined });
  } else {
    const key = state.teach.pendingKey;
    state.teach.fields = state.teach.fields.filter((f) => f.key !== key);
    const field = { key, target: info.target, kind: ["select", "checkbox", "radio", "textarea", "date"].includes(info.kind) ? info.kind : "text", label: info.label || key };
    if (field.kind === "select" && /district|taluka|establishment|court/i.test(key)) field.waitForOptionsMs = 4000;
    if (/Date$/.test(key) && field.kind === "text") field.dateFormat = "dd-mm-yyyy";
    state.teach.fields.push(field);
  }
  render();
}

async function saveTeach(activate) {
  const t = state.teach;
  if (!state.page?.portalKey) return flash("Open the portal page first.", "err");
  try {
    const saved = await api("/mappings", {
      method: "POST",
      body: { portal: state.page.portalKey, pageKey: t.pageKey, mapping: teachMapping(), activate, notes: `Taught with the extension on ${new Date().toLocaleDateString("en-IN")}` },
    });
    state.message = { tone: "ok", text: `Saved “${PAGE[t.pageKey].label}” v${saved.version} as ${saved.status}.${saved.status === "draft" ? " A Senior Advocate or Admin can activate it in Lexifyi → E-Filing → Portal mappings." : ""}` };
    state.teach = { ...state.teach, on: false, fields: [], uploads: [], extra: {} };
    await loadMappings();
    await refreshPage();
  } catch (err) {
    flash(err.message, "err");
  }
}

// ---------------------------------------------------------------- views
function viewNotice() {
  let accepted = false;
  const btn = h("button", { class: "btn full", disabled: true, onclick: async () => {
    state.settings.noticeAccepted = true;
    await saveSettings();
    state.view = "setup";
    render();
  } }, "Continue");
  return [
    h("div", { class: "card" },
      h("h2", {}, "Before you start"),
      h("div", { class: "col" },
        h("p", { class: "muted" }, "The Filing Assistant copies details you prepared in Lexifyi into the e-filing portal's forms and places your PDFs in its upload fields."),
        h("ul", { class: "small", style: "margin:0;padding-left:18px;line-height:1.6" },
          h("li", {}, "You log in to the portal yourself. The assistant never sees, stores or sends your password, CAPTCHA or OTPs, and never reads cookies."),
          h("li", {}, "It never clicks Submit, Final Submit, Pay, e-Sign, Verify or Login — you do those."),
          h("li", {}, "It only fills empty fields unless you tick Overwrite, and highlights everything it touched."),
          h("li", {}, "You remain responsible for checking every field and document before you submit.")),
        h("label", { class: "row small" },
          h("input", { type: "checkbox", onchange: (e) => { accepted = e.target.checked; btn.disabled = !accepted; } }),
          "I understand and will check everything on the portal before submitting."),
        btn)),
  ];
}

function viewSetup() {
  const url = h("input", { type: "url", placeholder: "https://your-lexifyi-address", value: state.settings.baseUrl || "" });
  const code = h("input", { type: "text", placeholder: "ABCDE-FGH23", class: "mono", autocomplete: "off", spellcheck: "false" });
  const label = h("input", { type: "text", value: `${navigator.userAgent.includes("Edg/") ? "Edge" : "Chrome"} on ${navigator.platform || "this computer"}` });
  return [
    h("div", { class: "card" },
      h("h2", {}, "Pair with Lexifyi"),
      h("div", { class: "col" },
        h("p", { class: "muted" }, "In Lexifyi open E-Filing → Extension, make a pairing code, and enter it here. Codes work once and expire in 10 minutes."),
        h("label", { class: "f" }, "Lexifyi address", url),
        h("label", { class: "f" }, "Pairing code", code),
        h("label", { class: "f" }, "Name for this browser", label),
        h("button", { class: "btn full", onclick: () => pair(url.value, code.value, label.value) }, "Pair"))),
  ];
}

function viewSettings() {
  const s = state.settings;
  return [
    h("div", { class: "card" },
      h("h2", {}, "Settings"),
      h("dl", { class: "kv" },
        h("dt", {}, "Lexifyi"), h("dd", {}, s.baseUrl || "—"),
        h("dt", {}, "Paired as"), h("dd", {}, s.user ? `${s.user.name} (${s.user.email})` : "—"),
        h("dt", {}, "Version"), h("dd", {}, VERSION)),
      h("div", { class: "sep" }),
      h("label", { class: "row small" },
        h("input", { type: "checkbox", checked: s.autoSync, onchange: async (e) => { s.autoSync = e.target.checked; await saveSettings(); } }),
        "Sync statuses automatically when I open the portal's filing list"),
      h("div", { class: "sep" }),
      h("div", { class: "row" },
        s.baseUrl ? h("a", { class: "btn ghost sm", href: `${s.baseUrl}/efiling`, target: "_blank", rel: "noreferrer" }, "Open Lexifyi") : null,
        h("button", { class: "btn ghost sm", onclick: () => { if (confirm("Unpair this browser? You'll need a new pairing code.")) unpair(); } }, "Unpair")),
      h("p", { class: "muted small" }, "Privacy: the assistant runs only on the e-filing portal, keeps only its Lexifyi key and your choices in this browser, and sends Lexifyi only what you act on (fill notes, attach events, your confirmed e-filing number, statuses of filings Lexifyi already tracks, defects you choose to save).")),
  ];
}

function viewPageCard() {
  const p = state.page;
  let body;
  if (!p) {
    body = [h("p", { class: "muted" }, "This tab isn't an e-filing portal page. Open the portal (and log in) in this tab — the assistant wakes up there."),
      h("button", { class: "btn ghost sm", onclick: () => refreshPage() }, "Check again")];
  } else if (p.credentialPage) {
    body = [note("Login / OTP / CAPTCHA page — the assistant stays off this page. Log in yourself; it wakes up on the next page.", "info")];
  } else if (!p.pageKey) {
    body = [
      h("p", { class: "muted" }, `${p.portalLabel}: “${p.heading || p.title || "this page"}” hasn't been taught to Lexifyi yet.`),
      h("p", { class: "muted small" }, "Fill it by hand, or use “Teach this page” below so the whole firm gets it next time."),
      h("button", { class: "btn ghost sm", onclick: () => refreshPage() }, "Check again"),
    ];
  } else {
    const m = currentMapping();
    body = [
      h("div", { class: "row" }, badge(PAGE[p.pageKey]?.label || p.pageKey, "blue"),
        h("span", { class: "muted small" }, m?.source === "draft" ? "draft mapping (testing)" : m?.source === "built-in" ? "practice-portal mapping" : `mapping v${p.mappingVersion}`)),
    ];
  }
  return h("div", { class: "card" }, h("h2", {}, "This page", p ? h("span", { class: "muted small" }, p.portalLabel) : null), ...body);
}

function viewPicker() {
  const input = h("input", { type: "search", "data-keep": "search", placeholder: "Search matter, parties or e-filing no.", value: state.search, oninput: (e) => searchFilings(e.target.value) });
  return h("div", { class: "card" },
    h("h2", {}, "Choose the matter"),
    h("div", { class: "col" },
      input,
      state.filings.length === 0 ? h("p", { class: "muted" }, "No open e-filings found. Start one from the matter in Lexifyi (Matter → E-Filing).") : null,
      ...state.filings.map((f) =>
        h("button", { class: "pick", onclick: () => selectFiling(f.id) },
          h("b", {}, f.parties || f.caseNo),
          h("span", { class: "muted small" }, [f.caseNo, f.title, f.court].filter(Boolean).join(" · ")),
          h("div", { class: "row", style: "margin-top:4px" }, badge(f.statusLabel, STATUS_TONE[f.status]), f.efilingNo ? h("span", { class: "mono small" }, f.efilingNo) : null)))));
}

function viewFilingCard() {
  const { filing, checklist, reminders } = state.filing;
  return h("div", { class: "card" },
    h("h2", {}, h("span", {}, filing.parties || filing.caseNo), h("button", { class: "btn ghost sm", onclick: () => { state.filing = null; chrome.storage.local.remove("selectedFilingId"); searchFilings(""); render(); } }, "Change")),
    h("div", { class: "row small" }, badge(filing.statusLabel, STATUS_TONE[filing.status]), h("span", { class: "muted" }, [filing.caseNo, filing.title].filter(Boolean).join(" · "))),
    filing.efilingNo ? h("p", { class: "small" }, "E-filing no. ", h("span", { class: "mono" }, filing.efilingNo)) : null,
    !checklist.ready ? note(`${checklist.errors} checklist error(s) in Lexifyi — fix them there first if you can.`, "") : null,
    ...(reminders || []).slice(0, 2).map((r) => h("p", { class: "muted small", style: "margin:6px 0 0" }, "• ", r.text)),
    h("div", { class: "row", style: "margin-top:8px" },
      h("a", { class: "btn ghost sm", href: `${state.settings.baseUrl}/cases/${encodeURIComponent(filing.caseNo)}/efiling?filing=${filing.id}`, target: "_blank", rel: "noreferrer" }, "Open in Lexifyi"),
      h("button", { class: "btn ghost sm", onclick: () => reloadFiling() }, "Refresh")));
}

function viewResults() {
  const lf = state.lastFill;
  if (!lf || lf.pageKey !== state.page?.pageKey) return null;
  const icon = { filled: "✓", kept: "•", "no-value": "–", skipped: "–", "not-found": "✗", blocked: "✗", "no-option": "✗", error: "✗" };
  const counts = lf.results.reduce((a, r) => ((a[r.status] = (a[r.status] || 0) + 1), a), {});
  return h("div", { class: "col" },
    h("p", { class: "small" }, `${counts.filled || 0} filled · ${counts.kept || 0} kept as on portal · ${(counts["no-value"] || 0) + (counts.skipped || 0)} empty in Lexifyi · ${(counts["not-found"] || 0) + (counts["no-option"] || 0) + (counts.blocked || 0) + (counts.error || 0)} need you`),
    ...lf.results.map((r) => h("div", { class: `res ${r.status}` }, h("span", { class: "i" }, icon[r.status] || "?"), h("span", {}, h("b", {}, r.label), " — ", r.detail || r.status))),
    h("button", { class: "btn ghost sm", onclick: () => toTab({ type: "lex:clear" }).catch(() => {}) }, "Clear highlights"));
}

function viewFillCard() {
  const kind = PAGE[state.page.pageKey]?.kind;
  const f = state.filing.filing;
  const controls = [];
  if (kind === "party") {
    const role = state.party.role;
    const names = f.partyNames[role] || [];
    controls.push(h("label", { class: "f" }, `Which ${role}?`,
      h("select", { onchange: (e) => { state.party.index = Number(e.target.value); state.lastFill = null; render(); } },
        ...names.map((n, i) => h("option", { value: i, selected: i === state.party.index ? "selected" : null }, `${i + 1}. ${n || "(no name)"}`)))));
    if (names.length > 1) controls.push(h("p", { class: "muted small" }, `Fill one ${role}, click the portal's own Add/Save button, then choose the next one here.`));
  }
  if (kind === "act") {
    controls.push(h("label", { class: "f" }, "Which Act row?",
      h("select", { onchange: (e) => { state.actIndex = Number(e.target.value); state.lastFill = null; render(); } },
        ...(f.actNames.length ? f.actNames : ["(no Acts in Lexifyi)"]).map((n, i) => h("option", { value: i, selected: i === state.actIndex ? "selected" : null }, `${i + 1}. ${n}`)))));
  }
  controls.push(h("label", { class: "row small" }, h("input", { type: "checkbox", checked: state.overwrite, onchange: (e) => { state.overwrite = e.target.checked; } }), "Overwrite values already on the portal"));
  const next =
    state.lastFill && kind === "party" && state.party.index < (f.partyNames[state.party.role] || []).length - 1
      ? h("button", { class: "btn ghost sm", onclick: () => { state.party.index += 1; state.lastFill = null; render(); } }, `Next: ${state.party.role} ${state.party.index + 2}`)
      : state.lastFill && kind === "act" && state.actIndex < f.actNames.length - 1
        ? h("button", { class: "btn ghost sm", onclick: () => { state.actIndex += 1; state.lastFill = null; render(); } }, `Next: Act row ${state.actIndex + 2}`)
        : null;
  return h("div", { class: "card" },
    h("h2", {}, "Fill this page"),
    h("div", { class: "col" }, ...controls,
      h("button", { class: "btn full", onclick: fillPage }, "Fill this page"),
      next,
      viewResults(),
      h("p", { class: "muted small" }, "Check the highlighted fields. Green = filled, amber = kept/needs you, red = couldn't fill.")));
}

function viewAttachCard() {
  const isCure = state.page.pageKey === "defect-cure";
  const m = currentMapping();
  let docs = state.filing.documents;
  if (isCure) {
    const cures = docs.filter((d) => d.defectId);
    if (cures.length) docs = cures;
  }
  const next = docs.find((d) => d.attachState === "pending" && uploadFor(m?.mapping, d));
  return h("div", { class: "card" },
    h("h2", {}, isCure ? "Attach cured documents" : "Attach documents"),
    docs.length === 0 ? h("p", { class: "muted" }, "No documents in this filing pack. Add them in Lexifyi → Documents.") : null,
    next ? h("button", { class: "btn full", disabled: Boolean(state.attachBusy), onclick: () => attachDoc(next) }, `Attach next: ${next.label || next.name}`) : null,
    h("div", { style: "margin-top:8px" },
      ...docs.map((d) => {
        const slot = uploadFor(m?.mapping, d);
        return h("div", { class: "doc" },
          h("div", { class: "grow" },
            h("div", { class: "name", title: d.name }, d.label || d.name),
            h("div", { class: "muted small" }, DOC_GROUPS[d.docGroup] || d.docGroup, d.size ? ` · ${(d.size / 1048576).toFixed(1)} MB` : "")),
          d.attachState !== "pending" ? badge(d.attachState === "confirmed" ? "filed" : "attached", "green") : null,
          h("button", { class: "btn ghost sm", disabled: !slot || Boolean(state.attachBusy), title: slot ? "" : "No upload slot taught for this type", onclick: () => attachDoc(d) },
            state.attachBusy === d.id ? "…" : d.attachState === "pending" ? "Attach" : "Again"));
      })),
    h("p", { class: "muted small" }, "After each attach, click the portal's own Upload / Save button. The assistant never clicks it."));
}

function viewSubmitCard(open) {
  const f = state.filing.filing;
  const no = h("input", { type: "text", class: "mono", value: state.ack.suggestion || f.efilingNo || "", placeholder: "e-filing number from the acknowledgement" });
  const confirmBox = h("input", { type: "checkbox", checked: state.ack.confirm, onchange: (e) => { state.ack.confirm = e.target.checked; saveBtn.disabled = !state.ack.confirm || state.ack.busy; } });
  const saveBtn = h("button", { class: "btn full", disabled: !state.ack.confirm || state.ack.busy, onclick: () => { if (!no.value.trim()) return flash("Enter the e-filing number.", "err"); confirmSubmitted(no.value); } }, state.ack.busy ? "Saving…" : "Save to Lexifyi");
  const fileInput = h("input", { type: "file", accept: ".pdf,application/pdf", hidden: true, onchange: (e) => uploadAck(e.target.files[0]) });
  const drop = h("div", {
    class: "drop",
    onclick: () => fileInput.click(),
    ondragover: (e) => { e.preventDefault(); drop.classList.add("over"); },
    ondragleave: () => drop.classList.remove("over"),
    ondrop: (e) => { e.preventDefault(); drop.classList.remove("over"); uploadAck(e.dataTransfer.files[0]); },
  }, state.filing.hasAck ? "✓ Acknowledgement saved — drop a new PDF to replace it" : "Drop the acknowledgement PDF here (or click to choose)");
  return h("details", { class: "card", open: open ? "open" : null },
    h("summary", {}, "Did you click Final Submit?"),
    h("div", { class: "col" },
      state.ack.suggestion ? note(`Found e-filing no. ${state.ack.suggestion} on this page — check it matches the portal.`, "info") : null,
      h("label", { class: "f" }, "E-filing number", no),
      h("label", { class: "row small" }, confirmBox, "Yes — I personally completed OTP / e-sign / payment and Final Submit, and saw the acknowledgement."),
      saveBtn,
      h("div", { class: "sep" }),
      fileInput, drop));
}

function viewSyncCard() {
  const s = state.sync;
  const r = s.result;
  return h("div", { class: "card" },
    h("h2", {}, "Status sync"),
    s.busy ? h("p", { class: "muted" }, "Reading the filing list…") : null,
    r && r.error ? note(r.error, "err") : null,
    r && !r.error
      ? note(`Checked ${r.seen} row(s) on this page; ${r.matched} are tracked in Lexifyi, ${r.changed} changed status.${r.unrecognised?.length ? ` ${r.unrecognised.length} status wording(s) weren't recognised and were saved as-is.` : ""}`, "ok")
      : null,
    h("p", { class: "muted small" }, "Only filings Lexifyi already tracks (by e-filing number) are sent — other rows never leave this browser."),
    h("button", { class: "btn ghost sm", disabled: s.busy, onclick: () => maybeAutoSync(true) }, "Sync now"));
}

function viewDefectsCard() {
  const d = state.defects;
  const f = state.filing.filing;
  return h("div", { class: "card" },
    h("h2", {}, "Defects on this page"),
    note(`Saving to: ${f.parties || f.caseNo}${f.efilingNo ? ` (${f.efilingNo})` : ""}. Make sure this page is for the same filing.`, "info"),
    d.items.length === 0
      ? h("button", { class: "btn full", style: "margin-top:8px", onclick: captureDefects }, "Capture defects from this page")
      : h("div", { class: "col", style: "margin-top:8px" },
          ...d.items.map((text, i) => h("label", { class: "row small", style: "align-items:flex-start" },
            h("input", { type: "checkbox", checked: d.picked.has(i), onchange: (e) => { if (e.target.checked) d.picked.add(i); else d.picked.delete(i); } }),
            h("span", { class: "grow" }, text))),
          h("button", { class: "btn full", disabled: d.busy, onclick: saveDefects }, d.busy ? "Saving…" : "Save selected defects to Lexifyi")));
}

function viewTeachCard() {
  const t = state.teach;
  const canActivate = ["admin", "senior_advocate"].includes(state.settings.user?.role);
  if (!t.on) {
    const sel = h("select", {}, ...PAGE_KEYS.filter(([, , kind]) => kind !== "readonly").map(([k, l]) => h("option", { value: k, selected: k === (state.page?.pageKey || "petitioner") ? "selected" : null }, l)));
    return h("details", { class: "card" },
      h("summary", {}, "Teach this page"),
      h("div", { class: "col" },
        h("p", { class: "muted small" }, "Record which portal field takes which Lexifyi value. Saved mappings help the whole firm. Best done once on a dummy filing."),
        h("label", { class: "f" }, "This portal page is", sel),
        h("button", { class: "btn ghost", onclick: () => startTeach(sel.value) }, "Start teaching")));
  }
  const kind = PAGE[t.pageKey]?.kind;
  const keys = FILL_KEYS.filter(([k]) =>
    kind === "party" ? k.startsWith("party.") : kind === "act" ? k.startsWith("act.") : !k.startsWith("party.") && !k.startsWith("act."));
  const keySel = h("select", { onchange: (e) => (t.pendingKey = e.target.value) }, ...keys.map(([k, l]) => h("option", { value: k, selected: k === t.pendingKey ? "selected" : null }, l)));
  if (!keys.some(([k]) => k === t.pendingKey)) t.pendingKey = keys[0]?.[0];
  const groupSel = h("select", { onchange: (e) => (t.pendingGroup = e.target.value) },
    h("option", { value: "any", selected: t.pendingGroup === "any" ? "selected" : null }, "Any document (one upload box for all)"),
    ...Object.entries(DOC_GROUPS).map(([k, l]) => h("option", { value: k, selected: k === t.pendingGroup ? "selected" : null }, l)));
  const textInput = (key, label, placeholder) =>
    h("label", { class: "f" }, label, h("input", { type: "text", class: "mono", value: t.extra[key] || "", placeholder, oninput: (e) => (t.extra[key] = e.target.value) }));

  return h("div", { class: "card" },
    h("h2", {}, `Teaching: ${PAGE[t.pageKey].label}`, h("button", { class: "btn ghost sm", onclick: () => { armPicker(false); state.teach.on = false; render(); } }, "Cancel")),
    h("div", { class: "col" },
      h("label", { class: "f" }, "Recognise this page when the URL contains",
        h("input", { type: "text", value: (t.match.urlIncludes || []).join(", "), oninput: (e) => (t.match.urlIncludes = e.target.value.split(",").map((s) => s.trim()).filter(Boolean)) })),
      h("label", { class: "f" }, "…and the page shows this text",
        h("input", { type: "text", value: (t.match.textIncludes || []).join(", "), oninput: (e) => (t.match.textIncludes = e.target.value.split(",").map((s) => s.trim()).filter(Boolean)) })),
      ["form", "party", "act"].includes(kind)
        ? h("div", { class: "col" },
            h("label", { class: "f" }, "Lexifyi field", keySel),
            h("button", { class: `btn ${t.picking ? "" : "ghost"}`, onclick: () => armPicker(!t.picking) }, t.picking ? "Now click that field on the page… (click here to stop)" : "Pick it on the page"),
            ...t.fields.map((f, i) => h("div", { class: "row small" },
              h("span", { class: "grow" }, h("b", {}, FILL_KEYS.find(([k]) => k === f.key)?.[1] || f.key), " → ", h("span", { class: "mono" }, f.target), ` (${f.kind})`),
              h("button", { class: "btn ghost sm", onclick: () => { t.fields.splice(i, 1); render(); } }, "✕"))))
        : null,
      kind === "upload"
        ? h("div", { class: "col" },
            h("label", { class: "f" }, "Upload slot for", groupSel),
            h("button", { class: `btn ${t.picking ? "" : "ghost"}`, onclick: () => armPicker(!t.picking) }, t.picking ? "Now click the file-upload field… (click to stop)" : "Pick the file field on the page"),
            ...t.uploads.map((u, i) => h("div", { class: "col small", style: "border-top:1px solid var(--line);padding-top:6px" },
              h("div", { class: "row" }, h("span", { class: "grow" }, h("b", {}, u.docGroup === "any" ? "Any document" : DOC_GROUPS[u.docGroup]), " → ", h("span", { class: "mono" }, u.target)),
                h("button", { class: "btn ghost sm", onclick: () => { t.uploads.splice(i, 1); render(); } }, "✕")),
              h("div", { class: "row" },
                h("button", { class: "btn ghost sm", onclick: () => { t.pickTypeFor = i; armPicker(true); } }, u.typeTarget ? "Change type dropdown" : "Has a document-type dropdown?"),
                u.typeTarget ? h("input", { type: "text", placeholder: "Option to choose (e.g. Plaint)", value: u.typeValue || "", oninput: (e) => (u.typeValue = e.target.value || undefined) }) : null))))
        : null,
      kind === "status"
        ? h("div", { class: "col" },
            textInput("rowSelector", "Row selector (CSS)", "table#list tbody tr"),
            textInput("efilingNoCell", "E-filing no. cell (CSS, inside a row)", "td:nth-child(2)"),
            textInput("statusCell", "Status cell (CSS, inside a row)", "td:nth-child(6)"),
            h("p", { class: "muted small" }, "Ask whoever maintains Lexifyi if you're unsure — these can also be imported as JSON in Lexifyi."))
        : null,
      kind === "defects" ? textInput("itemSelector", "Each defect (CSS)", "#defects li") : null,
      kind === "ack" ? textInput("textSelector", "Area containing the e-filing number (CSS)", "body") : null,
      h("details", {}, h("summary", { class: "small" }, "Preview JSON"), h("pre", { class: "json" }, JSON.stringify(teachMapping(), null, 2))),
      h("div", { class: "row" },
        h("button", { class: "btn ghost sm", onclick: () => refreshPage() }, "Test on this page"),
        h("button", { class: "btn sm", onclick: () => saveTeach(false) }, "Save as draft"),
        canActivate ? h("button", { class: "btn sm", onclick: () => saveTeach(true) }, "Save & activate") : null)));
}

function viewMain() {
  const parts = [viewPageCard()];
  if (!state.filing) {
    parts.push(viewPicker());
  } else {
    parts.push(viewFilingCard());
    const p = state.page;
    const kind = p && !p.credentialPage && p.pageKey ? PAGE[p.pageKey]?.kind : null;
    if (["form", "party", "act"].includes(kind)) parts.push(viewFillCard());
    if (kind === "upload") parts.push(viewAttachCard());
    if (kind === "defects") parts.push(viewDefectsCard());
    if (kind === "status") parts.push(viewSyncCard());
    parts.push(viewSubmitCard(kind === "ack"));
  }
  if (!state.filing && state.page?.pageKey === "dashboard") parts.push(viewSyncCard());
  if (state.page && !state.page.credentialPage) parts.push(viewTeachCard());
  return parts;
}

function render() {
  const app = document.getElementById("app");
  const settingsBtn = document.getElementById("settings-btn");
  settingsBtn.hidden = !state.settings.token;
  const parts = [];
  if (state.message) {
    const m = state.message;
    parts.push(h("div", { class: `note ${m.tone}`, role: m.tone === "err" ? "alert" : "status" }, m.text, " ",
      h("button", { class: "btn ghost sm", style: "margin-left:6px", onclick: () => { state.message = null; render(); } }, "OK")));
  }
  if (state.view === "loading") parts.push(h("p", { class: "muted" }, "Loading…"));
  if (state.view === "notice") parts.push(...viewNotice());
  if (state.view === "setup") parts.push(...viewSetup());
  if (state.view === "settings") parts.push(...viewSettings());
  if (state.view === "main") parts.push(...viewMain());
  // Re-rendering replaces the DOM; keep focus/caret in the field being typed in.
  const active = document.activeElement;
  const keep = active && active.dataset ? active.dataset.keep : null;
  const caret = keep && typeof active.selectionStart === "number" ? active.selectionStart : null;
  app.replaceChildren(...parts);
  if (keep) {
    const again = app.querySelector(`[data-keep="${keep}"]`);
    if (again) {
      again.focus();
      if (caret !== null && typeof again.setSelectionRange === "function") again.setSelectionRange(caret, caret);
    }
  }
}

init().catch((err) => {
  state.message = { tone: "err", text: String(err && err.message ? err.message : err) };
  render();
});
