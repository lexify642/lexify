// Lexifyi — court-sync Edge Function (eCourtsIndia API, a licensed court-data provider).
// One shared copy per CNR (court_cases + hearings + orders + listings). Reads are free; calls happen only as below.
//
// Actions (POST JSON {action, ...}):
//   listings          evening job: cause-list check by CNR for tracked CNRs that need it (next date within 7 days,
//                     unknown, or not checked for 7 days). Batches of 100.
//   status            evening job: case by CNR for tracked CNRs that need it (never fetched, hearing passed since the
//                     last fetch, or 7 days old). Skips anything fetched within court.fresh_hours.
//   lookup {cnr}      search: returns the saved copy; fetches only if Lexifyi has never fetched this CNR (1 manual check).
//   refresh {cnr, live}  Refresh: fetches only if the copy is older than court.fresh_hours (1 manual check).
//                     Live: provider fetches from the court first; once per CNR per day.
//   order {cnr, orderKey}  PDF of an order: downloaded once into Storage, then a signed link for everyone.
//   probe {cnr}       admin: show the provider's field names (to confirm the response format).
// Callers: the database cron job (header x-lexifyi-cron) or a signed-in active staff member (Bearer JWT).
// The provider key is the Edge Function secret ECOURTSINDIA_TOKEN; it never reaches the browser.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const TOKEN = Deno.env.get("ECOURTSINDIA_TOKEN") || "";
const BASE = Deno.env.get("ECOURTSINDIA_BASE") || "https://webapi.ecourtsindia.com";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

// ---------------------------------------------------------------- small helpers
const todayIST = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(iso + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const normCnr = (v: any) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const validCnr = (c: string) => /^[A-Z]{4}\d{12}$/.test(c);
function pick(o: any, paths: string[]): any {
  for (const p of paths) {
    let v = o;
    for (const k of p.split(".")) v = v == null ? undefined : v[k];
    if (v !== undefined && v !== null && v !== "") return v;
  }
  return undefined;
}
function toISODate(v: any): string | null {
  if (!v) return null;
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/); if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const t = Date.parse(s.replace(/(\d)(st|nd|rd|th)/, "$1")); if (!Number.isNaN(t)) return new Date(t + 5.5 * 3600000).toISOString().slice(0, 10);
  return null;
}
const asText = (v: any): string | null => Array.isArray(v) ? (v.map((x) => (typeof x === "object" && x ? (x.name || x.judgeName || x.act || JSON.stringify(x)) : x)).filter(Boolean).join(", ") || null) : (v == null || v === "" ? null : String(v));

