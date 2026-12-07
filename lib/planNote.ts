import { effectiveHours } from "./schedule";
import { Resource } from "./types";

/**
 * The one plan note shown on the dashboard and roadmap. Shared by
 * /api/plan (after generating) and /api/tasks (on load) so both pages
 * always display the same message.
 *
 * - all (or nearly all, >= total-1h) content placed -> finish-by date
 * - less placed, but the weekly hours were fully hosted -> covered X of Y
 * - the weekly hours couldn't fit in a full week -> fits-about per week
 */
export function buildPlanNote(args: {
  weeklyHours: number;
  targetRole: string;
  /** role resources (for the content total) */
  resources: Resource[];
  /** the placed tasks */
  tasks: { date: string; effectiveHours: number }[];
  /** effective hours already completed per resource id */
  doneHoursByResource: Map<string, number>;
}): string | null {
  const { weeklyHours, targetRole, resources, tasks, doneHoursByResource } = args;

  if (tasks.length === 0) return null;

  const totalAvailable = resources
    .filter((r) => r.roleTags.includes(targetRole))
    .reduce(
      (sum, r) =>
        sum + Math.max(0, effectiveHours(r.baseHours, r.type) - (doneHoursByResource.get(r.id) ?? 0)),
      0,
    );
  const placedHours = tasks.reduce((s, t) => s + t.effectiveHours, 0);

  // highest hours actually placed in one full week: the max weekly total.
  // The finish-by branch has already handled plans that completed their
  // content, so here a lower last week usually means truncated free time,
  // and the max is the honest "what fits" number.
  const hoursByWeek = new Map<string, number>();
  for (const t of tasks) {
    const [y, m, d] = t.date.split("-").map(Number);
    const ms = Date.UTC(y, m - 1, d);
    const dow = (new Date(ms).getUTCDay() + 6) % 7;
    const key = new Date(ms - dow * 86400000).toISOString().slice(0, 10);
    hoursByWeek.set(key, (hoursByWeek.get(key) ?? 0) + t.effectiveHours);
  }
  const maxFullWeek =
    hoursByWeek.size > 0 ? Math.max(...Array.from(hoursByWeek.values())) : 0;

  if (placedHours >= totalAvailable - 1) {
    const lastDate = tasks.map((t) => t.date).sort().at(-1) as string;
    const fmt = new Intl.DateTimeFormat("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "Asia/Kuala_Lumpur",
    });
    return `At ${weeklyHours}h/week you'll finish all ${totalAvailable.toFixed(1)}h of ${targetRole} content by ${fmt.format(new Date(`${lastDate}T12:00:00+08:00`))}. After that, keep practising in the Coach.`;
  }
  if (maxFullWeek + 0.05 < weeklyHours) {
    return `You asked for ${weeklyHours}h/week; your free time fits about ${maxFullWeek.toFixed(1)}h/week.`;
  }
  return `At ${weeklyHours}h/week you'll cover ${placedHours.toFixed(0)}h of the ${totalAvailable.toFixed(0)}h ${targetRole} content in the next 4 weeks.`;
}
