"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { groupByWeek, RoadmapTask } from "@/lib/roadmap";
import { computePartLabels } from "@/lib/partLabels";
import { buildIcs } from "@/lib/ics";
import CalendarButton from "@/components/CalendarButton";
import { formatDay, formatWeekRange } from "@/lib/dateFormat";
import { formatDuration } from "@/lib/duration";
import { isHoliday } from "@/lib/holidays";



/** "Today" in Asia/Kuala_Lumpur (client side). */
function klToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function weekStartOf(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const ms = Date.UTC(y, m - 1, d);
  const dow = (new Date(ms).getUTCDay() + 6) % 7;
  return new Date(ms - dow * 86400000).toISOString().slice(0, 10);
}

function downloadIcs(tasks: RoadmapTask[], scope: "week" | "all") {
  // (kept pure: performs the Blob download)
  const todo = tasks.filter((t) => t.status === "todo");
  const selected =
    scope === "all"
      ? todo
      : todo.filter((t) => weekStartOf(t.date) === weekStartOf(klToday()));
  if (selected.length === 0) return;
  const ics = buildIcs(selected, new Date());
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "student-prep-plan.ics";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** How many todo tasks fall in the export scope (for the confirmation note). */
function countForScope(tasks: { date: string; status: string }[], scope: "week" | "all", today: string): number {
  const todo = tasks.filter((t) => t.status === "todo");
  if (scope === "all") return todo.length;
  const ws = weekStartOf(today);
  const we = new Date(new Date(ws + "T00:00:00Z").getTime() + 7 * 86400000).toISOString().slice(0, 10);
  return todo.filter((t) => t.date >= ws && t.date < we).length;
}

export default function Roadmap() {
  const router = useRouter();
  const [tasks, setTasks] = useState<RoadmapTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openWeek, setOpenWeek] = useState<string | null>(null);
  const [downloadNote, setDownloadNote] = useState<string | null>(null);
  // "all" opens every week; otherwise openWeek controls a single week
  const [expandAll, setExpandAll] = useState(false);

  const today = useMemo(() => klToday(), []);

  const [spreadNote, setSpreadNote] = useState<string | null>(null);
  // user's state, for public-holiday tags on day headers
  const [userState, setUserState] = useState<string>("");

  useEffect(() => {
    // H3 follow-up: weekly-hours explanation (content vs the user's choice)
    (async () => {
      try {
        const me = await fetch("/api/me").then((r) => (r.ok ? r.json() : null));
        if (!me?.userId) return;
        const prof = await fetch(`/api/users/${encodeURIComponent(me.userId)}`).then((r) =>
          r.ok ? r.json() : null,
        );
        if (typeof prof?.state === "string") setUserState(prof.state);
        const weeklyHours = prof?.weekly_hours;
        if (!weeklyHours) return;
        const tasksRes = await fetch("/api/tasks");
        const tasksData = tasksRes.ok ? await tasksRes.json() : { tasks: [] };
        const allTasks: { date: string; effective_hours: number }[] = tasksData.tasks ?? [];
        if (!allTasks.length) return;
        const totalHours = allTasks.reduce((s, t) => s + t.effective_hours, 0);
        const lastDate = allTasks.map((t) => t.date).sort().at(-1) as string;
        const fmt = new Intl.DateTimeFormat("en-GB", {
          weekday: "short",
          day: "numeric",
          month: "short",
          timeZone: "Asia/Kuala_Lumpur",
        });
        setSpreadNote(
          `At ${weeklyHours}h/week you'll finish all ${totalHours.toFixed(1)}h by ${fmt.format(new Date(`${lastDate}T12:00:00+08:00`))}. After that, keep practising in the Coach.`,
        );
      } catch {
        // note is non-critical
      }
    })();
  }, []);

  useEffect(() => {
    fetch("/api/tasks")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? `Load failed (${res.status})`);
        setTasks(
          (data.tasks ?? []).map(
            (t: {
              id: string;
              resourceId: string;
              date: string;
              start: string;
              end: string;
              effective_hours: number;
              status: "todo" | "done";
              title: string;
              url: string;
              type: string;
            }) => ({
              id: t.id,
              resourceId: t.resourceId,
              date: t.date,
              start: t.start,
              end: t.end,
              effective_hours: t.effective_hours,
              status: t.status,
              title: t.title,
              url: t.url,
              type: t.type,
            }),
          ),
        );
      })
      .catch(() => setError("Could not load your plan."))
      .finally(() => setLoading(false));
  }, [router]);

  const weeks = useMemo(() => groupByWeek(tasks), [tasks]);
  const partLabels = useMemo(
    () => computePartLabels(tasks.map((t) => ({ id: t.id, resourceId: t.resourceId, date: t.date, start: t.start }))),
    [tasks],
  );
  const currentWeekStart = useMemo(() => weekStartOf(today), [today]);
  const effectiveOpenWeek = openWeek ?? currentWeekStart;

  function toggleExpandAll() {
    const next = !expandAll;
    setExpandAll(next);
    if (!next) {
      // collapsing returns to the default single open week
      setOpenWeek(null);
    }
  }

  if (loading) {
    return <p className="text-sm text-muted">Loading your roadmap…</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">4-week roadmap</h1>
          <p className="mt-1 text-sm text-muted">
            All times are Malaysia time (Asia/Kuala_Lumpur). Tap a week to expand it.
          </p>
        </div>
        <CalendarButton
          disabled={tasks.filter((t) => t.status === "todo").length === 0}
          onDownload={(scope) => {
            downloadIcs(tasks, scope);
            const count = countForScope(tasks, scope, today);
            setDownloadNote(
              `Downloaded ${count} event${count === 1 ? "" : "s"} for ${
                scope === "week" ? "this week" : "all 4 weeks"
              }.`,
            );
          }}
        />
      </div>

      {spreadNote && (
        <p className="rounded-xl border border-line bg-card px-4 py-3 text-[13px] text-muted">
          {spreadNote}
        </p>
      )}

      {downloadNote && (
        <p className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
          {downloadNote}
        </p>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300">
          {error}
        </div>
      )}

      {tasks.length > 0 && (
        <div className="flex items-center justify-end">
          <button
            onClick={toggleExpandAll}
            aria-pressed={expandAll}
            className="inline-flex h-11 items-center rounded-xl px-3 text-sm font-medium text-muted transition-colors duration-150 hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong dark:hover:text-accent"
          >
            {expandAll ? "Collapse all" : "Expand all"}
          </button>
        </div>
      )}

      {tasks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-card px-4 py-12 text-center shadow-sm dark:shadow-none">
          <p className="text-sm text-muted">No plan yet.</p>
          <Link
            href="/timetable"
            className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-accent-strong px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-accent-strong dark:bg-accent-strong dark:hover:bg-accent-strong"
          >
            Build my plan
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {weeks.map((w) => {
            const isCurrent = w.weekStart === currentWeekStart;
            const isOpen = expandAll || w.weekStart === effectiveOpenWeek;
            const pct =
              w.totalHours > 0
                ? Math.round((w.doneHours / w.totalHours) * 100)
                : 0;
            // focus: 1-3 resources with the most hours this week
            const hoursByResource = new Map<string, { title: string; hours: number }>();
            for (const t of w.tasks) {
              const cur = hoursByResource.get(t.resourceId) ?? { title: t.title, hours: 0 };
              cur.hours += t.effective_hours;
              hoursByResource.set(t.resourceId, cur);
            }
            const focus = Array.from(hoursByResource.values())
              .sort((a, b) => b.hours - a.hours)
              .slice(0, 3);
            // group rows by day
            const byDay = new Map<string, RoadmapTask[]>();
            for (const t of w.tasks) {
              const list = byDay.get(t.date) ?? [];
              list.push(t);
              byDay.set(t.date, list);
            }
            const days = Array.from(byDay.keys()).sort();
            return (
              <section
                key={w.weekStart}
                className={`rounded-2xl border shadow-sm dark:shadow-none ${
                  isCurrent
                    ? "border-accent bg-card dark:border-accent-strong"
                    : "border-line bg-card"
                }`}
              >
                <button
                  onClick={() =>
                    setOpenWeek(isOpen && openWeek !== null ? null : w.weekStart)
                  }
                  aria-expanded={isOpen}
                  className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-4 text-left sm:px-5"
                >
                  <span className="flex items-center gap-2">
                    <span
                      className={`text-xs font-bold uppercase tracking-wide ${
                        isCurrent
                          ? "rounded-full bg-accent-soft px-2 py-0.5 text-accent-strong dark:bg-accent-soft dark:text-accent"
                          : "hidden"
                      }`}
                    >
                      This week
                    </span>
                    <span className="text-base font-semibold text-ink">
                      {formatWeekRange(w.weekStart)}
                    </span>
                  </span>
                  <span className="text-sm text-muted">
                    {w.doneHours.toFixed(1)} of {w.totalHours.toFixed(1)} hours done
                  </span>
                </button>
                <div className="px-4 pb-3 sm:px-5">
                  <div
                    className="h-2 w-full overflow-hidden rounded-full bg-line"
                    role="progressbar"
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`Week of ${w.weekStart} progress`}
                  >
                    <div
                      className="h-full rounded-full bg-accent-strong transition-all duration-200 dark:bg-accent"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  {isOpen && focus.length > 0 && (
                    <p className="mt-3 text-sm text-muted">
                      <span className="font-semibold text-ink">Focus:</span>{" "}
                      {focus.map((f) => `${f.title} (${f.hours}h)`).join(" · ")}
                    </p>
                  )}
                </div>
                {isOpen && (
                  <div className="border-t border-line">
                    {days.map((date) => {
                      const dayTasks = byDay.get(date)!;
                      const dayHours = dayTasks.reduce((s, t) => s + t.effective_hours, 0);
                      const holiday = isHoliday(date, userState);
                      return (
                        <div key={date}>
                          <h3 className="flex items-baseline gap-2 border-b border-line bg-background/50 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted sm:px-5">
                            {formatDay(date)}
                            {holiday && (
                              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-accent-strong dark:bg-accent-strong/20 dark:text-accent">
                                Public holiday · {holiday.name}
                              </span>
                            )}
                            <span className="font-normal normal-case tracking-normal">
                              {dayHours.toFixed(1)}h
                            </span>
                          </h3>
                          <ul className="divide-y divide-line">
                            {dayTasks.map((t) => {
                              const part = partLabels.partOf.get(t.id);
                              return (
                                <li
                                  key={t.id}
                                  className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3 sm:px-5"
                                >
                                  <span className="font-mono text-sm text-muted">
                                    {t.start}–{t.end}
                                  </span>
                                  <a
                                    href={t.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`text-sm underline decoration-transparent transition-colors duration-150 hover:decoration-current ${
                                      t.status === "done"
                                        ? "text-muted line-through"
                                        : "text-accent-strong dark:text-accent"
                                    }`}
                                  >
                                    {t.title}
                                  </a>
                                  {part && (
                                    <span className="rounded-full bg-line/50 px-2 py-0.5 text-xs font-medium text-ink dark:bg-line/40 dark:text-ink">
                                      {part}
                                    </span>
                                  )}
                                  <span className="rounded-full bg-line/50 px-2 py-0.5 text-xs font-medium capitalize text-ink dark:bg-line/40 dark:text-ink">
                                    {t.type}
                                  </span>
                                  <span className="text-xs text-muted">{formatDuration(t.effective_hours)}</span>
                                  {t.status === "done" && (
                                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                      done
                                    </span>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
