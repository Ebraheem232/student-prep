import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";
import { getSessionUser, unauthorized } from "@/lib/sessionUser";
function toMin2(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}
import { computeGaps } from "@/lib/gaps";
import { reschedule } from "@/lib/schedule";
import { isHoliday, Holiday } from "@/lib/holidays";
import { todayInKl, nowInKl } from "@/lib/timezone";
import { BusySlot, ExistingTask } from "@/lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(req: NextRequest) {
  // body is ignored; the action applies to the session user only
  await req.json().catch(() => null);

  const session = await getSessionUser(req);
  if (!session) return unauthorized();
  const userId = session.id;

  try {
    const sb = getSupabase();
    const today = todayInKl();

    // user's weekend preference; include_weekends/state may be missing until
    // the schema patch is applied (defaults to false / no state)
    let { data: user, error: userErr } = await sb
      .from("users")
      .select("include_weekends, state")
      .eq("id", userId)
      .single();
    if (userErr && (userErr.code === "42703" || userErr.code === "PGRST204")) {
      // degrade safely when the newer columns are not applied yet
      const retry = await sb
        .from("users")
        .select("id")
        .eq("id", userId)
        .single();
      user = retry.data as typeof user;
      userErr = retry.error;
    }
    if (userErr || !user) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404, headers: NO_STORE },
      );
    }
    const includeWeekends = (user as { include_weekends?: boolean }).include_weekends === true;
    const userState = typeof (user as { state?: unknown }).state === "string"
      ? ((user as { state?: string }).state as string)
      : "";

    // holidays within the 4-week horizon for this user's state
    const holidays = new Map<string, Holiday>();
    for (let i = 0; i < 28; i++) {
      const d = today.add({ days: i }).toString();
      const h = isHoliday(d, userState);
      if (h) holidays.set(d, h);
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
    const nowDt = nowInKl();
    const nowMin = nowDt.hour * 60 + nowDt.minute;
    const moved = reschedule(tasks, gaps, today, nowMin, includeWeekends, holidays);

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

    // report tasks that couldn't fit anywhere (still in the past)
    const stillMissed = moved.filter(
      (t) =>
        t.status === "todo" &&
        (t.date < today.toString() ||
          (t.date === today.toString() && toMin2(t.end) <= nowMin)),
    );

    return NextResponse.json(
      { moved: changed.length, unmoved: stillMissed.length },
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
