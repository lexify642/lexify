import { preflight } from "@/lib/efiling/cors";
import { extJson, extError, requireExtension } from "@/lib/efiling/extAuth";
import { mappingCreateSchema } from "@/lib/efiling/schemas";
import { validateMapping } from "@/lib/efiling/mapping";
import { activeMappings, saveMappingVersion, MANAGER_ROLE_KEYS } from "@/lib/efiling/mappings";

export const OPTIONS = preflight;

// GET ?portal=ecourts → active mappings for that portal.
export async function GET(request) {
  const auth = await requireExtension(request);
  if (!auth.ok) return auth.response;
  const portal = new URL(request.url).searchParams.get("portal") || "ecourts";
  try {
    return extJson(request, await activeMappings(auth.admin, portal));
  } catch (err) {
    console.error("[api/ext/v1/mappings GET]", err);
    return extError(request, "Something went wrong while loading mappings.", 500);
  }
}

// POST { portal, pageKey, mapping, notes?, activate? } — saves what the
// recorder captured. Drafts for everyone; managers may activate directly.
export async function POST(request) {
  const auth = await requireExtension(request);
  if (!auth.ok) return auth.response;
  const parsed = mappingCreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return extError(request, "Invalid mapping.", 400);
  const input = parsed.data;
  const checked = validateMapping(input.pageKey, input.mapping);
  if (!checked.ok) return extError(request, `The mapping has problems: ${checked.errors.join(" ")}`, 400, { errors: checked.errors });
  const activate = Boolean(input.activate) && MANAGER_ROLE_KEYS.includes(auth.profile.role);
  try {
    const saved = await saveMappingVersion(auth.admin, {
      portal: input.portal,
      pageKey: input.pageKey,
      mapping: checked.mapping,
      notes: input.notes || null,
      activate,
      profile: auth.profile,
    });
    return extJson(request, saved);
  } catch (err) {
    console.error("[api/ext/v1/mappings POST]", err);
    return extError(request, "Something went wrong while saving the mapping.", 500);
  }
}
