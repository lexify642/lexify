import "server-only";

export const MANAGER_ROLE_KEYS = ["admin", "senior_advocate"];

export function serializeMapping(row) {
  return {
    id: row.id,
    portal: row.portal,
    pageKey: row.page_key,
    version: row.version,
    status: row.status,
    mapping: row.mapping,
    notes: row.notes || "",
    createdBy: row.created_by_name || "",
    createdAt: row.created_at,
    activatedAt: row.activated_at,
  };
}

/** Saves a new version (max+1). When activate, retires the previous active one. */
export async function saveMappingVersion(client, { portal, pageKey, mapping, notes, activate, profile }) {
  const { data: last, error } = await client
    .from("efiling_mappings")
    .select("version")
    .eq("portal", portal)
    .eq("page_key", pageKey)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  const version = (last?.version || 0) + 1;

  if (activate) {
    const { error: rErr } = await client
      .from("efiling_mappings")
      .update({ status: "retired" })
      .eq("portal", portal)
      .eq("page_key", pageKey)
      .eq("status", "active");
    if (rErr) throw rErr;
  }
  const { data, error: iErr } = await client
    .from("efiling_mappings")
    .insert({
      portal,
      page_key: pageKey,
      version,
      status: activate ? "active" : "draft",
      activated_at: activate ? new Date().toISOString() : null,
      mapping,
      notes,
      created_by: profile.id,
      created_by_name: profile.full_name || profile.email,
    })
    .select("*")
    .single();
  if (iErr) throw iErr;
  return serializeMapping(data);
}

/** Active mappings for a portal, keyed by page key (what the extension runs). */
export async function activeMappings(client, portal) {
  const { data, error } = await client.from("efiling_mappings").select("*").eq("portal", portal).eq("status", "active");
  if (error) throw error;
  return (data || []).map(serializeMapping);
}
