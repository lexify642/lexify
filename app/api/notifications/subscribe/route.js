import { jsonError, jsonErrorFromException, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";

// GET: the public Web Push key the browser needs to subscribe.
// POST: save this browser's push subscription. DELETE: remove it.
export async function GET() {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { data, error } = await auth.supabase.from("app_settings").select("value").eq("key", "public.vapid_public_key").maybeSingle();
  if (error) return jsonErrorFromException(error, "Could not load the push key.");
  return jsonOk({ publicKey: data?.value || null });
}

export async function POST(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const b = await request.json().catch(() => null);
  const endpoint = b?.endpoint, p256dh = b?.keys?.p256dh, key = b?.keys?.auth;
  if (typeof endpoint !== "string" || !endpoint.startsWith("https://") || !p256dh || !key) return jsonError("Invalid subscription.", 400);
  try {
    const { error } = await supabase.from("push_subscriptions").upsert(
      { user_id: user.id, endpoint, p256dh, auth: key, user_agent: (request.headers.get("user-agent") || "").slice(0, 200), failed_count: 0 },
      { onConflict: "endpoint" }
    );
    if (error) throw error;
    return jsonOk({ ok: true });
  } catch (err) {
    console.error("[api/notifications/subscribe POST]", err);
    return jsonErrorFromException(err, "Could not turn on alerts for this device.");
  }
}

export async function DELETE(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const b = await request.json().catch(() => null);
  if (!b?.endpoint) return jsonError("Missing endpoint.", 400);
  const { error } = await auth.supabase.from("push_subscriptions").delete().eq("user_id", auth.user.id).eq("endpoint", b.endpoint);
  if (error) return jsonErrorFromException(error, "Could not turn off alerts for this device.");
  return jsonOk({ ok: true });
}
