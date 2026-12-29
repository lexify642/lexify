import { jsonError, jsonErrorFromException, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";

const FIELDS = ["hearing_evening", "hearing_morning", "tasks", "appointments", "matter_reminders", "push"];
const DEFAULTS = Object.fromEntries(FIELDS.map((f) => [f, true]));

export async function GET() {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { data, error } = await auth.supabase.from("notification_prefs").select(FIELDS.join(", ")).eq("user_id", auth.user.id).maybeSingle();
  if (error) return jsonErrorFromException(error, "Could not load alert settings.");
  return jsonOk({ ...DEFAULTS, ...(data || {}) });
}

export async function PUT(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const b = await request.json().catch(() => null);
  if (!b || typeof b !== "object") return jsonError("Invalid settings.", 400);
  const row = { user_id: auth.user.id, updated_at: new Date().toISOString() };
  for (const f of FIELDS) if (typeof b[f] === "boolean") row[f] = b[f];
  const { error } = await auth.supabase.from("notification_prefs").upsert(row, { onConflict: "user_id" });
  if (error) return jsonErrorFromException(error, "Could not save alert settings.");
  return jsonOk({ ok: true });
}
