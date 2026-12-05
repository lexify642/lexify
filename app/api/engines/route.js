import { jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { overrides } from "@/lib/engineStore";

// Admin edits to the drafting engines (the Drafting Engine merges these over engines.json).
export async function GET() {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const rows = await overrides(auth.supabase).catch(() => []);
  return jsonOk(rows.map((r) => ({ id: r.engine_id, deleted: r.deleted, data: r.deleted ? null : r.data })));
}
