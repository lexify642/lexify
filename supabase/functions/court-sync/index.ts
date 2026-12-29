// Lexifyi — court-sync Edge Function (eCourtsIndia API, a licensed court-data provider).
//
// Actions (POST JSON {action, ...}):
//   listings  - every evening: all tracked CNRs -> "cause list check by CNR" (batches of 100).
//   status    - every evening: only matters that need it -> "case by CNR"; asks the provider to refresh stale cases.
//   case      - one matter on demand ({displayNo, live}) from the Court Updates page.
//   probe     - admin check: fetch one CNR and return the field names found (to confirm the response format).
// Callers: the database cron job (header x-lexifyi-cron = token kept in Vault) or a signed-in staff member
// (Authorization: Bearer <user JWT>; listings / status / probe need an admin).
// The provider key is the Edge Function secret ECOURTSINDIA_TOKEN. It is never stored in a table or sent to the browser.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const TOKEN = Deno.env.get("ECOURTSINDIA_TOKEN") || "";
const BASE = Deno.env.get("ECOURTSINDIA_BASE") || "https://webapi.ecourtsindia.com";
// Pay-as-you-go prices in paise (provider's published price list); change if your plan differs.
const COST = { case: 150, refresh: 15, batchPerCnr: 30 };

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

// ---------------------------------------------------------------- helpers
const IST = () => new Date(Date.now() + 5.5 * 3600 * 1000);
const todayIST = () => IST().toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(iso + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);

function pick(o: any, paths: string[]): any {
  for (const p of paths) {
    let v = o;
    for (const k of p.split(".")) { v = v == null ? undefined : v[k]; }
    if (v !== undefined && v !== null && v !== "") return v;
  }
  return undefined;
}
// Accepts "2027-01-05", "2027-01-05T00:00:00", "05-01-2027", "05/01/2027", "5th January 2027".
function toISODate(v: any): string | null {
  if (!v) return null;
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/); if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const t = Date.parse(s.replace(/(\d)(st|nd|rd|th)/, "$1")); if (!Number.isNaN(t)) return new Date(t + 5.5 * 3600000).toISOString().slice(0, 10);
  return null;
}
const asText = (v: any) => Array.isArray(v) ? v.map((x) => (typeof x === "object" ? (x.name || x.judgeName || JSON.stringify(x)) : x)).join(", ") : (v == null ? null : String(v));

