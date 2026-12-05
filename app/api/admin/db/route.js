import { jsonError, jsonOk } from "@/lib/api-response";
import { requireAdmin } from "@/lib/auth/requireStaff";
import { tableInfo, GROUPS } from "@/lib/adminDb";

// Every table in the database with its columns, primary key and approximate row count.
export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;
  try {
    const tables = await tableInfo();
    return jsonOk({ tables, groups: [...GROUPS.map(({ key, label }) => ({ key, label })), { key: "other", label: "Other" }] });
  } catch (err) {
    console.error("[api/admin/db]", err?.message);
    return jsonError(err?.code === "SUPABASE_ADMIN_NOT_CONFIGURED" ? err.message : "Could not read the database.", 500);
  }
}
