import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { efilingError, isUuid } from "@/lib/efiling/http";

// DELETE → revoke (RLS: own device, or any device for admins). The row is
// kept (revoked_at set) so the audit trail survives.
export async function DELETE(request, { params }) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { supabase } = auth;
  const { deviceId } = await params;
  if (!isUuid(deviceId)) return jsonError("Device not found.", 404);
  try {
    const { data, error } = await supabase
      .from("extension_devices")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", deviceId)
      .is("revoked_at", null)
      .select("id");
    if (error) throw error;
    if (!data?.length) return jsonError("Device not found or already revoked.", 404);
    return jsonOk({ id: deviceId });
  } catch (err) {
    return efilingError(err, "api/efiling/extension/devices/[id]", "Something went wrong while revoking the extension.");
  }
}
