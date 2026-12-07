import { NextRequest, NextResponse } from "next/server";

/**
 * Auth guard for app pages. Without a well-formed, unexpired sp_session
 * cookie, /dashboard /roadmap /coach /timetable /profile redirect to /login.
 *
 * /login and /onboarding are NOT redirected here: the edge runtime cannot
 * verify the session against the DB, and redirecting on a shape-valid but
 * dead cookie (deleted account, bumped version) would lock the user out of
 * the login page entirely. Those pages forward to /dashboard themselves
 * when their own /api/me check succeeds — no sign-up flash either way.
 *
 * / and /api/* are untouched.
 */

const PROTECTED = ["/dashboard", "/roadmap", "/coach", "/timetable", "/profile"];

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
  if (!PROTECTED.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    return NextResponse.next();
  }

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

  if (hasSessionShape(cookie)) {
    return NextResponse.next();
  }

  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/roadmap/:path*",
    "/coach/:path*",
    "/timetable/:path*",
    "/profile/:path*",
  ],
};
