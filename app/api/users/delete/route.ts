import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";
import { getSessionUser, unauthorized, clearSessionCookieHeader } from "@/lib/sessionUser";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) return unauthorized();
  const userId = session.id;

  try {
    const sb = getSupabase();

    const { count, error } = await sb
      .from("users")
      .delete({ count: "exact" })
      .eq("id", userId);
    if (error) throw error;

    if ((count ?? 0) === 0) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404, headers: NO_STORE },
      );
    }

    // dependent rows (busy_slots, tasks, sim_attempts, email_sends) are
    // removed by the database's ON DELETE CASCADE
    return new NextResponse(JSON.stringify({ deleted: true }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "Set-Cookie": clearSessionCookieHeader(),
      },
    });
  } catch (e) {
    console.error("[api/users/delete] failed:", String(e).slice(0, 200));
    return NextResponse.json(
      { error: "Could not delete the account" },
      { status: 500, headers: NO_STORE },
    );
  }
}
