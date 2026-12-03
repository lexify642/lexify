import { preflight } from "@/lib/efiling/cors";
import { extJson, extError, requireExtension } from "@/lib/efiling/extAuth";
import { EXT_API_VERSION, MIN_EXTENSION_VERSION } from "@/lib/efiling/tokens";

export const OPTIONS = preflight;

// GET → who this extension is paired as (also a cheap "is my token valid").
export async function GET(request) {
  const auth = await requireExtension(request);
  if (!auth.ok) return auth.response;
  const { profile, device } = auth;
  return extJson(request, {
    user: { name: profile.full_name || profile.email, email: profile.email, role: profile.role },
    device: { id: device.id, label: device.label },
    apiVersion: EXT_API_VERSION,
    minExtensionVersion: MIN_EXTENSION_VERSION,
  });
}

// DELETE → the extension unpairs itself (token revoked server-side).
export async function DELETE(request) {
  const auth = await requireExtension(request);
  if (!auth.ok) return auth.response;
  const { admin, device } = auth;
  const { error } = await admin.from("extension_devices").update({ revoked_at: new Date().toISOString() }).eq("id", device.id);
  if (error) {
    console.error("[api/ext/v1/me DELETE]", error);
    return extError(request, "Something went wrong.", 500);
  }
  return extJson(request, { revoked: true });
}
