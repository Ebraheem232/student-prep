"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { getUserId } from "@/lib/session";
import { groupByWeek, RoadmapTask } from "@/lib/roadmap";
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

function downloadIcs(tasks: RoadmapTask[]) {
  const todo = tasks.filter((t) => t.status === "todo");
  if (todo.length === 0) return;
  const ics = buildIcs(todo, new Date());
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

  const today = useMemo(() => klToday(), []);

  useEffect(() => {
    const userId = getUserId();
    if (!userId) {
      router.replace("/onboarding");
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
  // current week starts open; others collapse (toggle on click)
  const currentWeekStart = useMemo(() => {
    const [y, m, d] = today.split("-").map(Number);
    const ms = Date.UTC(y, m - 1, d);
    const dow = (new Date(ms).getUTCDay() + 6) % 7;
    return new Date(ms - dow * 86400000).toISOString().slice(0, 10);
  }, [today]);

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
          <button
            onClick={() => downloadIcs(tasks)}
            disabled={tasks.filter((t) => t.status === "todo").length === 0}
            className="min-h-11 rounded-xl border border-line px-4 py-2.5 text-sm font-semibold text-ink transition-colors duration-150 hover:border-indigo-300 hover:text-indigo-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 dark:hover:border-indigo-600 dark:hover:text-indigo-400"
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
                </div>
                {isOpen && (
                  <ul className="divide-y divide-line border-t border-line">
                    {w.tasks.map((t) => (
                      <li
                        key={t.id}
                        className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3 sm:px-5"
                      >
                        <span className="w-16 text-sm text-muted">
                          {formatDate(t.date)}
                        </span>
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
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
