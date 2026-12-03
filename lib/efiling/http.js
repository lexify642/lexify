import "server-only";
import { jsonError, jsonErrorFromException } from "@/lib/api-response";

// Shared bits for the /api/efiling/* Route Handlers.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v) {
  return typeof v === "string" && UUID_RE.test(v);
}

export async function readJson(request) {
  return request.json().catch(() => null);
}

// Maps known error shapes to friendly responses; everything else is generic.
export function efilingError(err, tag, fallback = "Something went wrong.") {
  if (err?.status === 400 || err?.status === 404 || err?.status === 409) return jsonError(err.message, err.status);
  if (err?.code === "23505") return jsonError("This e-filing number is already saved on another filing.", 409);
  if (err?.code === "42P01")
    return jsonError("E-filing tables are missing — apply supabase/migrations/0009_efiling.sql to the database first.", 503);
  console.error(`[${tag}]`, err);
  return jsonErrorFromException(err, fallback);
}

export async function loadFilingRow(client, filingId) {
  if (!isUuid(filingId)) return null;
  const { data, error } = await client
    .from("efiling_filings")
    .select("id, matter_id, status, portal, efiling_no, submitted_at, portal_status_label, filing_pack")
    .eq("id", filingId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

const isBlank = (v) => v === null || v === undefined || String(v).trim() === "" || String(v).trim() === "—";

/**
 * Copies filing facts onto the matter WITHOUT overwriting anything the
 * firm already entered. Returns the list of fields that changed.
 *   facts: { filingNumber, cnr, registrationNo, registeredOn }
 */
export async function syncMatterFromFiling(client, matterId, facts) {
  const { data: matter, error } = await client
    .from("matters")
    .select("id, number, registered_on, case_details")
    .eq("id", matterId)
    .maybeSingle();
  if (error) throw error;
  if (!matter) return [];
  const cd = { ...(matter.case_details || {}) };
  const update = {};
  const changed = [];
  const setCd = (key, value, label) => {
    if (!isBlank(value) && isBlank(cd[key])) {
      cd[key] = value;
      changed.push(label);
    }
  };
  setCd("filingNumber", facts.filingNumber, "Filing number");
  setCd("cnrNumber", facts.cnr, "CNR");
  setCd("registrationNumber", facts.registrationNo, "Registration number");
  setCd("dateOfRegistration", facts.registeredOn, "Date of registration");
  if (!isBlank(facts.registrationNo) && isBlank(matter.number)) {
    update.number = facts.registrationNo;
    changed.push("Case number");
  }
  if (!isBlank(facts.registeredOn) && isBlank(matter.registered_on)) {
    update.registered_on = facts.registeredOn;
    changed.push("Registered on");
  }
  if (!changed.length) return [];
  update.case_details = cd;
  const { error: upErr } = await client.from("matters").update(update).eq("id", matterId);
  if (upErr) throw upErr;
  return changed;
}
