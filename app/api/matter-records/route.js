import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";

const KINDS = ["interview", "health_check", "intelligence", "title_search", "court_fee", "research", "note"];

async function matterId(sb, caseNo) {
  const { data } = await sb.from("matters").select("id").eq("display_no", String(caseNo || "")).maybeSingle();
  return data?.id || null;
}

// Everything saved inside a matter's briefcase (interview, health check, title search, court fee…).
export async function GET(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const sp = new URL(request.url).searchParams;
  const id = await matterId(auth.supabase, sp.get("case"));
  if (!id) return jsonOk([]);
  let q = auth.supabase.from("matter_records").select("id,kind,title,data,created_by_name,created_at,updated_at").eq("matter_id", id);
  if (sp.get("kind") && KINDS.includes(sp.get("kind"))) q = q.eq("kind", sp.get("kind"));
  const { data, error } = await q.order("updated_at", { ascending: false }).limit(200);
  if (error) return jsonError("Could not load the matter records.", 500);
  return jsonOk(data || []);
}

export async function POST(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  if (!body || !KINDS.includes(body.kind)) return jsonError("Unknown record type.", 400);
  const id = await matterId(auth.supabase, body.case);
  if (!id) return jsonError("Matter not found.", 404);
  const data = body.data && typeof body.data === "object" ? body.data : {};
  if (JSON.stringify(data).length > 900000) return jsonError("This record is too large to save.", 413);
  const { data: row, error } = await auth.supabase.from("matter_records").insert({
    matter_id: id, kind: body.kind, title: String(body.title || "").slice(0, 200), data,
    created_by: auth.user.id, created_by_name: auth.profile.full_name || auth.user.email,
  }).select("id,kind,title,data,created_by_name,created_at,updated_at").single();
  if (error) return jsonError("Could not save to the matter.", 500);
  return jsonOk(row);
}
