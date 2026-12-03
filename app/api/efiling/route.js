import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { createFilingSchema } from "@/lib/efiling/schemas";
import { packFromMatter } from "@/lib/efiling/pack";
import { findMatterByCaseNo, listFilings, insertAudit } from "@/lib/efiling/repo";
import { efilingError, readJson } from "@/lib/efiling/http";

// GET /api/efiling?caseNo=&open=1&q=   → filings (list shape, with reminders)
export async function GET(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { supabase } = auth;
  const sp = new URL(request.url).searchParams;
  try {
    const filings = await listFilings(supabase, {
      caseNo: sp.get("caseNo") || null,
      openOnly: sp.get("open") === "1",
      search: sp.get("q") || "",
    });
    return jsonOk(filings);
  } catch (err) {
    return efilingError(err, "api/efiling GET", "Something went wrong while loading e-filings.");
  }
}

// POST /api/efiling { caseNo, title?, portal, filingSide } → new filing with a pre-filled pack
export async function POST(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { supabase, user, profile } = auth;

  const parsed = createFilingSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError("Invalid e-filing.", 400, parsed.error.flatten());
  const input = parsed.data;

  try {
    const matter = await findMatterByCaseNo(supabase, input.caseNo);
    if (!matter) return jsonError("Matter not found.", 404);

    let client = null;
    if (matter.client_id) {
      const { data } = await supabase.from("clients").select("name, phone, address").eq("id", matter.client_id).maybeSingle();
      client = data || null;
    }
    const pack = packFromMatter(matter, { client, advocate: profile, filingSide: input.filingSide });

    const { data: created, error } = await supabase
      .from("efiling_filings")
      .insert({
        matter_id: matter.id,
        title: input.title || "Main filing",
        portal: input.portal,
        filing_side: input.filingSide,
        court_establishment: pack.court.establishment || null,
        case_type: pack.case.caseType || null,
        filing_pack: pack,
        status: "draft",
        created_by: user.id,
        updated_by: user.id,
      })
      .select("id")
      .single();
    if (error) throw error;

    await supabase.from("efiling_status_events").insert({
      filing_id: created.id,
      status: "draft",
      source: "system",
      note: "Filing started in Lexifyi",
      created_by: user.id,
      created_by_name: profile.full_name || profile.email,
    });
    await insertAudit(supabase, { profile, action: "efiling.create", entityId: created.id, summary: `E-filing started for ${matter.display_no}` });

    return jsonOk({ id: created.id });
  } catch (err) {
    return efilingError(err, "api/efiling POST", "Something went wrong while starting the e-filing.");
  }
}
