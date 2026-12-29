import { jsonError, jsonErrorFromException, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// Court data (eCourtsIndia) settings and usage.
// GET  (staff): on/off, monthly budget, spend this month, tracked matters, recent calls (admins only).
// PUT  (admin): { enabled, budgetRupees, autoUpdate }.
const KEYS = ["court.enabled", "court.monthly_budget_paise", "court.auto_update_matters"];

export async function GET() {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { supabase, profile } = auth;
  try {
    const admin = createSupabaseAdminClient();
    const [{ data: settings }, { data: spend }, tracked, withoutCnr, calls] = await Promise.all([
      admin.from("app_settings").select("key, value").in("key", KEYS),
      admin.rpc("lx_court_month_spend"),
      admin.from("lx_tracked_matters").select("id", { count: "exact", head: true }),
      supabase.from("matters").select("id", { count: "exact", head: true }),
      profile.role === "admin" ? admin.from("court_api_calls").select("called_at, endpoint, units, cost_paise, ok, note").order("called_at", { ascending: false }).limit(20) : Promise.resolve({ data: [] }),
    ]);
    const s = Object.fromEntries((settings || []).map((r) => [r.key, r.value]));
    return jsonOk({
      enabled: s["court.enabled"] === "true",
      budgetRupees: Math.round(parseInt(s["court.monthly_budget_paise"] || "200000", 10) / 100),
      autoUpdate: s["court.auto_update_matters"] !== "false",
      spentRupees: Math.round((spend || 0)) / 100,
      tracked: tracked.count ?? 0,
      totalMatters: withoutCnr.count ?? 0,
      isAdmin: profile.role === "admin",
      calls: calls.data || [],
    });
  } catch (err) {
    console.error("[api/court/settings GET]", err);
    return jsonErrorFromException(err, "Could not load court data settings.");
  }
}

export async function PUT(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  if (auth.profile.role !== "admin") return jsonError("Only an admin can change court data settings.", 403);
  const b = await request.json().catch(() => null);
  if (!b) return jsonError("Invalid settings.", 400);
  const rows = [];
  if (typeof b.enabled === "boolean") rows.push({ key: "court.enabled", value: String(b.enabled) });
  if (typeof b.autoUpdate === "boolean") rows.push({ key: "court.auto_update_matters", value: String(b.autoUpdate) });
  if (b.budgetRupees !== undefined) {
    const r = Number(b.budgetRupees);
    if (!Number.isFinite(r) || r < 0 || r > 500000) return jsonError("Budget must be between ₹0 and ₹5,00,000 a month.", 400);
    rows.push({ key: "court.monthly_budget_paise", value: String(Math.round(r * 100)) });
  }
  if (!rows.length) return jsonError("Nothing to change.", 400);
  try {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.from("app_settings").upsert(rows.map((r) => ({ ...r, updated_at: new Date().toISOString() })), { onConflict: "key" });
    if (error) throw error;
    return jsonOk({ ok: true });
  } catch (err) {
    console.error("[api/court/settings PUT]", err);
    return jsonErrorFromException(err, "Could not save court data settings.");
  }
}
