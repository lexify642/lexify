import "server-only";
import { NextResponse } from "next/server";

// CORS for /api/ext/v1/*. The extension authenticates with a bearer token
// (never cookies), so CORS is not the security boundary here — it only
// decides which browser origins may read responses. Allowed origins:
//   - EXTENSION_ALLOWED_ORIGINS (comma-separated, e.g.
//     "chrome-extension://abcdef...,chrome-extension://ghijk...") when set;
//   - otherwise any chrome-extension:// origin (Chrome and Edge both use it).
// Web pages (https://…) are never allowed.
function allowedOrigin(origin) {
  if (!origin) return null;
  const configured = (process.env.EXTENSION_ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (configured.length) return configured.includes(origin) ? origin : null;
  return /^chrome-extension:\/\/[a-p]{32}$/.test(origin) ? origin : null;
}

export function corsHeaders(request) {
  const origin = allowedOrigin(request.headers.get("origin"));
  const headers = {
    Vary: "Origin",
    "Cache-Control": "no-store",
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, PATCH, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type, X-Lexifyi-Ext-Version";
    headers["Access-Control-Max-Age"] = "600";
  }
  return headers;
}

export function preflight(request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

export function withCors(request, response) {
  for (const [k, v] of Object.entries(corsHeaders(request))) response.headers.set(k, v);
  return response;
}
