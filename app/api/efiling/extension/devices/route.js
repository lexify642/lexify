import { jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { efilingError } from "@/lib/efiling/http";

// GET → the signed-in user's paired extensions (admins: everyone's).
export async function GET() {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  try {
    const { data, error } = await supabase
      .from("extension_devices")
      .select("id, user_id, label, extension_version, created_at, last_used_at, revoked_at")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return jsonOk(
      (data || []).map((d) => ({
        id: d.id,
        mine: d.user_id === user.id,
        label: d.label || "Browser extension",
        extensionVersion: d.extension_version || "",
        createdAt: d.created_at,
        lastUsedAt: d.last_used_at,
        revokedAt: d.revoked_at,
      }))
    );
  } catch (err) {
    return efilingError(err, "api/efiling/extension/devices", "Something went wrong while loading paired extensions.");
  }
}
