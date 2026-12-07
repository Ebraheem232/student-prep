"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { getUserId } from "@/lib/session";
import { groupByWeek, RoadmapTask } from "@/lib/roadmap";
import { computePartLabels } from "@/lib/partLabels";
import { buildIcs } from "@/lib/ics";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `${DAY_LABELS[dt.getUTCDay()]} ${d}/${m}`;
}

function formatWeek(weekStart: string): string {
  const [y, m, d] = weekStart.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, d));
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  const fmt = (dt: Date) =>
    `${dt.getUTCDate()}/${dt.getUTCMonth() + 1}`;
  return `Week of ${fmt(start)} – ${fmt(end)}`;
}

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

export default function Roadmap() {
  const router = useRouter();
  const [tasks, setTasks] = useState<RoadmapTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openWeek, setOpenWeek] = useState<string | null>(null);
  const [exportScope, setExportScope] = useState<"week" | "all">("all");

  const today = useMemo(() => klToday(), []);

  useEffect(() => {
    const userId = getUserId();
    if (!userId) {
      router.replace("/login");
      return;
    }
    fetch(`/api/tasks?userId=${encodeURIComponent(userId)}`)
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
        <div>
          <div className="flex rounded-xl border border-line bg-card p-1 text-sm" role="group" aria-label="Calendar export scope">
            {(["week", "all"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setExportScope(s)}
                aria-pressed={exportScope === s}
                className={`min-h-9 rounded-lg px-3 py-1.5 font-medium transition-colors duration-150 ${
                  exportScope === s
                    ? "bg-indigo-600 text-white dark:bg-indigo-500"
                    : "text-muted hover:text-ink"
                }`}
              >
                {s === "week" ? "This week" : "All 4 weeks"}
              </button>
            ))}
          </div>
          <button
            onClick={() => downloadIcs(tasks, exportScope)}
            disabled={tasks.filter((t) => t.status === "todo").length === 0}
            className="mt-2 inline-flex h-11 w-full items-center justify-center rounded-xl border border-line px-4 text-sm font-medium text-ink transition-colors duration-150 hover:border-indigo-300 hover:text-indigo-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 dark:hover:border-indigo-600 dark:hover:text-indigo-400"
          >
            Add to calendar
          </button>
          <p className="mt-1 text-xs text-muted">
            Imports into Google Calendar, Apple Calendar and Outlook.
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300">
          {error}
        </div>
      )}

      {tasks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-card px-4 py-12 text-center shadow-sm dark:shadow-none">
          <p className="text-sm text-muted">No plan yet.</p>
          <Link
            href="/timetable"
            className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            Build my plan
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {weeks.map((w) => {
            const isCurrent = w.weekStart === currentWeekStart;
            const isOpen = w.weekStart === effectiveOpenWeek;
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
                    ? "border-indigo-300 bg-card dark:border-indigo-700"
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
                          ? "rounded-full bg-indigo-100 px-2 py-0.5 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-300"
                          : "hidden"
                      }`}
                    >
                      This week
                    </span>
                    <span className="text-base font-semibold text-ink">
                      {formatWeek(w.weekStart)}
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
                      className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-sky-500 transition-all duration-200 dark:from-indigo-400 dark:to-sky-400"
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
                      return (
                        <div key={date}>
                          <h3 className="flex items-baseline gap-2 border-b border-line bg-background/50 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted sm:px-5">
                            {formatDate(date)}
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
                                        : "text-indigo-700 dark:text-indigo-400"
                                    }`}
                                  >
                                    {t.title}
                                  </a>
                                  {part && (
                                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-muted dark:bg-slate-700/60 dark:text-slate-300">
                                      {part}
                                    </span>
                                  )}
                                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium capitalize text-muted dark:bg-slate-700/60 dark:text-slate-300">
                                    {t.type}
                                  </span>
                                  <span className="text-xs text-muted">{t.effective_hours}h</span>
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
