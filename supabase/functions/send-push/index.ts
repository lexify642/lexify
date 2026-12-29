// Lexifyi — send-push Edge Function.
// Called every 5 minutes by the database cron job (public.lx_call_send_push), which sends a token
// that only the database knows (header x-lexifyi-cron). It:
//   1. creates the Web Push (VAPID) key pair on first run and keeps the private key in Vault,
//   2. sends every alert that is due and not yet pushed to each browser/phone the person turned alerts on for,
//   3. removes subscriptions the browser says are gone (404 / 410).
// It never reads matter content beyond the alert's own title / body / link.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CONTACT = "mailto:support@lexifyi.com";

Deno.serve(async (req) => {
  const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const token = req.headers.get("x-lexifyi-cron") || "";
  const { data: ok } = await db.rpc("lx_check_cron_token", { p_token: token });
  if (!ok) return new Response(JSON.stringify({ error: "not allowed" }), { status: 403 });

  // ---- keys
  let { data: keys } = await db.rpc("lx_get_vapid");
  let pub = keys?.[0]?.public_key, priv = keys?.[0]?.private_key;
  if (!pub || !priv) {
    const k = webpush.generateVAPIDKeys();
    await db.rpc("lx_save_vapid", { p_public: k.publicKey, p_private: k.privateKey });
    ({ data: keys } = await db.rpc("lx_get_vapid"));
    pub = keys?.[0]?.public_key; priv = keys?.[0]?.private_key;
  }
  webpush.setVapidDetails(CONTACT, pub, priv);

  // ---- make sure due alerts exist, then send
  await db.rpc("lx_generate_due_notifications");
  const since = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();
  const { data: due, error } = await db
    .from("notifications")
    .select("id, user_id, kind, title, body, url")
    .is("push_sent_at", null)
    .lte("due_at", new Date().toISOString())
    .gte("created_at", since)
    .order("created_at", { ascending: true })
    .limit(300);
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 });

  const users = [...new Set((due ?? []).map((n) => n.user_id))];
  const [{ data: subs }, { data: prefs }] = await Promise.all([
    users.length ? db.from("push_subscriptions").select("*").in("user_id", users) : Promise.resolve({ data: [] }),
    users.length ? db.from("notification_prefs").select("user_id, push").in("user_id", users) : Promise.resolve({ data: [] }),
  ]);
  const pushOff = new Set((prefs ?? []).filter((p) => p.push === false).map((p) => p.user_id));
  const subsByUser = new Map<string, any[]>();
  for (const s of subs ?? []) subsByUser.set(s.user_id, [...(subsByUser.get(s.user_id) ?? []), s]);

  let sent = 0, failed = 0;
  for (const n of due ?? []) {
    const list = pushOff.has(n.user_id) ? [] : (subsByUser.get(n.user_id) ?? []);
    const payload = JSON.stringify({ title: n.title, body: n.body || "", url: n.url || "/", tag: n.kind + ":" + n.id });
    let errText: string | null = list.length ? null : "no device";
    for (const s of list) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 6 * 3600 });
        sent++;
        await db.from("push_subscriptions").update({ last_ok_at: new Date().toISOString(), failed_count: 0 }).eq("id", s.id);
      } catch (e: any) {
        failed++;
        errText = String(e?.statusCode || e?.message || e).slice(0, 200);
        if (e?.statusCode === 404 || e?.statusCode === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
        else await db.from("push_subscriptions").update({ failed_count: (s.failed_count || 0) + 1 }).eq("id", s.id);
      }
    }
    await db.from("notifications").update({ push_sent_at: new Date().toISOString(), push_error: errText }).eq("id", n.id);
  }
  return new Response(JSON.stringify({ due: due?.length ?? 0, sent, failed }), { headers: { "Content-Type": "application/json" } });
});
