import { jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { generatePairingCode, hashSecret, PAIRING_CODE_TTL_MINUTES } from "@/lib/efiling/tokens";
import { efilingError } from "@/lib/efiling/http";

// POST → { code, expiresAt } — a one-time code the signed-in user types
// into the extension's setup screen. Stored only as a hash; any earlier
// unused code for this user is invalidated.
export async function POST() {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { user } = auth;
  try {
    const admin = createSupabaseAdminClient();
    await admin.from("extension_pairing_codes").delete().eq("user_id", user.id).is("used_at", null);
    const code = generatePairingCode();
    const expiresAt = new Date(Date.now() + PAIRING_CODE_TTL_MINUTES * 60 * 1000).toISOString();
    const { error } = await admin.from("extension_pairing_codes").insert({ code_hash: hashSecret(code), user_id: user.id, expires_at: expiresAt });
    if (error) throw error;
    return jsonOk({ code, expiresAt });
  } catch (err) {
    return efilingError(err, "api/efiling/extension/pairing-code", "Something went wrong while creating a pairing code.");
  }
}
