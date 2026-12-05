import { jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";

// Title-related templates in the Template Bank, so the advocate can switch to the firm's own format.
export async function GET() {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { data, error } = await auth.supabase.from("lx_templates")
    .select("template_id,name,language,document_type")
    .is("duplicate_of", null)
    .or("name.ilike.%title%,name.ilike.%search report%,name.ilike.%मालकी%,name.ilike.%शोध अहवाल%,document_type.ilike.%title%")
    .order("name").limit(30);
  if (error) return jsonOk([]);
  return jsonOk(data || []);
}
