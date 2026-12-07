import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";
import { getSessionUser, unauthorized } from "@/lib/sessionUser";
import { computeGaps } from "@/lib/gaps";
import { checkIpHourly } from "@/lib/globalLimits";
import { schedule, effectiveHours } from "@/lib/schedule";
import { isHoliday, Holiday } from "@/lib/holidays";
import { todayInKl, nowInKl } from "@/lib/timezone";
import { Temporal } from "@js-temporal/polyfill";
import { BusySlot, Resource, ScheduledTask } from "@/lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE = { "Cache-Control": "no-store" };

interface KeptTask {
  date: string;
  start: string;
  end: string;
}

/** Drop new tasks that overlap a kept (done) task on the same date. */
function overlapsKept(task: ScheduledTask, kept: KeptTask[]): boolean {
  return kept.some(
    (k) =>
      task.date === k.date &&
      task.start < k.end &&
      task.end > k.start,
  );
}

export async function POST(req: NextRequest) {
  // body is ignored; the plan always belongs to the session user
  await req.json().catch(() => null);

  const session = await getSessionUser(req);
  if (!session) return unauthorized();
  const userId = session.id;

  try {
    const sb = getSupabase();
    const today = todayInKl();

    // user; include_weekends/state may be missing until the schema patch is applied
    let { data: user, error: userErr } = await sb
      .from("users")
      .select("id, weekly_hours, target_role, include_weekends, state")
      .eq("id", userId)
      .single();
    if (userErr && (userErr.code === "42703" || userErr.code === "PGRST204")) {
      // degrade safely when the newer columns are not applied yet
      const retry = await sb
        .from("users")
        .select("id, weekly_hours, target_role")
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
    const includeWeekends = user.include_weekends === true;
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

    // plan generation limit: 10 per user per hour (M6)
    if (!checkIpHourly("plan-user", userId, 10)) {
      return NextResponse.json(
        { error: "Too many plan generations — try again in an hour." },
        { status: 429, headers: NO_STORE },
      );
    }
    const weeklyHours = user.weekly_hours as number;
    const targetRole = user.target_role as string;

    // resources for the role
    const { data: rawResources, error: resErr } = await sb
      .from("resources")
      .select("id, title, url, type, base_hours, role_tags, skill_tag")
      .contains("role_tags", [targetRole]);
    if (resErr) throw resErr;

    if (!rawResources || rawResources.length === 0) {
      return NextResponse.json(
        { error: `No resources found for role "${targetRole}"` },
        { status: 400, headers: NO_STORE },
      );
    }

    const resources: Resource[] = rawResources.map((r) => ({
      id: r.id,
      title: r.title,
      url: r.url,
      type: r.type,
      baseHours: Number(r.base_hours),
      roleTags: r.role_tags ?? [],
      skillTag: r.skill_tag,
    }));

    // busy slots -> gaps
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
    if (gaps.length === 0) {
      return NextResponse.json(
        {
          tasks: [],
          message:
            "No free gaps of 30+ minutes found between 08:00 and 22:00 — adjust your timetable.",
        },
        { headers: NO_STORE },
      );
    }

    // kept tasks: done tasks from today onward must not be double-booked
    const { data: rawDone, error: doneErr } = await sb
      .from("tasks")
      .select("resource_id, scheduled_date, start_time, end_time, effective_hours, status")
      .eq("user_id", userId)
      .eq("status", "done")
      .gte("scheduled_date", today.toString());
    if (doneErr) throw doneErr;

    const kept: KeptTask[] = (rawDone ?? []).map((t) => ({
      date: t.scheduled_date,
      start: String(t.start_time).slice(0, 5),
      end: String(t.end_time).slice(0, 5),
    }));

    // ALL done hours per resource: a resource is skipped on regen only when
    // every one of its effective hours has been completed
    const { data: rawDoneAll, error: doneAllErr } = await sb
      .from("tasks")
      .select("resource_id, scheduled_date, effective_hours")
      .eq("user_id", userId)
      .eq("status", "done");
    if (doneAllErr) throw doneAllErr;

    const doneHoursByResource = new Map<string, number>();
    const doneHoursByWeek = new Map<string, number>();
    for (const t of rawDoneAll ?? []) {
      doneHoursByResource.set(
        t.resource_id,
        (doneHoursByResource.get(t.resource_id) ?? 0) + Number(t.effective_hours),
      );
      // done hours in the current week count toward that week's cap
      const date = Temporal.PlainDate.from(String(t.scheduled_date));
      const weekKey = date.subtract({ days: date.dayOfWeek - 1 }).toString();
      const withinHorizon = weekKey >= today.subtract({ days: today.dayOfWeek - 1 }).toString();
      if (withinHorizon) {
        doneHoursByWeek.set(
          weekKey,
          (doneHoursByWeek.get(weekKey) ?? 0) + Number(t.effective_hours),
        );
      }
    }

    // N2: never schedule in the past — on today, slots start no earlier
    // than "now" rounded up to the next 15 minutes
    const nowDt = nowInKl();
    const nowMin = Math.ceil((nowDt.hour * 60 + nowDt.minute) / 15) * 15;

    const scheduled = schedule(
      resources,
      gaps,
      weeklyHours,
      today,
      targetRole,
      doneHoursByResource,
      doneHoursByWeek,
      nowMin,
      includeWeekends,
      holidays,
    );
    const tasks = scheduled.filter((t) => !overlapsKept(t, kept));

    // plan info: remaining content for the role, when the user will finish
    // it at their weekly hours, or how much their free time actually fits
    const totalAvailable = resources
      .filter((r) => r.roleTags.includes(targetRole))
      .reduce(
        (sum, r) =>
          sum +
          Math.max(
            0,
            effectiveHours(r.baseHours, r.type) - (doneHoursByResource.get(r.id) ?? 0),
          ),
        0,
      );
    const placedHours = tasks.reduce((s, t) => s + t.effectiveHours, 0);
    let spreadNote: string | null = null;
    if (tasks.length === 0) {
      // nothing could be placed; the gaps message covers this
      spreadNote = null;
    } else if (placedHours + 0.05 < totalAvailable) {
      // asked for more hours than the free time / caps could host
      spreadNote = `You asked for ${weeklyHours}h/week; your free time fits about ${placedHours.toFixed(1)}h/week.`;
    } else {
      // all content placed: when does the plan end?
      const lastDate = tasks.map((t) => t.date).sort().at(-1) as string;
      const fmt = new Intl.DateTimeFormat("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
        timeZone: "Asia/Kuala_Lumpur",
      });
      spreadNote = `At ${weeklyHours}h/week you'll finish all ${totalAvailable.toFixed(1)}h of ${targetRole} content by ${fmt.format(new Date(`${lastDate}T12:00:00+08:00`))}. After that, keep practising in the Coach.`;
    }

    // idempotent regenerate: delete todo >= today, insert new, keep done
    const { error: txError } = await sb.rpc("regenerate_tasks", {
      p_user_id: userId,
      p_today: today.toString(),
      p_tasks: tasks.map((t) => ({
        resourceId: t.resourceId,
        date: t.date,
        start: t.start,
        end: t.end,
        effectiveHours: t.effectiveHours,
      })),
    });
    if (txError) throw txError;

    // return the generated plan with resource details
    const { data: rawTasks, error: tasksErr } = await sb
      .from("tasks")
      .select(
        "scheduled_date, start_time, end_time, effective_hours, resources(title, url, type)",
      )
      .eq("user_id", userId)
      .gte("scheduled_date", today.toString())
      .order("scheduled_date")
      .order("start_time");
    if (tasksErr) throw tasksErr;

    const out = (rawTasks ?? []).map((t) => {
      const res = Array.isArray(t.resources) ? t.resources[0] : t.resources;
      return {
        date: t.scheduled_date,
        start: String(t.start_time).slice(0, 5),
        end: String(t.end_time).slice(0, 5),
        effective_hours: Number(t.effective_hours),
        title: res?.title ?? "",
        url: res?.url ?? "",
        type: res?.type ?? "",
      };
    });

    return NextResponse.json(
      { tasks: out, message: null, spread_note: spreadNote },
      { headers: NO_STORE },
    );
  } catch (e) {
    console.error("[api/plan] failed:", e);
    const message =
      e && typeof e === "object" && "message" in e
        ? String((e as { message?: unknown }).message)
        : "Unexpected error";
    return NextResponse.json(
      { error: `Could not generate plan: ${message}` },
      { status: 500, headers: NO_STORE },
    );
  }
}
