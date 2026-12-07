import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";
import { getSessionCookie, verifySessionValue } from "@/lib/serverSession";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  sessionVersion: number;
}

/**
 * Resolve the logged-in user from the sp_session cookie ONLY.
 * Returns null when there is no valid session (missing/invalid cookie,
 * expired, unknown user, or stale session_version after logout).
 */
export async function getSessionUser(req: NextRequest): Promise<SessionUser | null> {
  const cookie = getSessionCookie(req);
  const payload = verifySessionValue(cookie);
  if (!payload) return null;

  const { data: user, error } = await getSupabase()
    .from("users")
    .select("id, name, email, session_version")
    .eq("id", payload.uid)
    .maybeSingle();
  if (error || !user) return null;
  // copied/stale cookie: version must match the stored one
  if (user.session_version !== payload.v) return null;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    sessionVersion: user.session_version,
  };
}

/** 401 response for routes that require a session. */
export function unauthorized(): NextResponse {
  return NextResponse.json(
    { error: "Not logged in" },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}

/** Build a Set-Cookie header value for the session cookie. */
export function buildSessionCookie(value: string, maxAgeSeconds: number): string {
  const parts = [
    `sp_session=${value}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (process.env.NODE_ENV === "production") parts.push("Secure");
  return parts.join("; ");
}

/** Set-Cookie header that clears the session cookie. */
export function clearSessionCookieHeader(): string {
  return "sp_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0";
}
