import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { preflight } from "@/lib/efiling/cors";
import { extError, extJson } from "@/lib/efiling/extAuth";
import { pairSchema } from "@/lib/efiling/schemas";
import { generateToken, hashSecret, normalizePairingCode, EXT_API_VERSION } from "@/lib/efiling/tokens";

export const OPTIONS = preflight;

// POST { code, label?, extensionVersion? } → { token, user, apiVersion }
// Exchanges a one-time pairing code (made in Lexifyi → E-Filing →
// Extension) for a long-lived device token. The token is returned once and
// stored only as a SHA-256 hash.
export async function POST(request) {
  const body = await request.json().catch(() => null);
  const parsed = pairSchema.safeParse(body);
  if (!parsed.success) return extError(request, "Enter the pairing code shown in Lexifyi.", 400);
  const code = normalizePairingCode(parsed.data.code);
  if (!code) return extError(request, "That pairing code is not valid. Codes look like ABCDE-FGH23.", 400);

  try {
    const admin = createSupabaseAdminClient();
    const now = new Date().toISOString();

    // Claim the code atomically: only an unused, unexpired code updates.
    const { data: claimed, error } = await admin
      .from("extension_pairing_codes")
      .update({ used_at: now })
      .eq("code_hash", hashSecret(code))
      .is("used_at", null)
      .gt("expires_at", now)
      .select("user_id")
      .maybeSingle();
    if (error) throw error;
    if (!claimed) return extError(request, "That pairing code has expired or was already used. Make a new one in Lexifyi.", 400);

    const { data: profile } = await admin.from("profiles").select("id, email, full_name, role, is_active").eq("id", claimed.user_id).maybeSingle();
    if (!profile || !profile.is_active || profile.role === "client") {
      return extError(request, "Your Lexifyi account is not active.", 403);
    }

    const token = generateToken();
    const { error: insErr } = await admin.from("extension_devices").insert({
      user_id: profile.id,
      label: parsed.data.label || "Browser extension",
      token_hash: hashSecret(token),
      extension_version: parsed.data.extensionVersion || null,
      last_used_at: now,
    });
    if (insErr) throw insErr;

    await admin.from("audit_log").insert({
      actor_id: profile.id,
      action: "efiling.extension.paired",
      entity_type: "efiling",
      summary: `Extension paired (${parsed.data.label || "Browser extension"})`,
    });

    return extJson(request, {
      token,
      apiVersion: EXT_API_VERSION,
      user: { name: profile.full_name || profile.email, email: profile.email, role: profile.role },
    });
  } catch (err) {
    console.error("[api/ext/v1/pair]", err);
    return extError(request, "Something went wrong while pairing. Check that the server has SUPABASE_SERVICE_ROLE_KEY set.", 500);
  }
}
