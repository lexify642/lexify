import { jsonError, jsonOk } from "@/lib/api-response";
import { requireStaff } from "@/lib/auth/requireStaff";
import { reminderSchema } from "@/lib/efiling/schemas";
import { efilingError, loadFilingRow, readJson } from "@/lib/efiling/http";

// POST { text, dueDate } — adds a reminder to the matter's Case Diary
// (matter_notes with is_reminder), so it shows up wherever the app already
// shows reminders (dashboard, case notes).
export async function POST(request, { params }) {
  const auth = await requireStaff();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;
  const { filingId } = await params;

  const parsed = reminderSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError("Invalid reminder.", 400, parsed.error.flatten());

  try {
    const row = await loadFilingRow(supabase, filingId);
    if (!row) return jsonError("Filing not found.", 404);
    const { data, error } = await supabase
      .from("matter_notes")
      .insert({
        matter_id: row.matter_id,
        text: `[E-filing] ${parsed.data.text}`,
        is_reminder: true,
        due_date: parsed.data.dueDate,
        created_by: user.id,
      })
      .select("id")
      .single();
    if (error) throw error;
    return jsonOk({ id: data.id });
  } catch (err) {
    return efilingError(err, "api/efiling/[id]/reminder", "Something went wrong while adding the reminder.");
  }
}
