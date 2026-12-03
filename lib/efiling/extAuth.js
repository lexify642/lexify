import "server-only";
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hashSecret, looksLikeToken, compareVersions, MIN_EXTENSION_VERSION } from "./tokens.js";
import { withCors } from "./cors.js";

const STAFF_ROLES = ["admin", "senior_advocate", "junior_advocate", "clerk", "staff"];

export function extJson(request, data, status = 200) {
  return withCors(request, NextResponse.json({ data, pagination: null, error: null }, { status }));
}

export function extError(request, message, status = 400, details) {
  return withCors(
    request,
    NextResponse.json({ data: null, pagination: null, error: { message, details: details ?? null } }, { status })
  );
}

/**
 * Authenticates an /api/ext/v1/* request.
 * Returns { ok: true, admin, device, profile } or { ok: false, response }.
 *
 * `admin` is the service-role client — RLS does not apply, so every route
 * using it must only touch firm data an active staff member could see
 * anyway (the app's firm-wide model) and must attribute writes to
 * `profile.id`.
 */
export async function requireExtension(request) {
  const version = request.headers.get("x-lexifyi-ext-version");
  if (version && compareVersions(version, MIN_EXTENSION_VERSION) < 0) {
    return {
      ok: false,
      response: extError(request, `This extension version (${version}) is too old. Update the Lexifyi Filing Assistant to ${MIN_EXTENSION_VERSION} or later.`, 426),
    };
  }

  const header = request.headers.get("authorization") || "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!looksLikeToken(token)) {
    return { ok: false, response: extError(request, "Extension is not paired. Pair it from Lexifyi → E-Filing → Extension.", 401) };
  }

  let admin;
  try {
    admin = createSupabaseAdminClient();
  } catch (err) {
    console.error("[ext auth] admin client", err);
    return { ok: false, response: extError(request, "Extension access is not configured on the server (SUPABASE_SERVICE_ROLE_KEY).", 503) };
  }

  const { data: device, error } = await admin
    .from("extension_devices")
    .select("id, user_id, label, revoked_at, last_used_at, extension_version")
    .eq("token_hash", hashSecret(token))
    .maybeSingle();
  if (error) {
    console.error("[ext auth] device lookup", error);
    return { ok: false, response: extError(request, "Something went wrong.", 500) };
  }
  if (!device || device.revoked_at) {
    return { ok: false, response: extError(request, "This extension has been unpaired or revoked. Pair it again from Lexifyi.", 401) };
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("id, email, full_name, role, is_active")
    .eq("id", device.user_id)
    .maybeSingle();
  if (!profile || !profile.is_active || !STAFF_ROLES.includes(profile.role)) {
    return { ok: false, response: extError(request, "Your Lexifyi account is not active. Contact your firm administrator.", 403) };
  }

  // Touch last_used_at at most every 5 minutes.
  const last = device.last_used_at ? new Date(device.last_used_at).getTime() : 0;
  if (Date.now() - last > 5 * 60 * 1000 || (version && version !== device.extension_version)) {
    await admin
      .from("extension_devices")
      .update({ last_used_at: new Date().toISOString(), extension_version: version || device.extension_version })
      .eq("id", device.id);
  }

  return { ok: true, admin, device, profile };
}
