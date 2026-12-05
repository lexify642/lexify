import "server-only";
// Drafting engines: the shipped engines.json plus admin edits stored in lx_engines (edits win; deleted hides).
let cache = { at: 0, data: null };
export async function staticEngines(request) {
  if (cache.data && Date.now() - cache.at < 300_000) return cache.data;
  const origin = new URL(request.url).origin;
  // Same-origin static file; pass the caller's cookies so the sign-in check lets the request through.
  const r = await fetch(`${origin}/engines/engines.json`, { cache: "no-store", headers: { cookie: request.headers.get("cookie") || "" } });
  if (!r.ok) throw new Error("Could not read the drafting engines.");
  const data = await r.json();
  cache = { at: Date.now(), data };
  return data;
}
export async function overrides(sb) {
  const { data } = await sb.from("lx_engines").select("engine_id,data,deleted,updated_by_name,updated_at");
  return data || [];
}