async function spendOk(db: any, cost: number) {
  const [{ data: spent }, { data: b }] = await Promise.all([
    db.rpc("lx_court_month_spend"),
    db.from("app_settings").select("value").eq("key", "court.monthly_budget_paise").maybeSingle(),
  ]);
  const budget = parseInt(b?.value || "200000", 10);
  return (spent || 0) + cost <= budget;
}
async function logCall(db: any, endpoint: string, units: number, cost: number, ok: boolean, note: string | null, by: string | null) {
  await db.from("court_api_calls").insert({ endpoint, units, cost_paise: ok ? cost : 0, ok, note: note?.slice(0, 300) ?? null, called_by: by });
}
async function provider(method: string, path: string, body?: unknown) {
  const res = await fetch(BASE + path, {
    method, headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json", Accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data: any = null; try { data = JSON.parse(text); } catch { data = { raw: text.slice(0, 500) }; }
  return { ok: res.ok, status: res.status, data };
}
async function setting(db: any, key: string, dflt: string) {
  const { data } = await db.from("app_settings").select("value").eq("key", key).maybeSingle();
  return data?.value ?? dflt;
}
async function notify(db: any, matterId: string, kind: string, title: string, body: string, url: string, ref: string) {
  const { data: rec } = await db.rpc("lx_matter_recipients", { p_matter: matterId });
  const rows = (rec || []).map((r: any) => ({ user_id: r.uid, kind, title, body, url, matter_id: matterId, ref_key: `${ref}:${r.uid}` }));
  if (rows.length) await db.from("notifications").upsert(rows, { onConflict: "ref_key", ignoreDuplicates: true });
}

// ---------------------------------------------------------------- parse provider responses
function parseCase(d: any) {
  const c = pick(d, ["data.courtCaseData", "courtCaseData", "data"]) || {};
  const e = pick(d, ["data.entityInfo", "entityInfo"]) || {};
  return {
    case_status: asText(pick(c, ["caseStatus", "status"])),
    next_hearing_date: toISODate(pick(c, ["nextHearingDate"]) ?? pick(e, ["nextDateOfHearing"])),
    last_hearing_date: toISODate(pick(c, ["lastHearingDate"]) ?? pick(e, ["lastDateOfHearing"])),
    purpose: asText(pick(c, ["purpose", "purposeOfListing", "stage"])),
    court_no: asText(pick(c, ["courtNo", "courtNumber"])),
    court_name: asText(pick(c, ["courtName"])),
    judges: asText(pick(c, ["judges", "judge"])),
    case_number: asText(pick(c, ["caseNumber", "registrationNumber"])),
    provider_modified_at: pick(e, ["dateModified"]) || pick(d, ["data.dateModified", "dateModified"]) || null,
  };
}
function parseListing(l: any) {
  return {
    list_date: toISODate(pick(l, ["date", "causelistDate", "listDate", "hearingDate"])),
    listing_no: asText(pick(l, ["listingNo", "itemNo", "serialNo", "srNo"])),
    court_no: asText(pick(l, ["courtNo", "courtNumber"])),
    court_name: asText(pick(l, ["courtName"])),
    judge: asText(pick(l, ["judge", "judges"])),
    list_type: asText(pick(l, ["listType", "causelistType"])),
  };
}
const disposedRx = /dispos|decided|closed|withdrawn|dismissed/i;

// ---------------------------------------------------------------- jobs
async function runListings(db: any, by: string | null) {
  const { data: tracked } = await db.from("lx_tracked_matters").select("*");
  const list = tracked || [];
  const auto = (await setting(db, "court.auto_update_matters", "true")) === "true";
  const tomorrow = addDays(todayIST(), 1);
  let found = 0, updated = 0, checked = 0, stopped = false;
  for (let i = 0; i < list.length; i += 100) {
    const chunk = list.slice(i, i + 100);
    const cnrs = [...new Set(chunk.map((m: any) => m.cnr))];
    const cost = cnrs.length * COST.batchPerCnr;
    if (!(await spendOk(db, cost))) { stopped = true; await logCall(db, "causelist/cnr/batch", 0, 0, false, "monthly budget reached - stopped", by); break; }
    const r = await provider("POST", "/api/partner/causelist/cnr/batch", { cnrs });
    await logCall(db, "causelist/cnr/batch", cnrs.length, cost, r.ok, r.ok ? null : `HTTP ${r.status} ${JSON.stringify(r.data).slice(0, 200)}`, by);
    if (!r.ok) continue;
    checked += cnrs.length;
    const rows = Array.isArray(r.data?.data) ? r.data.data : [];
    for (const row of rows) {
      if (!row?.nextListing) continue;
      const L = parseListing(row.nextListing);
      if (!L.list_date || L.list_date < todayIST()) continue;
      for (const m of chunk.filter((x: any) => x.cnr === String(row.cnr || "").toUpperCase())) {
        found++;
        await db.from("court_listings").upsert({ matter_id: m.id, cnr: m.cnr, ...L, listing_no: L.listing_no || "", raw: row.nextListing }, { onConflict: "matter_id,list_date,listing_no", ignoreDuplicates: true });
        const where = [L.listing_no ? `item ${L.listing_no}` : null, L.court_no ? `Court ${L.court_no}` : null].filter(Boolean).join(", ");
        if (auto && (m.hearing_date !== L.list_date || (L.court_no && m.room !== L.court_no))) {
          await db.from("matters").update({ hearing_date: L.list_date, room: L.court_no || m.room, activity_summary: `Listed ${L.list_date}${where ? " at " + where : ""} (cause list, eCourtsIndia)` }).eq("id", m.id);
          updated++;
        }
        const isTomorrow = L.list_date === tomorrow;
        await notify(db, m.id, isTomorrow ? "listing_tomorrow" : "listing_upcoming",
          `${isTomorrow ? "Listed tomorrow" : "Listed " + L.list_date}: ${m.display_no}${L.listing_no ? " - item " + L.listing_no : ""}`,
          [m.parties?.slice(0, 120), L.court_name, L.court_no ? "Court " + L.court_no : null, L.judge, L.list_type].filter(Boolean).join(" · "),
          `/cases/${m.display_no}`, `listing:${m.id}:${L.list_date}:${L.listing_no || ""}`);
      }
    }
  }
  return { tracked: list.length, checked, found, updated, stopped };
}

async function checkOne(db: any, m: any, cs: any, by: string | null, live = false) {
  if (!(await spendOk(db, COST.case + (live ? COST.refresh : 0)))) return { error: "Monthly budget reached." };
  if (live) {
    const rf = await provider("POST", `/api/partner/case/${m.cnr}/refresh`);
    await logCall(db, "case/refresh", 1, COST.refresh, rf.ok, rf.ok ? null : `HTTP ${rf.status}`, by);
  }
  const r = await provider("GET", `/api/partner/case/${m.cnr}`);
  await logCall(db, "case", 1, COST.case, r.ok, r.ok ? null : `HTTP ${r.status}`, by);
  if (!r.ok) {
    await db.from("court_case_status").upsert({ matter_id: m.id, cnr: m.cnr, last_error: `HTTP ${r.status}`, checked_at: cs?.checked_at || new Date().toISOString() }, { onConflict: "matter_id" });
    return { error: r.status === 404 ? "CNR not found at the provider." : `Provider error ${r.status}` };
  }
  const S = parseCase(r.data);
  const today = todayIST();
  // Court record not updated since the last hearing -> ask the provider to fetch it again (seen next evening).
  const stale = m.hearing_date && m.hearing_date < today && (!S.next_hearing_date || S.next_hearing_date <= m.hearing_date);
  let refreshAsked = cs?.refresh_requested_at || null;
  if (stale && !live && (!refreshAsked || Date.parse(refreshAsked) < Date.now() - 2 * 86400000) && (await spendOk(db, COST.refresh))) {
    const rf = await provider("POST", `/api/partner/case/${m.cnr}/refresh`);
    await logCall(db, "case/refresh", 1, COST.refresh, rf.ok, rf.ok ? "court record looked stale" : `HTTP ${rf.status}`, by);
    if (rf.ok) refreshAsked = new Date().toISOString();
  }
  const raw = r.data?.data ? { courtCaseData: { ...(r.data.data.courtCaseData || {}), historyOfCaseHearings: (r.data.data.courtCaseData?.historyOfCaseHearings || []).slice(-10), files: undefined }, entityInfo: r.data.data.entityInfo } : null;
  await db.from("court_case_status").upsert({
    matter_id: m.id, cnr: m.cnr, ...S, raw, last_error: null, refresh_requested_at: refreshAsked,
    // when a refresh was asked because the record was stale, keep the old check time so it is checked again tomorrow
    checked_at: stale && refreshAsked && !live ? (cs?.checked_at || new Date(0).toISOString()) : new Date().toISOString(),
  }, { onConflict: "matter_id" });

  const auto = (await setting(db, "court.auto_update_matters", "true")) === "true";
  let changed = false;
  if (S.next_hearing_date && S.next_hearing_date >= today && S.next_hearing_date !== m.hearing_date) {
    if (auto) {
      await db.from("matters").update({
        hearing_date: S.next_hearing_date, stage: S.purpose || m.stage, room: S.court_no || m.room,
        activity_summary: `Next date ${S.next_hearing_date}${S.purpose ? " for " + S.purpose : ""} (court record, eCourtsIndia)`,
      }).eq("id", m.id);
    }
    changed = true;
    await notify(db, m.id, "next_date", `Next date ${S.next_hearing_date}: ${m.display_no}`,
      [S.purpose, S.court_name, S.court_no ? "Court " + S.court_no : null, auto ? null : "Not changed in Lexifyi - auto-update is off"].filter(Boolean).join(" · "),
      `/cases/${m.display_no}`, `nextdate:${m.id}:${S.next_hearing_date}`);
  }
  if (S.case_status && disposedRx.test(S.case_status) && !disposedRx.test(cs?.case_status || "")) {
    await notify(db, m.id, "case_disposed", `Court record shows ${m.display_no} as ${S.case_status}`, m.parties?.slice(0, 160) || "", `/cases/${m.display_no}`, `disposed:${m.id}`);
  }
  return { ok: true, status: S, changed, staleRefreshAsked: stale && !!refreshAsked };
}

async function runStatus(db: any, by: string | null) {
  const { data: tracked } = await db.from("lx_tracked_matters").select("*");
  const ids = (tracked || []).map((m: any) => m.id);
  const { data: statuses } = ids.length ? await db.from("court_case_status").select("*").in("matter_id", ids) : { data: [] };
  const byId = new Map((statuses || []).map((s: any) => [s.matter_id, s]));
  const today = todayIST(); const weekAgo = Date.now() - 7 * 86400000;
  const due = (tracked || []).filter((m: any) => {
    const s: any = byId.get(m.id);
    if (!s) return true;                                                  // never checked
    if (Date.parse(s.checked_at) < weekAgo) return true;                  // weekly
    if (m.hearing_date && m.hearing_date < today && s.checked_at.slice(0, 10) <= m.hearing_date) return true; // hearing passed
    return false;
  }).slice(0, 400);
  let ok = 0, changed = 0, errors = 0, stopped = false;
  for (const m of due) {
    const r: any = await checkOne(db, m, byId.get(m.id), by);
    if (r.error === "Monthly budget reached.") { stopped = true; break; }
    if (r.error) errors++; else { ok++; if (r.changed) changed++; }
  }
  return { tracked: (tracked || []).length, due: due.length, ok, changed, errors, stopped };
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
  if (!TOKEN) return json({ error: "The court-data provider key (ECOURTSINDIA_TOKEN) is not set in Supabase yet." }, 400);

  try {
    if (action === "listings" || action === "status") {
      if (!isCron && !isAdmin) return json({ error: "Only an admin can run this." }, 403);
      return json(action === "listings" ? await runListings(db, by) : await runStatus(db, by));
    }
    if (action === "case") {
      const { data: m } = await db.from("lx_tracked_matters").select("*").eq("display_no", String(body.displayNo || "")).maybeSingle();
      if (!m) return json({ error: "This matter has no valid CNR (16 characters) or is marked disposed." }, 400);
      const { data: cs } = await db.from("court_case_status").select("*").eq("matter_id", m.id).maybeSingle();
      return json(await checkOne(db, m, cs, by, !!body.live));
    }
    if (action === "probe") {
      if (!isAdmin) return json({ error: "Only an admin can run this." }, 403);
      const cnr = String(body.cnr || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (!/^[A-Z]{4}\d{12}$/.test(cnr)) return json({ error: "Give a 16-character CNR." }, 400);
      if (!(await spendOk(db, COST.case + COST.batchPerCnr))) return json({ error: "Monthly budget reached." }, 400);
      const c = await provider("GET", `/api/partner/case/${cnr}`); await logCall(db, "case (probe)", 1, COST.case, c.ok, c.ok ? null : `HTTP ${c.status}`, by);
      const l = await provider("POST", "/api/partner/causelist/cnr/batch", { cnrs: [cnr] }); await logCall(db, "causelist/cnr/batch (probe)", 1, COST.batchPerCnr, l.ok, l.ok ? null : `HTTP ${l.status}`, by);
      const keys = (o: any, d = 0): any => (o && typeof o === "object" && d < 3 ? Object.fromEntries(Object.entries(o).slice(0, 60).map(([k, v]) => [k, Array.isArray(v) ? "[array]" : typeof v === "object" && v ? keys(v, d + 1) : typeof v])) : typeof o);
      return json({ caseHttp: c.status, caseParsed: c.ok ? parseCase(c.data) : null, caseFields: keys(c.data), listingHttp: l.status, listingFields: keys(l.data), listingParsed: Array.isArray(l.data?.data) && l.data.data[0]?.nextListing ? parseListing(l.data.data[0].nextListing) : null });
    }
    return json({ error: "Unknown action." }, 400);
  } catch (e: any) {
    return json({ error: String(e?.message || e).slice(0, 300) }, 500);
  }
});
