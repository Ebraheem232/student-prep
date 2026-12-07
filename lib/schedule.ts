import { ExistingTask, Gap, Resource, ResourceType, ScheduledTask } from "./types";
import { todayInKl } from "./timezone";
import { Holiday } from "./holidays";
import { Temporal } from "@js-temporal/polyfill";

/** lab = base*1.5, video = base*1.25, else base. */
export function effectiveHours(base: number, type: ResourceType): number {
  if (type === "lab") return Math.round(base * 1.5 * 100) / 100;
  if (type === "video") return Math.round(base * 1.25 * 100) / 100;
  return base;
}

/** Number of days the plan spans. */
export const PLAN_HORIZON_DAYS = 28;
/** Number of weeks the plan spans. */
export const PLAN_HORIZON_WEEKS = 4;

interface DayGap {
  date: Temporal.PlainDate;
  gaps: Gap[];
}

/** Full-day free gap used for public holidays (08:00-22:00). */
const HOLIDAY_GAP: Gap = { day: -1, start: "08:00", end: "22:00", minutes: 14 * 60 };

/**
 * Map recurring weekly gaps onto concrete dates starting from startDate
 * (inclusive). Holidays (when used) override the weekday pattern: the whole
 * day 08:00-22:00 is free. When `useHolidays` is false, holiday dates get NO
 * gaps at all (nothing is scheduled on them).
 */
function daysFromGaps(
  gaps: Gap[],
  startDate: Temporal.PlainDate,
  holidays: Map<string, Holiday> = new Map(),
  useHolidays = false,
): DayGap[] {
  const byDay = new Map<number, Gap[]>();
  for (const g of gaps) {
    const list = byDay.get(g.day) ?? [];
    list.push(g);
    byDay.set(g.day, list);
  }
  const days: DayGap[] = [];
  for (let i = 0; i < PLAN_HORIZON_DAYS; i++) {
    const date = startDate.add({ days: i });
    const holiday = holidays.get(date.toString());
    if (holiday) {
      days.push({ date, gaps: useHolidays ? [HOLIDAY_GAP] : [] });
      continue;
    }
    const dayIdx = (date.dayOfWeek - 1) as number;
    days.push({ date, gaps: byDay.get(dayIdx) ?? [] });
  }
  return days;
}

export interface ScheduleOptions {
  targetRole: string;
  weeklyHours: number;
  startDate: Temporal.PlainDate;
}

/**
 * Place resources into gaps:
 * - filter by target role, ordered by type (course, lab, article, video) then hours
 * - skip resources already completed (all effective hours done)
 * - split long tasks across gaps; a task needs a >= 30 min slot to start
 * - never schedule more than weeklyHours per ISO week (Mon-Sun), counting
 *   already-done hours from prior weeks' tasks toward the cap
 * - leftovers overflow to later days within the 4-week horizon
 *
 * doneHoursByResource: effective hours already completed per resource id.
 *   A resource is treated as complete only when ALL its effective hours are done.
 */
