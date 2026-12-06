import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";
import { computeGaps } from "@/lib/gaps";
import { reschedule } from "@/lib/schedule";
import { todayInKl } from "@/lib/timezone";
import { BusySlot, ExistingTask } from "@/lib/types";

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
    const today = todayInKl();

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

    // all tasks (past todo tasks are the ones to move; future ones occupy gaps)
    const { data: rawTasks, error: tasksErr } = await sb
      .from("tasks")
      .select("id, resource_id, scheduled_date, start_time, end_time, effective_hours, status")
      .eq("user_id", userId)
      .order("scheduled_date")
      .order("start_time");
    if (tasksErr) throw tasksErr;

    const tasks: ExistingTask[] = (rawTasks ?? []).map((t) => ({
      id: t.id,
      resourceId: t.resource_id,
      date: String(t.scheduled_date),
      start: String(t.start_time).slice(0, 5),
      end: String(t.end_time).slice(0, 5),
      effectiveHours: Number(t.effective_hours),
      status: t.status,
    }));

    const { data: rawSlots, error: slotsErr } = await sb
      .from("busy_slots")
      .select("day, start_time, end_time")
      .eq("user_id", userId);
    if (slotsErr) throw slotsErr;

    const busySlots: BusySlot[] = (rawSlots ?? []).map((s) => ({
      day: s.day,
      start: String(s.start_time).slice(0, 5),
      end: String(s.end_time).slice(0, 5),
    }));

    const gaps = computeGaps(busySlots);
    // reschedule() mutates task objects in place, so snapshot the original
    // placements first to know which tasks actually changed
    const before = new Map(
      tasks.map((t) => [t.id, { date: t.date, start: t.start, end: t.end }]),
    );
    const moved = reschedule(tasks, gaps, today);

    // persist only the tasks that actually changed date/start/end
    const changed = moved.filter((t) => {
      const orig = before.get(t.id);
      return orig && (orig.date !== t.date || orig.start !== t.start || orig.end !== t.end);
    });

    if (changed.length > 0) {
      const { error: txError } = await sb.rpc("move_tasks", {
        p_user_id: userId,
        p_moves: changed.map((t) => ({
          id: t.id,
          date: t.date,
          start: t.start,
          end: t.end,
        })),
      });
      if (txError) throw txError;
    }

    return NextResponse.json(
      { moved: changed.length },
      { headers: NO_STORE },
    );
  } catch (e) {
    console.error("[api/tasks/reschedule] failed:", e);
    const message =
      e && typeof e === "object" && "message" in e
        ? String((e as { message?: unknown }).message)
        : "Unexpected error";
    return NextResponse.json(
      { error: `Could not reschedule: ${message}` },
      { status: 500, headers: NO_STORE },
    );
  }
}
