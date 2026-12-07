import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";
import { todayInKl } from "@/lib/timezone";
import { computeLevel } from "@/lib/level";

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
    const sb = getSupabase();
    const today = todayInKl().toString();

    const { data: user, error: userErr } = await sb
      .from("users")
      .select("id")
      .eq("id", userId)
      .single();
    if (userErr || !user) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404, headers: NO_STORE },
      );
    }

    // done hours across the current plan
    const { data: tasks, error: tasksErr } = await sb
      .from("tasks")
      .select("effective_hours, status")
      .eq("user_id", userId)
      .gte("scheduled_date", today);
    if (tasksErr) throw tasksErr;
    const doneHours = (tasks ?? [])
      .filter((t) => t.status === "done")
      .reduce((s, t) => s + Number(t.effective_hours), 0);

    // coach attempts: average and the last 5 scores
    const { data: attempts, error: attemptsErr } = await sb
      .from("sim_attempts")
      .select("score, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (attemptsErr) throw attemptsErr;

    const allScores = (attempts ?? []).map((a) => a.score);
    const last5 = allScores.slice(0, 5);
    const avg =
      allScores.length > 0
        ? allScores.reduce((s, v) => s + v, 0) / allScores.length
        : 0;

    const level = computeLevel(doneHours, avg, allScores.length);

    return NextResponse.json(
      {
        done_hours: doneHours,
        attempts: allScores.length,
        average: allScores.length > 0 ? Math.round(avg * 10) / 10 : null,
        last_scores: last5,
        level: level.level,
        next_level_hint: level.next,
      },
      { headers: NO_STORE },
    );
  } catch (e) {
    console.error("[api/progress] failed:", String(e).slice(0, 200));
    return NextResponse.json(
      { error: "Could not load progress" },
      { status: 500, headers: NO_STORE },
    );
  }
}
