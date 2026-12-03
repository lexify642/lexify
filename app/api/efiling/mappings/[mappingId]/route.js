import { jsonError, jsonOk } from "@/lib/api-response";
import { requireManager } from "@/lib/auth/requireStaff";
import { mappingUpdateSchema } from "@/lib/efiling/schemas";
import { efilingError, isUuid, readJson } from "@/lib/efiling/http";
import { serializeMapping } from "@/lib/efiling/mappings";

// PATCH { status } — managers activate/retire a mapping version. Activating
// retires whichever version of the same page was active before.
export async function PATCH(request, { params }) {
  const auth = await requireManager();
  if (!auth.ok) return auth.response;
  const { supabase } = auth;
  const { mappingId } = await params;
  if (!isUuid(mappingId)) return jsonError("Mapping not found.", 404);

  const parsed = mappingUpdateSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError("Invalid status.", 400, parsed.error.flatten());

  try {
    const { data: m, error } = await supabase.from("efiling_mappings").select("*").eq("id", mappingId).maybeSingle();
    if (error) throw error;
    if (!m) return jsonError("Mapping not found.", 404);
    if (parsed.data.status === "active") {
      const { error: rErr } = await supabase
        .from("efiling_mappings")
        .update({ status: "retired" })
        .eq("portal", m.portal)
        .eq("page_key", m.page_key)
        .eq("status", "active");
      if (rErr) throw rErr;
    }
    const { data: updated, error: uErr } = await supabase
      .from("efiling_mappings")
      .update({ status: parsed.data.status, activated_at: parsed.data.status === "active" ? new Date().toISOString() : m.activated_at })
      .eq("id", mappingId)
      .select("*")
      .single();
    if (uErr) throw uErr;
    return jsonOk(serializeMapping(updated));
  } catch (err) {
    return efilingError(err, "api/efiling/mappings/[id]", "Something went wrong while updating the mapping.");
  }
}
