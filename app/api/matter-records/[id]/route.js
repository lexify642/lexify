import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";

export async function PATCH(request, { params }) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const patch = {};
  if (body?.title !== undefined) patch.title = String(body.title).slice(0, 200);
  if (body?.data && typeof body.data === "object") {
    if (JSON.stringify(body.data).length > 900000) return jsonError("This record is too large to save.", 413);
    patch.data = body.data;
  }
  const { data, error } = await auth.supabase.from("matter_records").update(patch).eq("id", id).select("id,kind,title,data,created_by_name,created_at,updated_at").single();
  if (error) return jsonError("Could not update the record.", 500);
  return jsonOk(data);
}

export async function DELETE(_request, { params }) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const { error } = await auth.supabase.from("matter_records").delete().eq("id", id);
  if (error) return jsonError("Could not delete the record.", 500);
  return jsonOk({ id });
}