export function schedule(
  resources: Resource[],
  gaps: Gap[],
  weeklyHours: number,
  startDate: Temporal.PlainDate,
  targetRole: string,
  doneHoursByResource: Map<string, number> = new Map(),
  doneHoursByWeek: Map<string, number> = new Map(),
  /** Minutes since midnight; on the FIRST day only slots starting at/after
   *  this are used (N2: never schedule in the past). */
  firstDayNotBeforeMin?: number,
  /** When true the weekly hours may also be placed on Saturday and Sunday.
   *  Default false: weekend free time is never used. */
  includeWeekends?: boolean,
  /** Public holidays by ISO date. With includeWeekends (the "Include
   *  weekends & public holidays" toggle) ON, a holiday's whole day is free;
   *  with it OFF, nothing is scheduled on a holiday. */
  holidays: Map<string, Holiday> = new Map(),
): ScheduledTask[] {
  const usableGaps = includeWeekends ? gaps : gaps.filter((g) => g.day <= 4);
  const pool = resources
    .filter((r) => r.roleTags.includes(targetRole))
    .sort((a, b) => {
      // role-specific resources (only this role's tag) come first, so a
      // Cybersecurity plan starts with TryHackMe/Linux, not shared SQL/Python
      const specificity =
        (a.roleTags.length === 1 ? 0 : 1) - (b.roleTags.length === 1 ? 0 : 1);
      if (specificity !== 0) return specificity;
      const order: Record<ResourceType, number> = { course: 0, lab: 1, article: 2, video: 3 };
      const d = order[a.type] - order[b.type];
      if (d !== 0) return d;
      return a.baseHours - b.baseHours;
    })
    .map((r) => {
      const total = effectiveHours(r.baseHours, r.type);
      const done = doneHoursByResource.get(r.id) ?? 0;
      return { id: r.id, remaining: Math.max(0, Math.round((total - done) * 100) / 100) };
    })
    // fully-completed resources leave the pool entirely
    .filter((item) => item.remaining > 0);

  // the user's weekly hours ARE the weekly target. If content runs out
  // before week 4 the plan just ends earlier; if the hours don't fit the
  // free gaps/daily cap, the UI explains that separately.
  const weeklyTarget = Math.max(45 / 60, weeklyHours);

  /** Hard max hours on any single day, whatever the weekly hours. */
  const ABSOLUTE_DAILY_CAP_HOURS = 6;
  /** Max length of a single study session. */
  const MAX_SESSION_HOURS = 2;
  /** Minimum study session / free-gap length used for placing tasks. */
  const MIN_SESSION_MINUTES = 45;
  /** A resource's last bit (< 45 min) may still be placed as a 30-min session. */
  const REMAINDER_MINUTES = 30;
  /** Max hours a single resource may take in one week when others are unfinished. */
  const MAX_HOURS_PER_RESOURCE_PER_WEEK = 4;

  const days = daysFromGaps(usableGaps, startDate, holidays, includeWeekends === true);
  // weekly consumption keyed by ISO week start (Monday) date string;
  // pre-loaded with hours already completed this week so the cap counts them
  const weeklyConsumed = new Map<string, number>(doneHoursByWeek);
  const tasks: ScheduledTask[] = [];
  // hours already placed per resource in the current week (for the variety cap)
  const weekResourceHours = new Map<string, number>();

  // usable days (free gaps) per week, for the daily cap and weekend spread
  const usableDays = days.filter((d) => d.gaps.length > 0);
  const remainingUsableByWeek = new Map<string, number>();
  for (const d of usableDays) {
    const wk = d.date.subtract({ days: d.date.dayOfWeek - 1 }).toString();
    remainingUsableByWeek.set(wk, (remainingUsableByWeek.get(wk) ?? 0) + 1);
  }

  for (const { date, gaps: dayGaps } of days) {
    const weekKey = date.subtract({ days: (date.dayOfWeek - 1) }).toString();
    if (!weekResourceHours.size || !tasks.some((t) => weekStartOfKey(t.date) === weekKey)) {
      // entering a new week: reset per-resource counters
      weekResourceHours.clear();
    }

    // remaining weekly allowance for the rest of this week
    const weekRemaining = weeklyTarget - (weeklyConsumed.get(weekKey) ?? 0);
    // daily cap: high weekly hours spread across this week's usable days,
    // at least 3h and never above 6h in one day
    const usableDaysInWeek = remainingUsableByWeek.get(weekKey) ?? 1;
    const dailyCap = Math.min(
      ABSOLUTE_DAILY_CAP_HOURS,
      Math.max(3, Math.ceil(weeklyTarget / Math.max(1, usableDaysInWeek))),
    );
    let budget: number;
    // quantize DOWN to a 5-min multiple so the 45-min session floor can
    // never overshoot the budget (E1); the lost minutes carry forward via
    // weekRemaining on the next usable day
    const quantizeDown = (h: number) => Math.floor(h * 12) / 12;
    if (dayGaps.length === 0) {
      budget = 0; // nothing placeable today
    } else if (includeWeekends) {
      // spread across the remaining usable days of this week
      const daysLeft = remainingUsableByWeek.get(weekKey) ?? 1;
      const share = weekRemaining / daysLeft;
      budget = quantizeDown(Math.min(dailyCap, Math.max(MIN_SESSION_MINUTES / 60, share)));
      // never below one minimum session on the LAST day of the week
      if (daysLeft === 1) budget = Math.min(dailyCap, weekRemaining);
    } else {
      // weekdays only: eager fill, capped per day
      budget = Math.min(weekRemaining, dailyCap);
    }
    const dayBudgetStart = budget;
    // consume this day's share of the weekly spread (only on usable days;
    // gapless days must not eat into the remaining-day count)
    if (dayGaps.length > 0) {
      remainingUsableByWeek.set(weekKey, Math.max(0, (remainingUsableByWeek.get(weekKey) ?? 0) - 1));
    }

    for (const rawGap of dayGaps) {
      if (pool.length === 0) break;
      // N2: clip to "now" (rounded up to 15 min) ONLY on today's date;
      // every other day uses its full gaps
      let gapStart = rawGap.start;
      if (firstDayNotBeforeMin !== undefined && date.equals(startDate)) {
        const clipped = Math.max(toMin(rawGap.start), firstDayNotBeforeMin);
        gapStart = fromMin(clipped);
      }
      const gap = { ...rawGap, start: gapStart };
      if (toMin(gap.end) - toMin(gap.start) < 30) continue; // clipped away
      let cursor = gap.start;
      const gapEnd = gap.end;

      while (pool.length > 0) {
        // pick the resource with the fewest hours this week (variety);
        // if every unfinished resource is over the variety cap, fall back
        // to pool order so a single-resource user still gets a full plan
        let item = pool[0];
        const anyUncapped = pool.some(
          (p) => (weekResourceHours.get(p.id) ?? 0) < MAX_HOURS_PER_RESOURCE_PER_WEEK,
        );
        if (anyUncapped) {
          let best: { id: string; remaining: number } | null = null;
          let bestHours = Infinity;
          for (const p of pool) {
            const h = weekResourceHours.get(p.id) ?? 0;
            if (h < MAX_HOURS_PER_RESOURCE_PER_WEEK && h < bestHours) {
              best = p;
              bestHours = h;
            }
          }
          item = best ?? pool[0];
        }
        if (item.remaining <= 0) {
          pool.shift();
          continue;
        }
        const cursorMin = toMin(cursor);
        const gapEndMin = toMin(gapEnd);
        const freeMin = gapEndMin - cursorMin;

        // variety: cap the take so this resource lands at most at 4h this
        // week, unless no other unfinished resource is available
        const othersUnfinished = pool.some((p) => p !== item && p.remaining > 0);
        const weekUsed = weekResourceHours.get(item.id) ?? 0;
        const varietyLimitH = othersUnfinished
          ? Math.max(0, MAX_HOURS_PER_RESOURCE_PER_WEEK - weekUsed)
          : Infinity;

        // a resource's LAST bit of content (< 45 min) still gets placed as
        // its own short session (>= 30 min) so content is never lost;
        // regular sessions keep the 45-minute minimum
        const isRemainder = item.remaining * 60 < MIN_SESSION_MINUTES;
        const minSessionMin = isRemainder ? REMAINDER_MINUTES : MIN_SESSION_MINUTES;
        if (freeMin < minSessionMin) break; // gap too short for a session

        const takeH = Math.min(
          item.remaining,
          freeMin / 60,
          budget,
          MAX_SESSION_HOURS,
          varietyLimitH,
        );
        // a content remainder is always placeable (padded to 30 min);
        // a session limited by the remaining BUDGET may also shrink to
        // 30 min (E1: the last session of the week tops up exactly);
        // otherwise regular sessions must clear the 45-minute minimum
        const budgetLimited = budget * 60 < MIN_SESSION_MINUTES && budget * 60 >= REMAINDER_MINUTES;
        if (!isRemainder && !budgetLimited && takeH * 60 < MIN_SESSION_MINUTES) break;
        // round the session length to 5 minutes so end times stay clean
        // (no 09:53); keeps the start at the cursor. A remainder is padded
        // to at least 30 min (the few extra minutes are free, not lost
        // content). E1: when the day's remaining budget is below the 45-min
        // minimum, the last session shrinks to the budget instead of
        // overshooting the weekly target.
        const budgetFloorMin = Math.max(
          REMAINDER_MINUTES,
          Math.ceil(budget * 60 / 5) * 5,
        );
        const sessionFloorMin = isRemainder
          ? REMAINDER_MINUTES
          : Math.min(MIN_SESSION_MINUTES, budgetFloorMin);
        const takeMin = Math.max(
          sessionFloorMin,
          Math.round(takeH * 60 / 5) * 5,
        );
        const end = fromMin(cursorMin + takeMin);

        // effective hours follow the SLOT length when the slot is the
        // smaller of the two (a padded remainder keeps its true content,
        // but a budget-shrunk session must not over-credit hours)
        const effectiveH = Math.min(takeH, takeMin / 60);
        tasks.push({
          resourceId: item.id,
          date: date.toString(),
          start: cursor,
          end,
          effectiveHours: effectiveH,
        });

        item.remaining = Math.round((item.remaining - effectiveH) * 100) / 100;
        // remove the PLACED item from the pool (it may not be pool[0] —
        // the variety selection picks the least-used resource)
        const idx = pool.indexOf(item);
        if (idx !== -1) pool.splice(idx, 1);
        if (item.remaining > 0) {
          // rotate for variety: next session prefers a different resource
          pool.push(item);
        }
        weekResourceHours.set(item.id, (weekResourceHours.get(item.id) ?? 0) + effectiveH);
        cursor = end;
        budget -= effectiveH;
        // E1: don't overshoot the weekly budget — if the remaining budget
        // can't host a minimum session, stop for today
        if (budget * 60 < REMAINDER_MINUTES) break;
      }
    }
    // done hours + this day's placements = total consumed this week
    const consumed = (weeklyConsumed.get(weekKey) ?? 0) + (dayBudgetStart - budget);
    weeklyConsumed.set(weekKey, consumed);
    if (pool.length === 0) break;
  }

  return tasks;
}

