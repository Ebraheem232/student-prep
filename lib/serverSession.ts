import { createHmac, timingSafeEqual } from "crypto";

/**
 * HMAC-SHA256 signed cookie sessions (no dependencies).
 *
 * Cookie "sp_session" = base64url(JSON {uid, v, exp}) + "." + hex signature.
 * - HttpOnly, Secure in production, SameSite=Lax, Path=/, 14-day expiry.
 * - The signature key is SESSION_SECRET (never in the repo).
 * - `v` is the user's session_version: logout bumps it server-side, so a
 *   copied cookie stops working.
 */

export const SESSION_COOKIE = "sp_session";
const SESSION_DAYS = 14;

interface SessionPayload {
  uid: string;
  v: number;
  exp: number; // epoch ms
}

function getSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must be set (at least 32 characters)");
  }
  return secret;
}

function b64urlEncode(s: string): string {
  return Buffer.from(s, "utf-8").toString("base64url");
}

function b64urlDecode(s: string): string {
  return Buffer.from(s, "base64url").toString("utf-8");
}

function sign(data: string): string {
  return createHmac("sha256", getSecret()).update(data).digest("hex");
}

/** Create the signed cookie value for a user. */
export function createSessionValue(uid: string, sessionVersion: number, now: Date = new Date()): string {
  const payload: SessionPayload = {
    uid,
    v: sessionVersion,
    exp: now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000,
  };
  const data = b64urlEncode(JSON.stringify(payload));
  return `${data}.${sign(data)}`;
}

/**
 * Verify a cookie value. Returns the payload, or null for a tampered
 * signature, malformed value, or expired session. The caller must still
 * check the session_version against the user's current version.
 */
export function verifySessionValue(
  value: string | undefined | null,
  now: Date = new Date(),
): SessionPayload | null {
  if (!value) return null;
  const dot = value.lastIndexOf(".");
  if (dot <= 0) return null;
  const data = value.slice(0, dot);
  const sig = value.slice(dot + 1);
  const expected = sign(data);
  const a = Buffer.from(sig, "utf-8");
  const b = Buffer.from(expected, "utf-8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(b64urlDecode(data)) as SessionPayload;
    if (
      typeof payload.uid !== "string" ||
      typeof payload.v !== "number" ||
      typeof payload.exp !== "number" ||
      payload.exp <= now.getTime()
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

/** Cookie attributes for Set-Cookie (created or cleared). */
export function sessionCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

/** Extract the cookie value from a NextRequest's Cookie header. */
export function getSessionCookie(req: Request): string | undefined {
  const header = req.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === SESSION_COOKIE) {
      return part.slice(eq + 1).trim();
    }
  }
  return undefined;
}
