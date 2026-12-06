import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get("userId");
  if (!userId || !/^[0-9a-f-]{36}$/i.test(userId)) {
    return NextResponse.json(
      { error: "Missing or invalid userId" },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const { data, error } = await getSupabase()
      .from("sim_attempts")
      .select("id, scenario, score, feedback, rewrite, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(5);

    if (error) throw error;

    return NextResponse.json(
      {
        attempts: (data ?? []).map((a) => ({
          id: a.id,
          scenario: a.scenario,
          score: a.score,
          feedback: a.feedback,
          rewrite: a.rewrite,
          created_at: a.created_at,
        })),
      },
      { headers: NO_STORE },
    );
  } catch (e) {
    console.error("[api/coach/history] failed:", String(e).slice(0, 300));
    return NextResponse.json(
      { error: "Could not load history" },
      { status: 500, headers: NO_STORE },
    );
  }
}
