import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";
import { getSessionUser, clearSessionCookieHeader } from "@/lib/sessionUser";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * Log out: bump session_version (invalidates any copied cookie) and clear
 * the cookie. Idempotent — works even if the session is already gone.
 */
export async function POST(req: NextRequest) {
  const user = await getSessionUser(req);
  if (user) {
    // bump the version so old cookies fail verification
    const { error } = await getSupabase()
      .from("users")
      .update({ session_version: user.sessionVersion + 1 })
      .eq("id", user.id);
    if (error) {
      console.error("[api/logout] version bump failed:", error.message);
    }
  }
  return new NextResponse(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "Set-Cookie": clearSessionCookieHeader(),
    },
  });
}