type Settings = { enabled: boolean; budget: number; auto: boolean; freshH: number; manualMax: number; cCase: number; cRefresh: number; cListing: number; cOrder: number };
async function loadSettings(db: any): Promise<Settings> {
  const { data } = await db.from("app_settings").select("key, value").like("key", "court.%");
  const s = Object.fromEntries((data || []).map((r: any) => [r.key, r.value]));
  const n = (k: string, d: number) => { const v = parseInt(s[k] ?? "", 10); return Number.isFinite(v) ? v : d; };
  return { enabled: s["court.enabled"] === "true", budget: n("court.monthly_budget_paise", 200000), auto: s["court.auto_update_matters"] !== "false",
    freshH: n("court.fresh_hours", 24), manualMax: n("court.manual_checks_per_month", 100),
    cCase: n("court.cost.case_paise", 150), cRefresh: n("court.cost.refresh_paise", 15), cListing: n("court.cost.listing_paise", 30), cOrder: n("court.cost.order_pdf_paise", 0) };
}
async function spendOk(db: any, S: Settings, cost: number) {
  const { data } = await db.rpc("lx_court_month_spend");
  return (data || 0) + cost <= S.budget;
}
async function manualLeft(db: any, S: Settings) {
  const { data } = await db.rpc("lx_court_month_manual");
  return Math.max(0, S.manualMax - (data || 0));
}
async function logCall(db: any, x: { endpoint: string; cnr?: string | null; units?: number; cost: number; ok: boolean; manual?: boolean; note?: string | null; by?: string | null }) {
  await db.from("court_api_calls").insert({ endpoint: x.endpoint, cnr: x.cnr ?? null, units: x.units ?? 1, cost_paise: x.ok ? x.cost : 0, ok: x.ok, manual: !!x.manual, note: x.note?.slice(0, 300) ?? null, called_by: x.by ?? null });
}
async function provider(method: string, path: string, body?: unknown, raw = false) {
  const res = await fetch(BASE + path, { method, headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json", Accept: raw ? "*/*" : "application/json" }, body: body ? JSON.stringify(body) : undefined });
  if (raw) return { ok: res.ok, status: res.status, bytes: res.ok ? new Uint8Array(await res.arrayBuffer()) : null, type: res.headers.get("content-type") || "" };
  const text = await res.text();
  let data: any = null; try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 500) }; }
  return { ok: res.ok, status: res.status, data };
}
async function notify(db: any, matterId: string, kind: string, title: string, body: string, url: string, ref: string) {
  const { data: rec } = await db.rpc("lx_matter_recipients", { p_matter: matterId });
  const rows = (rec || []).map((r: any) => ({ user_id: r.uid, kind, title, body, url, matter_id: matterId, ref_key: `${ref}:${r.uid}` }));
  if (rows.length) await db.from("notifications").upsert(rows, { onConflict: "ref_key", ignoreDuplicates: true });
}
const freshEnough = (row: any, S: Settings) => row?.fetched_at && Date.now() - Date.parse(row.fetched_at) < S.freshH * 3600000;

// ---------------------------------------------------------------- provider response -> our rows
function parseCase(d: any) {
  const c = pick(d, ["data.courtCaseData", "courtCaseData", "data"]) || {};
  const e = pick(d, ["data.entityInfo", "entityInfo"]) || {};
  const row = {
    case_status: asText(pick(c, ["caseStatus", "status"])),
    next_hearing_date: toISODate(pick(c, ["nextHearingDate"]) ?? pick(e, ["nextDateOfHearing"])),
    last_hearing_date: toISODate(pick(c, ["lastHearingDate"]) ?? pick(e, ["lastDateOfHearing"])),
    purpose: asText(pick(c, ["purpose", "purposeOfListing", "stage"])),
    court_no: asText(pick(c, ["courtNo", "courtNumber"])),
    court_name: asText(pick(c, ["courtName"])),
    judges: asText(pick(c, ["judges", "judge"])),
    case_number: asText(pick(c, ["caseNumber", "cnrCaseNumber"])),
    case_type: asText(pick(c, ["caseType"])),
    filing_number: asText(pick(c, ["filingNumber"])),
    filing_date: toISODate(pick(c, ["filingDate"])),
    registration_number: asText(pick(c, ["registrationNumber"])),
    registration_date: toISODate(pick(c, ["registrationDate"])),
    petitioners: asText(pick(c, ["petitioners"])),
    respondents: asText(pick(c, ["respondents"])),
    acts: asText(pick(c, ["actsAndSections", "provisions"])),
    provider_modified_at: pick(e, ["dateModified"]) || pick(d, ["data.dateModified", "dateModified"]) || null,
  };
  // Hearings: historyOfCaseHearings (judge, hearingDate, businessOnDate, purposeOfListing) + businessOnDateEntries (business, nextHearingDate)
  const hist: any[] = pick(c, ["historyOfCaseHearings"]) || pick(d, ["data.historyOfCaseHearings"]) || [];
  const bod: any[] = pick(c, ["businessOnDateEntries"]) || pick(d, ["data.businessOnDateEntries", "businessOnDateEntries"]) || [];
  const byDate = new Map<string, any>();
  for (const h of Array.isArray(hist) ? hist : []) {
    const dt = toISODate(pick(h, ["hearingDate", "businessOnDate", "date"])); if (!dt) continue;
    byDate.set(dt, { hearing_date: dt, judge: asText(pick(h, ["judge"])), purpose: asText(pick(h, ["purposeOfListing", "purpose"])), business: null, next_date: null });
  }
  for (const b of Array.isArray(bod) ? bod : []) {
    const dt = toISODate(pick(b, ["businessOnDate", "date", "hearingDate"])); if (!dt) continue;
    const cur = byDate.get(dt) || { hearing_date: dt, judge: null, purpose: null, business: null, next_date: null };
    cur.business = asText(pick(b, ["business", "businessText"])) ?? cur.business;
    cur.next_date = toISODate(pick(b, ["nextHearingDate", "nextDate"])) ?? cur.next_date;
    cur.purpose = cur.purpose ?? asText(pick(b, ["purposeOfListing", "purpose"]));
    byDate.set(dt, cur);
  }
  // Orders: interimOrders / judgmentOrders (orderUrl) + files.files[] (markdownContent)
  const orders = new Map<string, any>();
  const addOrder = (o: any, kind: string) => {
    const key = String(pick(o, ["fileName", "filename", "name", "orderUrl", "url"]) || "").split("/").pop();
    if (!key) return;
    const prev = orders.get(key) || {};
    orders.set(key, { order_key: key, kind: prev.kind || kind, order_date: prev.order_date || toISODate(pick(o, ["orderDate", "date"])), title: prev.title || asText(pick(o, ["orderName", "title", "description", "orderType"])), text_md: prev.text_md || (pick(o, ["markdownContent"]) ?? null) });
  };
  for (const o of pick(c, ["interimOrders"]) || []) addOrder(o, "interim");
  for (const o of pick(c, ["judgmentOrders"]) || []) addOrder(o, "judgment");
  for (const f of pick(d, ["data.files.files", "files.files"]) || []) addOrder(f, "order");
  // keep the record without order texts
  const data = d?.data ? { ...d.data, files: undefined } : null;
  return { row, hearings: [...byDate.values()], orders: [...orders.values()], data };
}
function parseListing(l: any) {
  return {
    list_date: toISODate(pick(l, ["date", "causelistDate", "listDate", "hearingDate"])),
    listing_no: asText(pick(l, ["listingNo", "itemNo", "serialNo", "srNo"])) || "",
    court_no: asText(pick(l, ["courtNo", "courtNumber"])),
    court_name: asText(pick(l, ["courtName"])),
    judge: asText(pick(l, ["judge", "judges"])),
    list_type: asText(pick(l, ["listType", "causelistType"])),
  };
}
const disposedRx = /dispos|decided|closed|withdrawn|dismissed/i;

// ---------------------------------------------------------------- fetch one CNR into the shared copy
async function fetchCase(db: any, S: Settings, cnr: string, how: "evening" | "search" | "refresh" | "live", by: string | null, prev: any) {
  const manual = how !== "evening";
  const cost = S.cCase + (how === "live" ? S.cRefresh : 0);
  if (!(await spendOk(db, S, cost))) return { error: "Lexifyi's monthly court-data limit is reached. The saved copy is shown." };
  if (how === "live") {
    const rf = await provider("POST", `/api/partner/case/${cnr}/refresh`);
    await logCall(db, { endpoint: "case/refresh (live)", cnr, cost: S.cRefresh, ok: rf.ok, manual: false, note: rf.ok ? null : `HTTP ${rf.status}`, by });
  }
  const r = await provider("GET", `/api/partner/case/${cnr}`);
  await logCall(db, { endpoint: "case", cnr, cost: S.cCase, ok: r.ok, manual, note: r.ok ? how : `HTTP ${r.status}`, by });
  if (!r.ok) {
    if (prev) await db.from("court_cases").update({ last_error: `HTTP ${r.status}` }).eq("cnr", cnr);
    return { error: r.status === 404 ? "The provider has no case with this CNR." : `Provider error ${r.status}.` };
  }
  const P = parseCase(r.data);
  await db.from("court_cases").upsert({ cnr, ...P.row, data: P.data, fetched_at: new Date().toISOString(), fetched_how: how, last_error: null,
    live_refreshed_on: how === "live" ? todayIST() : prev?.live_refreshed_on ?? null, refresh_requested_at: prev?.refresh_requested_at ?? null }, { onConflict: "cnr" });
  if (P.hearings.length) await db.from("court_case_hearings").upsert(P.hearings.map((h) => ({ cnr, ...h })), { onConflict: "cnr,hearing_date" });
  if (P.orders.length) {
    for (const o of P.orders) {
      await db.from("court_case_orders").upsert({ cnr, ...o, fetched_at: new Date().toISOString() }, { onConflict: "cnr,order_key", ignoreDuplicates: false });
    }
  }
  await applyToMatters(db, S, cnr, P.row, prev);
  return { ok: true, row: P.row };
}

// Update every matter with this CNR (all advocates / firms using the shared copy) and send alerts.
async function applyToMatters(db: any, S: Settings, cnr: string, row: any, prev: any) {
  const { data: ms } = await db.from("lx_tracked_matters").select("*").eq("cnr", cnr);
  const today = todayIST();
  for (const m of ms || []) {
    if (row.next_hearing_date && row.next_hearing_date >= today && row.next_hearing_date !== m.hearing_date) {
      if (S.auto) await db.from("matters").update({ hearing_date: row.next_hearing_date, stage: row.purpose || m.stage, room: row.court_no || m.room,
        activity_summary: `Next date ${row.next_hearing_date}${row.purpose ? " for " + row.purpose : ""} (court record, eCourtsIndia)` }).eq("id", m.id);
      await notify(db, m.id, "next_date", `Next date ${row.next_hearing_date}: ${m.display_no}`,
        [row.purpose, row.court_name, row.court_no ? "Court " + row.court_no : null, S.auto ? null : "Not changed in Lexifyi - auto-update is off"].filter(Boolean).join(" · "),
        `/cases/${m.display_no}`, `nextdate:${m.id}:${row.next_hearing_date}`);
    }
    if (row.case_status && disposedRx.test(row.case_status) && !disposedRx.test(prev?.case_status || "")) {
      await notify(db, m.id, "case_disposed", `Court record shows ${m.display_no} as ${row.case_status}`, m.parties?.slice(0, 160) || "", `/cases/${m.display_no}`, `disposed:${m.id}`);
    }
  }
}

// ---------------------------------------------------------------- evening jobs
async function trackedByCnr(db: any) {
  const { data } = await db.from("lx_tracked_matters").select("*");
  const map = new Map<string, any[]>();
  for (const m of data || []) map.set(m.cnr, [...(map.get(m.cnr) || []), m]);
  return map;
}
async function cacheRows(db: any, cnrs: string[]) {
  const out = new Map<string, any>();
  for (let i = 0; i < cnrs.length; i += 500) {
    const { data } = await db.from("court_cases").select("cnr, fetched_at, next_hearing_date, case_status, refresh_requested_at, listing_checked_at, live_refreshed_on").in("cnr", cnrs.slice(i, i + 500));
    for (const r of data || []) out.set(r.cnr, r);
  }
  return out;
}

async function runStatus(db: any, S: Settings) {
  const tracked = await trackedByCnr(db);
  const cnrs = [...tracked.keys()];
  const cache = await cacheRows(db, cnrs);
  const today = todayIST(); const weekAgo = Date.now() - 7 * 86400000;
  const due = cnrs.filter((cnr) => {
    const c = cache.get(cnr);
    if (!c?.fetched_at) return true;                                     // never fetched
    if (freshEnough(c, S)) return false;                                 // fetched today (e.g. searched at 5 pm)
    if (Date.parse(c.fetched_at) < weekAgo) return true;                 // weekly
    const lastDate = (tracked.get(cnr) || []).map((m) => m.hearing_date).filter(Boolean).sort().pop();
    if (lastDate && lastDate < today && c.fetched_at.slice(0, 10) <= lastDate) return true; // hearing happened since
    return false;
  }).slice(0, 2000);
  let ok = 0, errors = 0, stopped = false, refreshAsked = 0;
  for (const cnr of due) {
    const prev = cache.get(cnr);
    const r: any = await fetchCase(db, S, cnr, "evening", null, prev);
    if (r.error?.includes("limit")) { stopped = true; break; }
    if (r.error) { errors++; continue; }
    ok++;
    // court record still shows the old date after the hearing -> ask the provider to fetch again (seen next evening)
    const lastDate = (tracked.get(cnr) || []).map((m) => m.hearing_date).filter(Boolean).sort().pop();
    const stale = lastDate && lastDate < today && (!r.row.next_hearing_date || r.row.next_hearing_date <= lastDate);
    if (stale && (!prev?.refresh_requested_at || Date.parse(prev.refresh_requested_at) < Date.now() - 2 * 86400000) && (await spendOk(db, S, S.cRefresh))) {
      const rf = await provider("POST", `/api/partner/case/${cnr}/refresh`);
      await logCall(db, { endpoint: "case/refresh", cnr, cost: S.cRefresh, ok: rf.ok, note: rf.ok ? "court record looked stale" : `HTTP ${rf.status}` });
      if (rf.ok) { refreshAsked++; await db.from("court_cases").update({ refresh_requested_at: new Date().toISOString(), fetched_at: new Date(Date.now() - 8 * 86400000).toISOString() }).eq("cnr", cnr); }
    }
  }
  return { tracked: cnrs.length, due: due.length, ok, errors, refreshAsked, stopped };
}

async function runListings(db: any, S: Settings) {
  const tracked = await trackedByCnr(db);
  const cnrs = [...tracked.keys()];
  const cache = await cacheRows(db, cnrs);
  const today = todayIST(); const in7 = addDays(today, 7); const weekAgo = Date.now() - 7 * 86400000;
  const due = cnrs.filter((cnr) => {
    const c = cache.get(cnr);
    const next = c?.next_hearing_date || (tracked.get(cnr) || []).map((m) => m.hearing_date).filter((d) => d && d >= today).sort()[0];
    if (!next || next < today) return true;                              // date unknown
    if (next <= in7) return true;                                        // hearing soon
    return !c?.listing_checked_at || Date.parse(c.listing_checked_at) < weekAgo; // weekly for the rest
  });
  const tomorrow = addDays(today, 1);
  let checked = 0, found = 0, updated = 0, stopped = false;
  for (let i = 0; i < due.length; i += 100) {
    const chunk = due.slice(i, i + 100);
    const cost = chunk.length * S.cListing;
    if (!(await spendOk(db, S, cost))) { stopped = true; await logCall(db, { endpoint: "causelist/cnr/batch", units: 0, cost: 0, ok: false, note: "monthly limit reached - stopped" }); break; }
    const r = await provider("POST", "/api/partner/causelist/cnr/batch", { cnrs: chunk });
    await logCall(db, { endpoint: "causelist/cnr/batch", units: chunk.length, cost, ok: r.ok, note: r.ok ? null : `HTTP ${r.status} ${JSON.stringify(r.data).slice(0, 160)}` });
    if (!r.ok) continue;
    checked += chunk.length;
    // listing_checked_at lives on court_cases; create a minimal row for CNRs never fetched
    await db.from("court_cases").upsert(chunk.map((cnr) => ({ cnr, listing_checked_at: new Date().toISOString() })), { onConflict: "cnr", ignoreDuplicates: false });
    for (const row of Array.isArray(r.data?.data) ? r.data.data : []) {
      if (!row?.nextListing) continue;
      const cnr = normCnr(row.cnr); const L = parseListing(row.nextListing);
      if (!validCnr(cnr) || !L.list_date || L.list_date < today) continue;
      found++;
      await db.from("court_listings").upsert({ cnr, ...L, raw: row.nextListing }, { onConflict: "cnr,list_date,listing_no", ignoreDuplicates: true });
      const where = [L.listing_no ? `item ${L.listing_no}` : null, L.court_no ? `Court ${L.court_no}` : null].filter(Boolean).join(", ");
      for (const m of tracked.get(cnr) || []) {
        if (S.auto && (m.hearing_date !== L.list_date || (L.court_no && m.room !== L.court_no))) {
          await db.from("matters").update({ hearing_date: L.list_date, room: L.court_no || m.room, activity_summary: `Listed ${L.list_date}${where ? " at " + where : ""} (cause list, eCourtsIndia)` }).eq("id", m.id);
          updated++;
        }
        const isTomorrow = L.list_date === tomorrow;
        await notify(db, m.id, isTomorrow ? "listing_tomorrow" : "listing_upcoming",
          `${isTomorrow ? "Listed tomorrow" : "Listed " + L.list_date}: ${m.display_no}${L.listing_no ? " - item " + L.listing_no : ""}`,
          [m.parties?.slice(0, 120), L.court_name, L.court_no ? "Court " + L.court_no : null, L.judge, L.list_type].filter(Boolean).join(" · "),
          `/cases/${m.display_no}`, `listing:${m.id}:${L.list_date}:${L.listing_no}`);
      }
    }
  }
  return { tracked: cnrs.length, due: due.length, checked, found, updated, stopped };
}

// ---------------------------------------------------------------- saved copy for the page
async function savedCopy(db: any, cnr: string) {
  const [c, h, o, l] = await Promise.all([
    db.from("court_cases").select("*").eq("cnr", cnr).maybeSingle(),
    db.from("court_case_hearings").select("*").eq("cnr", cnr).order("hearing_date", { ascending: false }),
    db.from("court_case_orders").select("order_key, order_date, kind, title, pdf_path, text_md").eq("cnr", cnr).order("order_date", { ascending: false }),
    db.from("court_listings").select("*").eq("cnr", cnr).gte("list_date", todayIST()).order("list_date"),
  ]);
  const cs = c.data ? { ...c.data, data: undefined } : null;
  return { case: cs, hearings: h.data || [], orders: (o.data || []).map((x: any) => ({ ...x, has_text: !!x.text_md, text_md: x.text_md ? x.text_md.slice(0, 20000) : null })), listings: l.data || [] };
}

// ---------------------------------------------------------------- entry
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  let by: string | null = null; let isAdmin = false; let isCron = false;
  const cronTok = req.headers.get("x-lexifyi-cron");
  if (cronTok) {
    const { data: ok } = await db.rpc("lx_check_cron_token", { p_token: cronTok });
    if (!ok) return json({ error: "not allowed" }, 403);
    isCron = true;
  } else {
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ error: "Sign in required." }, 401);
    const { data: p } = await db.from("profiles").select("id, role, is_active").eq("id", u.user.id).maybeSingle();
    if (!p?.is_active) return json({ error: "Not allowed." }, 403);
    by = p.id; isAdmin = p.role === "admin";
  }
  const S = await loadSettings(db);

  try {
    if (action === "lookup" || action === "refresh" || action === "order") {
      const cnr = normCnr(body.cnr);
      if (!validCnr(cnr)) return json({ error: "A CNR has 16 characters: 4 letters and 12 digits, e.g. MHAU010012342023." }, 400);
      const { data: prev } = await db.from("court_cases").select("*").eq("cnr", cnr).maybeSingle();
      const left = await manualLeft(db, S);
      const status = (extra: any = {}) => ({ freshHours: S.freshH, manualLeft: left, fresh: freshEnough(prev, S), ...extra });

      if (action === "order") {
        const { data: o } = await db.from("court_case_orders").select("*").eq("cnr", cnr).eq("order_key", String(body.orderKey || "")).maybeSingle();
        if (!o) return json({ error: "Order not found in the saved copy." }, 404);
        if (!o.pdf_path) {
          if (!S.enabled || !TOKEN) return json({ error: "Court data is switched off." }, 400);
          if (!(await spendOk(db, S, S.cOrder))) return json({ error: "Monthly court-data limit reached." }, 400);
          const r: any = await provider("GET", `/api/partner/case/${cnr}/order/${encodeURIComponent(o.order_key)}`, undefined, true);
          await logCall(db, { endpoint: "order pdf", cnr, cost: S.cOrder, ok: r.ok, note: r.ok ? null : `HTTP ${r.status}`, by });
          if (!r.ok || !r.bytes) return json({ error: `Could not download the order (provider ${r.status}).` }, 502);
          const path = `${cnr}/${o.order_key.replace(/[^A-Za-z0-9._-]/g, "_")}${/\.pdf$/i.test(o.order_key) ? "" : ".pdf"}`;
          const up = await db.storage.from("court-orders").upload(path, r.bytes, { contentType: r.type || "application/pdf", upsert: true });
          if (up.error) return json({ error: "Could not save the order PDF." }, 500);
          await db.from("court_case_orders").update({ pdf_path: path }).eq("cnr", cnr).eq("order_key", o.order_key);
          o.pdf_path = path;
        }
        const { data: signed } = await db.storage.from("court-orders").createSignedUrl(o.pdf_path, 600);
        return json({ url: signed?.signedUrl || null });
      }

      if (action === "lookup") {
        if (prev?.fetched_at) return json(status({ ...(await savedCopy(db, cnr)), source: "saved", fresh: freshEnough(prev, S) }));
        // never fetched: first fetch, saved for everyone (1 manual check)
        if (!S.enabled || !TOKEN) return json(status({ ...(await savedCopy(db, cnr)), source: "none", note: "Court data is switched off - nothing saved for this CNR yet." }));
        if (left <= 0) return json(status({ ...(await savedCopy(db, cnr)), source: "none", note: "This month's manual checks are used up. Track the case to have it checked every evening." }));
        const r: any = await fetchCase(db, S, cnr, "search", by, prev);
        if (r.error) return json(status({ ...(await savedCopy(db, cnr)), source: "none", note: r.error }));
        return json({ ...status({ manualLeft: left - 1 }), ...(await savedCopy(db, cnr)), source: "fetched", fresh: true });
      }

      // refresh
      const live = !!body.live;
      if (!S.enabled || !TOKEN) return json(status({ ...(await savedCopy(db, cnr)), source: "saved", note: "Court data is switched off." }));
      if (!live && freshEnough(prev, S)) return json(status({ ...(await savedCopy(db, cnr)), source: "saved", fresh: true, note: `Already up to date - checked within the last ${S.freshH} hours. No charge.` }));
      if (live && prev?.live_refreshed_on === todayIST()) return json(status({ ...(await savedCopy(db, cnr)), source: "saved", fresh: true, note: "Already fetched live from the court today. No charge." }));
      if (left <= 0) return json(status({ ...(await savedCopy(db, cnr)), source: "saved", note: "This month's manual checks are used up. The saved copy is shown." }));
      const r: any = await fetchCase(db, S, cnr, live ? "live" : "refresh", by, prev);
      if (r.error) return json(status({ ...(await savedCopy(db, cnr)), source: "saved", note: r.error }));
      return json({ ...status({ manualLeft: left - 1 }), ...(await savedCopy(db, cnr)), source: "fetched", fresh: true });
    }

    if (action === "listings" || action === "status") {
      if (!isCron && !isAdmin) return json({ error: "Only an admin can run this." }, 403);
      if (!S.enabled) return json({ error: "Court data is switched off." }, 400);
      if (!TOKEN) return json({ error: "The provider key (ECOURTSINDIA_TOKEN) is not set in Supabase yet." }, 400);
      return json(action === "listings" ? await runListings(db, S) : await runStatus(db, S));
    }

    if (action === "probe") {
      if (!isAdmin) return json({ error: "Only an admin can run this." }, 403);
      if (!TOKEN) return json({ error: "The provider key (ECOURTSINDIA_TOKEN) is not set in Supabase yet." }, 400);
      const cnr = normCnr(body.cnr);
      if (!validCnr(cnr)) return json({ error: "Give a 16-character CNR." }, 400);
      if (!(await spendOk(db, S, S.cCase + S.cListing))) return json({ error: "Monthly limit reached." }, 400);
      const c = await provider("GET", `/api/partner/case/${cnr}`); await logCall(db, { endpoint: "case (probe)", cnr, cost: S.cCase, ok: c.ok, note: c.ok ? null : `HTTP ${c.status}`, by });
      const l = await provider("POST", "/api/partner/causelist/cnr/batch", { cnrs: [cnr] }); await logCall(db, { endpoint: "causelist (probe)", cnr, cost: S.cListing, ok: l.ok, note: l.ok ? null : `HTTP ${l.status}`, by });
      const keys = (o: any, d = 0): any => (o && typeof o === "object" && d < 4 ? Object.fromEntries(Object.entries(o).slice(0, 80).map(([k, v]) => [k, Array.isArray(v) ? (v.length && typeof v[0] === "object" ? [keys(v[0], d + 1)] : "[array]") : typeof v === "object" && v ? keys(v, d + 1) : typeof v])) : typeof o);
      const parsed = c.ok ? parseCase(c.data) : null;
      return json({ caseHttp: c.status, caseParsed: parsed?.row ?? null, hearingsFound: parsed?.hearings.length ?? 0, ordersFound: parsed?.orders.length ?? 0, caseFields: keys(c.data),
        listingHttp: l.status, listingFields: keys(l.data), listingParsed: Array.isArray(l.data?.data) && l.data.data[0]?.nextListing ? parseListing(l.data.data[0].nextListing) : null });
    }
    return json({ error: "Unknown action." }, 400);
  } catch (e: any) {
    return json({ error: String(e?.message || e).slice(0, 300) }, 500);
  }
});
