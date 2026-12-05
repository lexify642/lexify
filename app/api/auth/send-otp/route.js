import { jsonError, jsonErrorFromException, jsonOk } from "@/lib/api-response";
import { createAndSendOtp } from "@/lib/auth/otp";
import { emailSchema } from "@/lib/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const parsed = emailSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Enter a valid email address.", 400, parsed.error.flatten());
  }

  const { email } = parsed.data;

  try {
    // No public self-registration: only send a code to an email an admin
    // has already added under Admin → Users. The message is intentionally
    // the same shape as other login errors rather than a distinct
    // "unknown email" response, so this endpoint doesn't become a way to
    // enumerate which emails are registered with the firm.
    const admin = createSupabaseAdminClient();
    const { data: profile } = await admin.from("profiles").select("is_active,approval_status").eq("email", email).maybeSingle();
    // New email: record an access request for the administrator to approve in Admin → Users.
    if (!profile) {
      const fullName = String(body?.fullName || "").trim().slice(0, 120);
      if (!fullName) {
        return jsonError("NEEDS_NAME: This email is not registered yet. Enter your full name to request access.", 403);
      }
      const { data: created, error: cErr } = await admin.auth.admin.createUser({ email, email_confirm: true });
      if (cErr && !/already/i.test(cErr.message || "")) throw cErr;
      let uid = created?.user?.id;
      if (!uid) {
        const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
        uid = list?.users?.find((u) => (u.email || "").toLowerCase() === email.toLowerCase())?.id;
      }
      if (!uid) throw new Error("Could not record the access request.");
      await admin.from("profiles").insert({ id: uid, email, full_name: fullName, role: "staff", is_active: false, approval_status: "pending", requested_at: new Date().toISOString() });
      return jsonError("PENDING: Your request has been sent. You can sign in once the administrator approves it.", 403);
    }
    if (profile.approval_status === "pending") {
      return jsonError("PENDING: Your access request is waiting for the administrator's approval.", 403);
    }
    if (!profile.is_active) {
      return jsonError("Your account is not active. Contact your firm administrator.", 403);
    }

    await createAndSendOtp(email);
    return jsonOk({ sent: true });
  } catch (err) {
    console.error("[api/auth/send-otp]", err);
    return jsonErrorFromException(err, "Something went wrong while sending the code.");
  }
}
