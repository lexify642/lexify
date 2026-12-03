import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { mappingCreateSchema } from "@/lib/efiling/schemas";
import { validateMapping } from "@/lib/efiling/mapping";
import { efilingError, readJson } from "@/lib/efiling/http";
import { MANAGER_ROLE_KEYS, serializeMapping, saveMappingVersion } from "@/lib/efiling/mappings";

// GET → every mapping version (newest first).
export async function GET() {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  try {
    const { data, error } = await auth.supabase
      .from("efiling_mappings")
      .select("*")
      .order("portal")
      .order("page_key")
      .order("version", { ascending: false });
    if (error) throw error;
    return jsonOk((data || []).map(serializeMapping));
  } catch (err) {
    return efilingError(err, "api/efiling/mappings GET", "Something went wrong while loading mappings.");
  }
}

// POST { portal, pageKey, mapping, notes?, activate? } → new version.
// Anyone may save a draft; only managers may activate.
export async function POST(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { supabase, profile } = auth;

  const parsed = mappingCreateSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError("Invalid mapping.", 400, parsed.error.flatten());
  const input = parsed.data;
  const checked = validateMapping(input.pageKey, input.mapping);
  if (!checked.ok) return jsonError("The mapping has problems.", 400, { errors: checked.errors });
  if (input.activate && !MANAGER_ROLE_KEYS.includes(profile.role)) {
    return jsonError("Only a Senior Advocate or Admin can activate a mapping.", 403);
  }

  try {
    const saved = await saveMappingVersion(supabase, {
      portal: input.portal,
      pageKey: input.pageKey,
      mapping: checked.mapping,
      notes: input.notes || null,
      activate: Boolean(input.activate),
      profile,
    });
    return jsonOk(saved);
  } catch (err) {
    return efilingError(err, "api/efiling/mappings POST", "Something went wrong while saving the mapping.");
  }
}
