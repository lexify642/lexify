import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

// Whole app is an internal firm tool — everything requires a session except
// the login screen itself and the OTP endpoints that power it.
// /api/ext/ is the Filing Assistant browser extension's API: it has no
// cookie session and authenticates every request itself with a paired
// device's bearer token (lib/efiling/extAuth.js → requireExtension).
const PUBLIC_PATHS = ["/login", "/sw.js"];
const PUBLIC_API_PREFIXES = ["/api/auth/", "/api/ext/"];

// The public website (app/(public)): blog, bare acts, and the files search
// engines and AI crawlers read. No login, and no Supabase auth round-trip,
// so these pages stay fast and cacheable for Google, Bing and AI search.
const WEBSITE_PREFIXES = ["/blog", "/bare-acts", "/bare-acts-sections/", "/welcome"];
const WEBSITE_FILES = ["/robots.txt", "/sitemap.xml", "/llms.txt"];

function isWebsitePath(pathname) {
  if (WEBSITE_FILES.includes(pathname)) return true;
  return WEBSITE_PREFIXES.some((p) => pathname === p || pathname.startsWith(p.endsWith("/") ? p : `${p}/`));
}

function isPublicPath(pathname) {
  if (PUBLIC_PATHS.includes(pathname)) return true;
  return PUBLIC_API_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

// Supabase keeps the session in sb-<project>-auth-token cookies (possibly chunked .0/.1).
const hasSessionCookie = (request) => request.cookies.getAll().some((c) => /^sb-.+-auth-token/.test(c.name));

export async function middleware(request) {
  const { pathname: path } = request.nextUrl;
  if (isWebsitePath(path)) return NextResponse.next();
  // Visitors without a session (and search engines) see the public home page at "/".
  if (path === "/" && !hasSessionCookie(request)) {
    const url = request.nextUrl.clone();
    url.pathname = "/welcome";
    return NextResponse.rewrite(url);
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // getUser() (not getSession()) revalidates against Supabase Auth on every
  // request instead of trusting a possibly-stale cookie payload.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");

  if (!user && !isPublicPath(pathname)) {
    if (isApi) {
      return NextResponse.json({ data: null, pagination: null, error: { message: "Sign in required.", details: null } }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("redirect", pathname + (request.nextUrl.search || ""));
    return NextResponse.redirect(url);
  }

  if (user && pathname === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