/** Monday-key for an ISO date string, matching the weekly consumption keys. */
function weekStartOfKey(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const ms = Date.UTC(y, m - 1, d);
  const dow = (new Date(ms).getUTCDay() + 6) % 7; // Mon=0
  return new Date(ms - dow * 86400000).toISOString().slice(0, 10);
}

/**
 * Move unfinished tasks from past days into the next available gaps.
 * Deterministic: tasks keep their original order, are re-placed whole
 * (not split), starting from `today` (Asia/Kuala_Lumpur).
 */
export function reschedule(
  tasks: ExistingTask[],
  gaps: Gap[],
  today: Temporal.PlainDate,
  /** N3: minutes since midnight (KL). When set, TODAY's tasks whose end time
   *  is already past count as missed, and nothing is placed before it. */
  nowMin?: number,
  /** When true missed tasks may be moved into Saturday/Sunday gaps too. */
  includeWeekends?: boolean,
  /** Public holidays by ISO date: used only when includeWeekends is true. */
  holidays: Map<string, Holiday> = new Map(),
): ExistingTask[] {
  const todayStr = today.toString();
  const isMissed = (t: ExistingTask) =>
    t.status === "todo" &&
    (t.date < todayStr ||
      (nowMin !== undefined && t.date === todayStr && toMin(t.end) <= nowMin));

  const pastTodo = tasks
    .filter(isMissed)
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));

  const upcoming = tasks.filter((t) => !isMissed(t));

  if (pastTodo.length === 0) return tasks;

  const usableGaps2 = includeWeekends ? gaps : gaps.filter((g) => g.day <= 4);
  const days = daysFromGaps(usableGaps2, today, holidays, includeWeekends === true);
  // occupied intervals per date (from existing future tasks), to avoid double-booking
  const taken = new Map<string, [number, number][]>();
  for (const t of upcoming) {
    const list = taken.get(t.date) ?? [];
    list.push([toMin(t.start), toMin(t.end)]);
    taken.set(t.date, list);
  }

  for (const task of pastTodo) {
    const needMin = Math.round(task.effectiveHours * 60);
    let placed = false;
    for (const { date, gaps: dayGaps } of days) {
      for (const gap of dayGaps) {
        const firstDay = date.equals(today);
        // N3: never move a task into a slot that is already past
        const notBefore = firstDay && nowMin !== undefined ? nowMin : 0;
        const gapStart = Math.max(toMin(gap.start), notBefore);
        const gapEnd = toMin(gap.end);
        if (gapEnd - gapStart < needMin) continue;
        const busy = (taken.get(date.toString()) ?? []).slice().sort((a, b) => a[0] - b[0]);
        // walk the gap, skipping past any conflicting interval
        let pos = gapStart;
        let ok = false;
        while (pos + needMin <= gapEnd) {
          const clash = busy.find(([s, e]) => pos < e && pos + needMin > s);
          if (!clash) {
            ok = true;
            break;
          }
          pos = clash[1];
        }
        if (!ok) continue;
        const key = date.toString();
        const list = taken.get(key) ?? [];
        list.push([pos, pos + needMin]);
        taken.set(key, list);
        task.date = key;
        task.start = fromMin(pos);
        task.end = fromMin(pos + needMin);
        placed = true;
        break;
      }
      if (placed) break;
    }
    // if there is no room in the 4-week horizon, keep the original date
  }

  return [...upcoming, ...pastTodo];
}

// small local helpers to avoid importing from timezone.ts in hot loops
function toMin(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}
function fromMin(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// re-export for callers that want the canonical timezone helpers
export { todayInKl };
