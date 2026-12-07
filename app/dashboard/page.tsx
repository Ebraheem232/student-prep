"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { clearSession, getUserId, getUserName } from "@/lib/session";
import { buildIcs } from "@/lib/ics";
import { computePartLabels } from "@/lib/partLabels";

interface Task {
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
}

interface Progress {
  done_hours: number;
  attempts: number;
  average: number | null;
  last_scores: number[];
  level: "beginner" | "intermediate" | "advanced";
  next_level_hint: string | null;
}

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `${DAY_LABELS[dt.getUTCDay()]} ${d}/${m}`;
}

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export default function Dashboard() {
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [today, setToday] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"regen" | "resched" | "email" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [spreadNote, setSpreadNote] = useState<string | null>(null);
  const [emailNotice, setEmailNotice] = useState<string | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [calMenuOpen, setCalMenuOpen] = useState(false);

  const partLabels = useMemo(
    () =>
      computePartLabels(
        tasks.map((t) => ({ id: t.id, resourceId: t.resourceId, date: t.date, start: t.start })),
      ),
    [tasks],
  );

  // "today" in Asia/Kuala_Lumpur, computed on the client via Intl
  const klToday = useMemo(() => {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kuala_Lumpur",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  }, []);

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
        setTasks(data.tasks ?? []);
      })
      .catch(() => setError("Could not load your plan. Check your connection and retry."))
      .finally(() => {
        setLoading(false);
        setToday(klToday);
      });
    fetch(`/api/progress?userId=${encodeURIComponent(userId)}`)
      .then(async (res) => {
        const data = await res.json();
        if (res.ok) setProgress(data);
      })
      .catch(() => {
        // progress card is non-critical; leave empty
      });
  }, [router, klToday]);

  async function toggleDone(task: Task) {
    const userId = getUserId();
    if (!userId) return;
    const nextStatus = task.status === "done" ? "todo" : "done";

    // optimistic update
    setTasks((ts) =>
      ts.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)),
    );
    setError(null);

    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, status: nextStatus }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `Update failed (${res.status})`);
      }
    } catch (e) {
      // roll back
      setTasks((ts) =>
        ts.map((t) => (t.id === task.id ? { ...t, status: task.status } : t)),
      );
      setError(e instanceof Error ? e.message : "Could not update task.");
    }
  }

  async function regenerate() {
    const userId = getUserId();
    if (!userId) return;
    setBusy("regen");
    setNotice(null);
    setError(null);
    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Failed (${res.status})`);
      setTasks(data.tasks ?? []);
      setSpreadNote(typeof data.spread_note === "string" ? data.spread_note : null);
      setNotice(
        data.tasks?.length
          ? `Plan regenerated — ${data.tasks.length} tasks.`
          : data.message ?? "Plan regenerated.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not regenerate plan.");
    } finally {
      setBusy(null);
    }
  }

  async function rescheduleMissed() {
    const userId = getUserId();
    if (!userId) return;
    setBusy("resched");
    setNotice(null);
    setError(null);
    try {
      const res = await fetch("/api/tasks/reschedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Failed (${res.status})`);
      setNotice(
        data.moved > 0
          ? `Moved ${data.moved} missed task${data.moved === 1 ? "" : "s"} into your next free gaps.`
          : "Nothing to reschedule — you're up to date.",
      );
      // reload tasks to show the moved placements
      const t2 = await fetch(`/api/tasks?userId=${encodeURIComponent(userId!)}`).then((r) => r.json());
      if (t2.tasks) setTasks(t2.tasks);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reschedule.");
    } finally {
      setBusy(null);
    }
  }

  async function emailPlan() {
    const userId = getUserId();
    if (!userId) return;
    setBusy("email");
    setEmailNotice(null);
    setError(null);
    try {
      const res = await fetch("/api/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Failed (${res.status})`);
      setEmailNotice(`Sent to ${data.to} — check spam too.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send email.");
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return <p className="text-slate-700 dark:text-slate-300">Loading your plan…</p>;
  }

  const doneHours = tasks.filter((t) => t.status === "done").reduce((s, t) => s + t.effective_hours, 0);
  const totalHours = tasks.reduce((s, t) => s + t.effective_hours, 0);
  const pct = totalHours > 0 ? Math.round((doneHours / totalHours) * 100) : 0;

  const todayTasks = today ? tasks.filter((t) => t.date === today) : [];
  const upcomingStart = today ? addDays(today, 1) : "";
  const upcomingEnd = today ? addDays(today, 7) : "";
  const upcoming = tasks.filter((t) => t.date >= upcomingStart && t.date <= upcomingEnd);

  const upcomingByDay = (() => {
    const byDay = new Map<string, Task[]>();
    for (const t of upcoming) {
      const list = byDay.get(t.date) ?? [];
      list.push(t);
      byDay.set(t.date, list);
    }
    return Array.from(byDay.entries()).map(([date, items]) => ({ date, items }));
  })();

  const firstName =
    typeof window !== "undefined"
      ? getUserName() ?? "there"
      : "there";

  function greeting(): string {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 18) return "Good afternoon";
    return "Good evening";
  }

  /** Delete the account; the DB cascades dependent rows. */
  async function deleteAccount() {
    const userId = getUserId();
    if (!userId) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/users/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Could not delete the account.");
        setDeleting(false);
        return;
      }
      clearSession();
      router.push("/");
    } catch {
      setError("Network error — could not delete the account.");
      setDeleting(false);
    }
  }

  /** Download upcoming todo tasks as a .ics file (client-side only). */
  function downloadIcs(scope: "week" | "all") {
    let todo = tasks.filter((t) => t.status === "todo");
    if (scope === "week") {
      const [y, m, d] = (today ?? "").split("-").map(Number);
      const weekStart = (() => {
        if (!y) return "";
        const ms = Date.UTC(y, m - 1, d);
        const dow = (new Date(ms).getUTCDay() + 6) % 7;
        return new Date(ms - dow * 86400000).toISOString().slice(0, 10);
      })();
      const weekEnd = weekStart
        ? new Date(new Date(weekStart + "T00:00:00Z").getTime() + 7 * 86400000).toISOString().slice(0, 10)
        : "";
      todo = todo.filter((t) => t.date >= weekStart && t.date < weekEnd);
    }
    if (todo.length === 0) return;
    const ics = buildIcs(
      todo.map((t) => ({ ...t })),
      new Date(),
    );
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

  return (
    <div className="space-y-6">
      {/* 1. greeting + 6. compact toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{greeting()}, {firstName}</h1>
          <p className="mt-1 text-xs text-muted">All times are Malaysia time (Asia/Kuala_Lumpur).</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={regenerate}
            disabled={busy !== null}
            className="inline-flex h-11 items-center rounded-xl border border-line px-4 text-sm font-medium text-ink transition-colors duration-150 hover:border-indigo-300 hover:text-indigo-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 dark:hover:border-indigo-600 dark:hover:text-indigo-400"
          >
            {busy === "regen" ? "Regenerating…" : "Regenerate plan"}
          </button>
          <button
            onClick={emailPlan}
            disabled={busy !== null}
            className="inline-flex h-11 items-center rounded-xl border border-line px-4 text-sm font-medium text-ink transition-colors duration-150 hover:border-indigo-300 hover:text-indigo-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 dark:hover:border-indigo-600 dark:hover:text-indigo-400"
          >
            {busy === "email" ? "Sending…" : "Email my plan"}
          </button>
          {/* split-style calendar button: click = this week, chevron = menu */}
          <div className="relative flex">
            <button
              onClick={() => downloadIcs("week")}
              disabled={tasks.filter((t) => t.status === "todo").length === 0}
              className="inline-flex h-11 items-center rounded-l-xl border border-line px-4 text-sm font-medium text-ink transition-colors duration-150 hover:border-indigo-300 hover:text-indigo-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 dark:hover:border-indigo-600 dark:hover:text-indigo-400"
            >
              Add to calendar
            </button>
            <button
              onClick={() => setCalMenuOpen((v) => !v)}
              aria-expanded={calMenuOpen}
              aria-label="Calendar export options"
              disabled={tasks.filter((t) => t.status === "todo").length === 0}
              className="inline-flex h-11 w-9 items-center justify-center rounded-r-xl border border-l-0 border-line text-muted transition-colors duration-150 hover:text-indigo-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 dark:hover:text-indigo-400"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {calMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  aria-hidden="true"
                  onClick={() => setCalMenuOpen(false)}
                />
                <div
                  className="absolute right-0 top-12 z-20 w-56 rounded-xl border border-line bg-card p-1 shadow-lg"
                  role="menu"
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setCalMenuOpen(false);
                  }}
                >
                  <button
                    onClick={() => {
                      downloadIcs("week");
                      setCalMenuOpen(false);
                    }}
                    role="menuitem"
                    className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-ink hover:bg-background"
                  >
                    This week
                  </button>
                  <button
                    onClick={() => {
                      downloadIcs("all");
                      setCalMenuOpen(false);
                    }}
                    role="menuitem"
                    className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-ink hover:bg-background"
                  >
                    All 4 weeks
                  </button>
                  <p className="px-3 pb-2 pt-1 text-xs text-muted">
                    Imports into Google Calendar, Apple Calendar and Outlook.
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
          {notice}
        </div>
      )}
      {emailNotice && (
        <div className="rounded-xl border border-sky-300 bg-sky-50 px-4 py-3 text-sm text-sky-800 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-300">
          {emailNotice}
        </div>
      )}

      {tasks.length === 0 ? (
        <div className="rounded-2xl border border-line bg-card p-5 text-center shadow-sm dark:shadow-none">
          <svg viewBox="0 0 24 24" className="mx-auto h-10 w-10 text-muted/60" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <rect x="3" y="4" width="18" height="17" rx="2" />
            <path d="M8 2v4M16 2v4M3 9h18" strokeLinecap="round" />
          </svg>
          <p className="mt-4 text-sm text-muted">No plan yet — start by painting your timetable.</p>
          <Link
            href="/timetable"
            className="mt-4 inline-flex h-11 items-center rounded-xl bg-indigo-600 px-5 text-sm font-medium text-white transition-colors duration-150 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            Build my plan
          </Link>
        </div>
      ) : (
        <>
          {/* 3. Today FIRST among content */}
          <section>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-ink">
                Today{today ? ` · ${formatDate(today)}` : ""}
              </h2>
              <button
                onClick={rescheduleMissed}
                disabled={busy !== null}
                className="inline-flex h-11 items-center rounded-xl px-3 text-sm font-medium text-muted transition-colors duration-150 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 dark:hover:text-indigo-400"
              >
                {busy === "resched" ? "Rescheduling…" : "Reschedule missed tasks"}
              </button>
            </div>
            {todayTasks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line bg-card p-5 text-center text-sm text-muted">
                <p>Nothing scheduled today. Enjoy the break.</p>
                <Link
                  href="/roadmap"
                  className="mt-3 inline-flex h-11 items-center rounded-xl border border-line px-4 text-sm font-medium text-ink transition-colors duration-150 hover:border-indigo-300 hover:text-indigo-600 dark:hover:border-indigo-600 dark:hover:text-indigo-400"
                >
                  See the roadmap
                </Link>
              </div>
            ) : (
              <ol className="relative space-y-4 border-l-2 border-line pl-5">
                {todayTasks.map((t) => (
                  <li key={t.id} className="relative">
                    <span
                      className={`absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 ${
                        t.status === "done"
                          ? "border-emerald-500 bg-emerald-500"
                          : "border-line bg-card"
                      }`}
                      aria-hidden="true"
                    />
                    <div className="rounded-2xl border border-line bg-card p-4 shadow-sm transition-colors duration-150 dark:shadow-none">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm text-muted">{t.start}–{t.end}</span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium capitalize text-muted dark:bg-slate-700/60 dark:text-slate-300">
                          {t.type}
                        </span>
                        {partLabels.partOf.get(t.id) && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-muted dark:bg-slate-700/60 dark:text-slate-300">
                            {partLabels.partOf.get(t.id)}
                          </span>
                        )}
                        <span className="text-xs text-muted">{t.effective_hours}h</span>
                        <a
                          href={t.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${t.title} (opens in a new tab)`}
                          className="ml-auto rounded-lg p-1.5 text-muted transition-colors duration-150 hover:text-indigo-600 dark:hover:text-indigo-400"
                        >
                          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </a>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-3">
                        <a
                          href={t.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`text-sm font-medium underline decoration-transparent transition-colors duration-150 hover:decoration-current ${
                            t.status === "done"
                              ? "text-muted line-through"
                              : "text-indigo-700 hover:text-indigo-900 dark:text-indigo-400 dark:hover:text-indigo-300"
                          }`}
                        >
                          {t.title}
                        </a>
                        <button
                          onClick={() => toggleDone(t)}
                          className={`ml-auto inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-sm font-medium transition-colors duration-150 ${
                            t.status === "done"
                              ? "border border-line text-muted hover:border-emerald-400 hover:text-emerald-600 dark:hover:border-emerald-700 dark:hover:text-emerald-400"
                              : "bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400"
                          }`}
                          aria-label={t.status === "done" ? `Undo ${t.title}` : `Mark ${t.title} done`}
                        >
                          {t.status === "done" ? (
                            <>
                              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                <path d="M3 12a9 9 0 1018 0 9 9 0 00-18 0M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                              Undo
                            </>
                          ) : (
                            "Mark done"
                          )}
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {/* 2. readiness */}
          <section className="rounded-2xl border border-line bg-card p-5 shadow-sm dark:shadow-none">
            <div className="flex items-baseline justify-between">
              <h2 className="text-base font-semibold text-ink">Career readiness</h2>
              <span className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">{pct}% ready</span>
            </div>
            <div
              className="mt-3 h-3.5 w-full overflow-hidden rounded-full bg-line"
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Career readiness progress"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-sky-500 transition-all duration-200 dark:from-indigo-400 dark:to-sky-400"
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="mt-2.5 text-sm text-muted">
              {doneHours.toFixed(1)} of {totalHours.toFixed(1)} hours done across your 4-week plan.
            </p>
            {spreadNote && (
              <p className="mt-2 text-xs text-muted">{spreadNote}</p>
            )}
          </section>

          {/* 4. upcoming */}
          <section>
            <h2 className="mb-4 text-base font-semibold text-ink">Upcoming</h2>
            {upcoming.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line bg-card p-5 text-center text-sm text-muted">
                Nothing scheduled in the next 7 days.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {upcomingByDay.map(({ date, items }) => (
                  <div key={date} className="rounded-2xl border border-line bg-card p-4 shadow-sm dark:shadow-none">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                      {formatDate(date)}
                    </h3>
                    <ul className="mt-2 space-y-2">
                      {items.map((t) => (
                        <li key={t.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                          <span className="font-mono text-xs text-muted">{t.start}–{t.end}</span>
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
                          <span className="text-xs text-muted">{t.effective_hours}h</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 5. soft skills */}
          {progress && (
            <section className="rounded-2xl border border-line bg-card p-5 shadow-sm dark:shadow-none">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-ink">Soft skills</h2>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${
                    progress.level === "advanced"
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-300"
                      : progress.level === "intermediate"
                        ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-300"
                        : "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300"
                  }`}
                >
                  {progress.level}
                </span>
              </div>
              {progress.attempts === 0 ? (
                <p className="mt-4 text-sm text-muted">
                  Try the AI coach to get your first score.
                </p>
              ) : (
                <>
                  <p className="mt-2 text-sm text-ink">
                    Average {progress.average}/10 from {progress.attempts} attempt{progress.attempts === 1 ? "" : "s"}.
                  </p>
                  <div className="mt-3 flex items-end gap-1.5" aria-label="Last 5 coach scores">
                    {progress.last_scores.map((s, i) => (
                      <span
                        key={i}
                        className={`flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold ${
                          s >= 8
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-300"
                            : s >= 5
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-300"
                              : "bg-rose-100 text-rose-800 dark:bg-rose-900 dark:text-rose-300"
                        }`}
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </>
              )}
              {progress.next_level_hint && (
                <p className="mt-3 text-xs text-muted">{progress.next_level_hint}</p>
              )}
              <Link
                href="/coach"
                className="mt-4 inline-flex h-11 items-center rounded-xl border border-indigo-300 px-4 text-sm font-medium text-indigo-700 transition-colors duration-150 hover:bg-indigo-50 dark:border-indigo-600 dark:text-indigo-300 dark:hover:bg-indigo-500/10"
              >
                Practise with the AI coach
              </Link>
            </section>
          )}
        </>
      )}

      {/* 7. danger zone last */}
      <section className="rounded-2xl border border-line bg-card p-5 dark:shadow-none">
        <h2 className="text-base font-semibold text-ink">Danger zone</h2>
        <p className="mt-1 text-sm text-muted">
          Deleting your account removes your profile, timetable, plan and coach
          history permanently.
        </p>
        {confirmDelete ? (
          <div className="mt-4 space-y-3 rounded-xl border border-rose-300 bg-rose-50 p-4 dark:border-rose-800 dark:bg-rose-950">
            <p className="text-sm font-medium text-rose-700 dark:text-rose-300">
              Really delete your account and all data? This cannot be undone.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={deleteAccount}
                disabled={deleting}
                className="inline-flex h-11 items-center rounded-xl bg-rose-600 px-5 text-sm font-medium text-white transition-colors duration-150 hover:bg-rose-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deleting ? "Deleting…" : "Yes, delete everything"}
              </button>
              <button
                onClick={() => setConfirmDelete(false)}
                disabled={deleting}
                className="inline-flex h-11 items-center rounded-xl border border-line px-5 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink disabled:cursor-not-allowed disabled:opacity-60"
              >
                Keep my account
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setConfirmDelete(true)}
            className="mt-4 inline-flex h-11 items-center rounded-xl border border-rose-300 px-4 text-sm font-medium text-rose-600 transition-colors duration-150 hover:bg-rose-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950"
          >
            Delete my account and data
          </button>
        )}
      </section>
    </div>
  );
}
