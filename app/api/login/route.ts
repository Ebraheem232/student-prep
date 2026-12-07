import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";
import {
  verifyPassword,
  isLocked,
  lockUntil,
  MAX_FAILED_LOGINS,
} from "@/lib/password";
import { createSessionValue } from "@/lib/serverSession";
import { buildSessionCookie } from "@/lib/sessionUser";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE = { "Cache-Control": "no-store" };
const GENERIC_ERROR = "Wrong email or password";

// best-effort IP rate limit: 20 login attempts per IP per hour
const IP_LIMIT = 20;
const ipAttempts = new Map<string, number[]>();

function ipAllowed(ip: string): boolean {
  const now = Date.now();
  const cutoff = now - 60 * 60 * 1000;
  const times = (ipAttempts.get(ip) ?? []).filter((t) => t > cutoff);
  if (times.length >= IP_LIMIT) {
    ipAttempts.set(ip, times);
    return false;
  }
  times.push(now);
  ipAttempts.set(ip, times);
  return true;
}

export async function POST(req: NextRequest) {
  let body: { email?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: GENERIC_ERROR },
      { status: 400, headers: NO_STORE },
    );
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password) {
    return NextResponse.json(
      { error: GENERIC_ERROR },
      { status: 400, headers: NO_STORE },
    );
  }

  // best-effort client IP (behind Vercel's proxy)
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!ipAllowed(ip)) {
    return NextResponse.json(
      { error: "Too many attempts. Try again later." },
      { status: 429, headers: NO_STORE },
    );
  }

  try {
    const sb = getSupabase();

    const { data: user } = await sb
      .from("users")
      .select("id, name, password_hash, failed_logins, locked_until, session_version")
      .eq("email", email)
      .maybeSingle();

    // unknown email, or account created before passwords existed
    if (!user || !user.password_hash) {
      return NextResponse.json(
        { error: GENERIC_ERROR },
        { status: 401, headers: NO_STORE },
      );
    }

    if (isLocked(user.locked_until)) {
      return NextResponse.json(
        { error: "Too many failed attempts. Try again in 15 minutes." },
        { status: 423, headers: NO_STORE },
      );
    }

    const ok = await verifyPassword(password, user.password_hash);
    if (!ok) {
      const failed = (user.failed_logins ?? 0) + 1;
      const updates: { failed_logins: number; locked_until?: string | null } = {
        failed_logins: failed,
      };
      if (failed >= MAX_FAILED_LOGINS) {
        updates.locked_until = lockUntil();
      }
      await sb.from("users").update(updates).eq("id", user.id);
      return NextResponse.json(
        { error: GENERIC_ERROR },
        { status: 401, headers: NO_STORE },
      );
    }

    // success: reset the counters
    await sb
      .from("users")
      .update({ failed_logins: 0, locked_until: null })
      .eq("id", user.id);

    // set the signed session cookie (14 days)
    const cookie = createSessionValue(user.id, user.session_version ?? 0);
    return new NextResponse(JSON.stringify({ userId: user.id, name: user.name }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "Set-Cookie": buildSessionCookie(cookie, 14 * 24 * 60 * 60),
      },
    });
  } catch (e) {
    console.error("[api/login] failed:", String(e).slice(0, 200));
    return NextResponse.json(
      { error: GENERIC_ERROR },
      { status: 500, headers: NO_STORE },
    );
  }
}
