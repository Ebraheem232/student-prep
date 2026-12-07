export interface RoadmapTask {
  id: string;
  resourceId: string;
  date: string; // ISO "YYYY-MM-DD"
  start: string; // "HH:MM"
  end: string; // "HH:MM"
  effective_hours: number;
  status: "todo" | "done";
  title: string;
  url: string;
  type: string;
}

export interface WeekGroup {
  /** ISO Monday date of the week */
  weekStart: string;
  tasks: RoadmapTask[];
  doneHours: number;
  totalHours: number;
}

function toUtc(iso: string): number {
  // treat the ISO date as UTC to derive the weekday deterministically
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function isoOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Monday-based week-start key for an ISO date (independent of runtime TZ). */
export function weekStartOf(iso: string): string {
  const ms = toUtc(iso);
  const dow = (new Date(ms).getUTCDay() + 6) % 7; // Mon=0
  return isoOf(ms - dow * 86400000);
}

/**
 * Group tasks into Monday-based weeks, sorted chronologically.
 * Pure: no dates/times are computed from the clock.
 */
export function groupByWeek(tasks: RoadmapTask[]): WeekGroup[] {
  const byWeek = new Map<string, RoadmapTask[]>();
  for (const t of tasks) {
    const key = weekStartOf(t.date);
    const list = byWeek.get(key) ?? [];
    list.push(t);
    byWeek.set(key, list);
  }
  return Array.from(byWeek.keys())
    .sort()
    .map((weekStart) => {
      const weekTasks = byWeek
        .get(weekStart)!
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
      const doneHours = weekTasks
        .filter((t) => t.status === "done")
        .reduce((s, t) => s + t.effective_hours, 0);
      const totalHours = weekTasks.reduce((s, t) => s + t.effective_hours, 0);
      return { weekStart, tasks: weekTasks, doneHours, totalHours };
    });
}
