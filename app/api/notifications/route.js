import { jsonError, jsonErrorFromException, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";

// GET: the signed-in person's latest alerts plus the unread count.
// PATCH: { ids: [...] } or { all: true } marks alerts as read.
export async function GET() {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  try {
    const nowIso = new Date().toISOString();
    const [listRes, unreadRes] = await Promise.all([
      supabase.from("notifications").select("id, kind, title, body, url, created_at, read_at")
        .eq("user_id", user.id).lte("due_at", nowIso).order("created_at", { ascending: false }).limit(40),
      supabase.from("notifications").select("id", { count: "exact", head: true })
        .eq("user_id", user.id).is("read_at", null).lte("due_at", nowIso),
    ]);
    if (listRes.error) throw listRes.error;
    if (unreadRes.error) throw unreadRes.error;
    return jsonOk({ items: listRes.data ?? [], unread: unreadRes.count ?? 0 });
  } catch (err) {
    console.error("[api/notifications GET]", err);
    return jsonErrorFromException(err, "Could not load alerts.");
  }
}

export async function PATCH(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const body = await request.json().catch(() => null);
  const ids = Array.isArray(body?.ids) ? body.ids.filter((x) => typeof x === "string").slice(0, 200) : [];
  if (!body?.all && !ids.length) return jsonError("Nothing to mark.", 400);
  try {
    let q = supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null);
    if (!body?.all) q = q.in("id", ids);
    const { error } = await q;
    if (error) throw error;
    return jsonOk({ ok: true });
  } catch (err) {
    console.error("[api/notifications PATCH]", err);
    return jsonErrorFromException(err, "Could not update alerts.");
  }
}

// POST: create an alert for the signed-in person (used by the cause-list matcher: "listed tomorrow at item 12").
export async function POST(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const b = await request.json().catch(() => null);
  if (!b?.title || !b?.refKey) return jsonError("Title and refKey are required.", 400);
  try {
    const row = {
      user_id: user.id,
      kind: String(b.kind || "custom").slice(0, 40),
      title: String(b.title).slice(0, 200),
      body: b.body ? String(b.body).slice(0, 600) : null,
      url: b.url ? String(b.url).slice(0, 300) : null,
      ref_key: ("user:" + user.id + ":" + String(b.refKey)).slice(0, 300),
      due_at: b.dueAt ? new Date(b.dueAt).toISOString() : new Date().toISOString(),
    };
    const { error } = await supabase.from("notifications").upsert(row, { onConflict: "ref_key", ignoreDuplicates: true });
    if (error) throw error;
    return jsonOk({ ok: true });
  } catch (err) {
    console.error("[api/notifications POST]", err);
    return jsonErrorFromException(err, "Could not save the alert.");
  }
}
