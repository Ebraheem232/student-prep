import { NextRequest, NextResponse } from "next/server";

/**
 * Auth guard for app pages. Without a well-formed, unexpired sp_session
 * cookie, /dashboard /roadmap /coach /timetable /profile redirect to /login.
 * With a valid-looking cookie, /login and /onboarding redirect to
 * /dashboard (no sign-up flash for logged-in users).
 *
 * The edge runtime cannot use Node's crypto module, so the HMAC signature
 * and session_version are NOT verified here — the API routes verify them
 * via getSessionUser() on every request. This is a fast UX guard: a forged
 * cookie would still get 401s from every API and the page's own /api/me
 * check.
 *
 * / and /api/* are untouched.
 */

const PROTECTED = ["/dashboard", "/roadmap", "/coach", "/timetable", "/profile"];
const AUTH_PAGES = ["/login", "/onboarding"];

function hasSessionShape(cookie: string | undefined): boolean {
  if (!cookie) return false;
  const dot = cookie.lastIndexOf(".");
  if (dot <= 0) return false;
  try {
    const payload = JSON.parse(
      Buffer.from(cookie.slice(0, dot), "base64url").toString("utf-8"),
    ) as { uid?: unknown; exp?: unknown };
    return typeof payload.uid === "string" && typeof payload.exp === "number" && payload.exp > Date.now();
  } catch {
    return false;
  }
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // find the sp_session cookie
  let cookie: string | undefined;
  const header = req.headers.get("cookie");
  if (header) {
    for (const part of header.split(";")) {
      const eq = part.indexOf("=");
      if (eq !== -1 && part.slice(0, eq).trim() === "sp_session") {
        cookie = part.slice(eq + 1).trim();
      }
    }
  }
  const loggedIn = hasSessionShape(cookie);

  if (PROTECTED.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    if (loggedIn) return NextResponse.next();
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (AUTH_PAGES.includes(pathname) && loggedIn) {
    const url = req.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/roadmap/:path*",
    "/coach/:path*",
    "/timetable/:path*",
    "/profile/:path*",
    "/login",
    "/onboarding",
  ],
};
