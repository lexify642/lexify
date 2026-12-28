import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";

// LGD (Local Government Directory) look-ups for the Title Search drop-downs.
//   GET ?level=districts[&state=27]
//   GET ?level=talukas&district=<code>
//   GET ?level=villages&taluka=<code>[&q=text]
// Returns [] (not an error) while the LGD tables are empty, so the page falls back to typed names.
const MAHARASHTRA = 27;

export async function GET(request) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { supabase } = auth;
  const sp = new URL(request.url).searchParams;
  const level = sp.get("level") || "districts";
  const int = (k) => {
    const n = Number(sp.get(k));
    return Number.isInteger(n) && n > 0 ? n : null;
  };

  try {
    if (level === "districts") {
      const state = int("state") || MAHARASHTRA;
      const { data, error } = await supabase.from("lgd_districts")
        .select("code:district_code,name:district_name,local:district_name_local")
        .eq("state_code", state).order("district_name");
      if (error) return jsonOk([]);
      return jsonOk(data || []);
    }
    if (level === "talukas") {
      const district = int("district");
      if (!district) return jsonError("district is required.", 400);
      const { data, error } = await supabase.from("lgd_subdistricts")
        .select("code:subdistrict_code,name:subdistrict_name,local:subdistrict_name_local")
        .eq("district_code", district).order("subdistrict_name");
      if (error) return jsonOk([]);
      return jsonOk(data || []);
    }
    if (level === "villages") {
      const taluka = int("taluka");
      if (!taluka) return jsonError("taluka is required.", 400);
      let q = supabase.from("lgd_villages")
        .select("code:village_code,name:village_name,local:village_name_local,pincode,census:census2011_code")
        .eq("subdistrict_code", taluka).order("village_name").limit(2000);
      const text = (sp.get("q") || "").trim().slice(0, 60);
      if (text) q = q.ilike("village_name", `%${text.replace(/[%_]/g, "")}%`);
      const { data, error } = await q;
      if (error) return jsonOk([]);
      return jsonOk(data || []);
    }
    return jsonError("Unknown level.", 400);
  } catch (err) {
    console.error("[api/title-search/lgd]", err?.message);
    return jsonOk([]);
  }
}
