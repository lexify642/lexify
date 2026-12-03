// Extension tokens and pairing codes. Server-side only (node:crypto).
//
// - The bearer token is shown to the extension exactly once, at pairing,
//   and only its SHA-256 hash is stored (extension_devices.token_hash).
// - Pairing codes are 10 characters from an unambiguous alphabet, valid
//   for PAIRING_CODE_TTL_MINUTES, single use, also stored only as a hash.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const TOKEN_PREFIX = "lxe_";
export const PAIRING_CODE_TTL_MINUTES = 10;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

export function hashSecret(value) {
  return createHash("sha256").update(String(value), "utf8").digest("hex");
}

export function generateToken() {
  return TOKEN_PREFIX + randomBytes(32).toString("base64url");
}

export function looksLikeToken(value) {
  return typeof value === "string" && value.startsWith(TOKEN_PREFIX) && value.length >= 40 && value.length <= 80;
}

export function generatePairingCode() {
  const bytes = randomBytes(10);
  let code = "";
  for (let i = 0; i < 10; i++) code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return `${code.slice(0, 5)}-${code.slice(5)}`;
}

// Accepts "abcde fghjk", "ABCDE-FGHJK", etc.
export function normalizePairingCode(value) {
  const clean = String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (clean.length !== 10) return null;
  if ([...clean].some((c) => !CODE_ALPHABET.includes(c))) return null;
  return `${clean.slice(0, 5)}-${clean.slice(5)}`;
}

export function safeEqualHex(a, b) {
  const ba = Buffer.from(String(a), "hex");
  const bb = Buffer.from(String(b), "hex");
  return ba.length === bb.length && ba.length > 0 && timingSafeEqual(ba, bb);
}

// ---- extension versioning -------------------------------------------------
export const EXT_API_VERSION = 1;
export const MIN_EXTENSION_VERSION = "1.0.0";

export function compareVersions(a, b) {
  const pa = String(a || "0").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b || "0").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}
