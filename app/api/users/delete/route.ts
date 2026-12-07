import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(req: NextRequest) {
  let body: { userId?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400, headers: NO_STORE },
    );
  }

  const userId = typeof body.userId === "string" ? body.userId : "";
  if (!/^[0-9a-f-]{36}$/i.test(userId)) {
    return NextResponse.json(
      { error: "Missing or invalid userId" },
      { status: 400, headers: NO_STORE },
    );
  }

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
    return NextResponse.json(
      { deleted: true },
      { headers: NO_STORE },
    );
  } catch (e) {
    console.error("[api/users/delete] failed:", String(e).slice(0, 200));
    return NextResponse.json(
      { error: "Could not delete the account" },
      { status: 500, headers: NO_STORE },
    );
  }
}
