import { preflight } from "@/lib/efiling/cors";
import { extJson, extError, requireExtension } from "@/lib/efiling/extAuth";
import { statusSyncSchema } from "@/lib/efiling/schemas";
import { applyStatusSync } from "@/lib/efiling/repo";

export const OPTIONS = preflight;

// POST { portal, rows: [{ efilingNo, portalStatus }] } — "sync on visit".
// The side panel only sends rows whose e-filing number Lexifyi already
// knows (see /known), and the server ignores anything else anyway.
export async function POST(request) {
  const auth = await requireExtension(request);
  if (!auth.ok) return auth.response;
  const parsed = statusSyncSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return extError(request, "Nothing to sync.", 400);
  try {
    const result = await applyStatusSync(auth.admin, { rows: parsed.data.rows, profile: auth.profile });
    return extJson(request, result);
  } catch (err) {
    console.error("[api/ext/v1/status-sync]", err);
    return extError(request, "Something went wrong while syncing statuses.", 500);
  }
}
