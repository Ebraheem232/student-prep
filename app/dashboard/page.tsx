"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { getUserName } from "@/lib/session";
import { buildIcs } from "@/lib/ics";
import CalendarButton from "@/components/CalendarButton";
import PageShell from "@/components/PageShell";
import { useSession } from "@/components/SessionContext";
import { useCached, invalidateCache } from "@/lib/useCached";
import { formatDay } from "@/lib/dateFormat";
import { formatDuration } from "@/lib/duration";
import { computePartLabels } from "@/lib/partLabels";
import { isHoliday } from "@/lib/holidays";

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

interface ProfileLite {
  state?: string;
  weekly_hours?: number;
}

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export default function Dashboard() {
  // one shared /api/me (context) + cached GETs, all fetched in parallel
  const { user } = useSession();
  const { data: tasksData, loading } = useCached<{ tasks: Task[]; plan_note: string | null }>(
    "tasks",
    "/api/tasks",
  );
  const profileUrl = user?.userId ? `/api/users/${encodeURIComponent(user.userId)}` : "";
  const { data: profile } = useCached<ProfileLite>("profile", profileUrl);
  const { data: progressData } = useCached<Progress>("progress", "/api/progress");

  const [tasksLocalOverride, setTasksLocalOverride] = useState<Task[] | null>(null);
  const tasks = tasksLocalOverride ?? tasksData?.tasks ?? [];
  const spreadNote = tasksData?.plan_note ?? null;
  const progress = progressData ?? null;
  const userState = typeof profile?.state === "string" ? profile.state : "";

  const [today, setToday] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"regen" | "resched" | "email" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [emailNotice, setEmailNotice] = useState<string | null>(null);
  const [completedOpen, setCompletedOpen] = useState(false);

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
    setToday(klToday);
  }, [klToday]);

  // fresh server data replaces any optimistic override
  useEffect(() => {
    setTasksLocalOverride(null);
  }, [tasksData]);

  async function toggleDone(task: Task) {
    const nextStatus = task.status === "done" ? "todo" : "done";
    const snapshot = tasksData;

    // optimistic update + cache write-through
    setTasksLocalOverride(
      (snapshot?.tasks ?? []).map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)),
    );
    setError(null);

    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `Update failed (${res.status})`);
      }
      invalidateCache("tasks");
      invalidateCache("progress");
    } catch (e) {
      // roll back
      setTasksLocalOverride(snapshot?.tasks ?? null);
      setError(e instanceof Error ? e.message : "Could not update task.");
    }
  }

  async function regenerate() {
    setBusy("regen");
    setNotice(null);
    setError(null);
    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Failed (${res.status})`);
      invalidateCache("tasks");
      invalidateCache("progress");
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
    setBusy("resched");
    setNotice(null);
    setError(null);
    try {
      const res = await fetch("/api/tasks/reschedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Failed (${res.status})`);
      invalidateCache("tasks");
      const unmovedNote =
        data.unmoved > 0
          ? ` ${data.unmoved} task${data.unmoved === 1 ? "" : "s"} couldn't be moved — no free slot in the next 4 weeks.`
          : "";
      setNotice(
        data.moved > 0
          ? `Moved ${data.moved} task${data.moved === 1 ? "" : "s"}.${unmovedNote}`
          : data.unmoved > 0
            ? `Nothing could be moved — ${data.unmoved} task${data.unmoved === 1 ? "" : "s"} don't fit in your free gaps.`
            : "Nothing to reschedule — you're up to date.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reschedule.");
    } finally {
      setBusy(null);
    }
  }

  async function emailPlan() {
    setBusy("email");
    setEmailNotice(null);
    setError(null);
    try {
      const res = await fetch("/api/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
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
    // skeleton only on a true first visit; return visits render cached data
    return (
      <PageShell title="Your plan" subtitle="All times are Malaysia time (Asia/Kuala_Lumpur).">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            <div className="h-8 w-40 animate-pulse rounded-lg bg-line" />
            {[0, 1].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-2xl border border-line bg-card" />
            ))}
          </div>
          <div className="space-y-4">
            <div className="h-24 animate-pulse rounded-2xl border border-line bg-card" />
            {[0, 1].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-2xl border border-line bg-card" />
            ))}
          </div>
        </div>
      </PageShell>
    );
  }

  const doneHours = tasks.filter((t) => t.status === "done").reduce((s, t) => s + t.effective_hours, 0);
  const totalHours = tasks.reduce((s, t) => s + t.effective_hours, 0);
  const pct = totalHours > 0 ? Math.round((doneHours / totalHours) * 100) : 0;

  const todayTasks = today ? tasks.filter((t) => t.date === today) : [];
  const todayTodo = todayTasks.filter((t) => t.status !== "done");
  const todayDone = todayTasks.filter((t) => t.status === "done");
  // "now" in Malaysia time as HH:MM (client-side)
  const nowHHMM = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kuala_Lumpur",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
  // first undone session today that hasn't ended yet -> "Up next" badge
  const upNextId = todayTodo.find((t) => t.end > nowHHMM)?.id ?? null;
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
    user?.name?.split(" ")[0] ??
    (typeof window !== "undefined" ? getUserName() ?? "there" : "there");

  function greeting(): string {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 18) return "Good afternoon";
    return "Good evening";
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
    <PageShell
      title={`${greeting()}, ${firstName}`}
      subtitle="All times are Malaysia time (Asia/Kuala_Lumpur)."
      actions={
        <>
          {/* ONE action row: primary regenerate, then secondary actions */}
          <button
            onClick={regenerate}
            disabled={busy !== null}
            title="Rebuild your 4-week plan from your current timetable and settings"
            className="inline-flex h-10 items-center rounded-xl bg-accent-strong px-4 text-sm font-semibold text-white transition-colors duration-150 hover:bg-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:cursor-not-allowed disabled:opacity-60 dark:bg-accent-strong dark:hover:bg-accent-strong"
          >
            {busy === "regen" ? "Regenerating…" : "Regenerate plan"}
          </button>
          <button
            onClick={emailPlan}
            disabled={busy !== null}
            title="Send this plan to your email"
            className="inline-flex h-10 items-center rounded-xl border border-line px-4 text-sm font-medium text-ink transition-colors duration-150 hover:border-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:cursor-not-allowed disabled:opacity-60 dark:hover:border-accent-strong dark:hover:text-accent"
          >
            {busy === "email" ? "Sending…" : "Email my plan"}
          </button>
          <CalendarButton
            disabled={tasks.filter((t) => t.status === "todo").length === 0}
            onDownload={downloadIcs}
          />
        </>
      }
    >
      {error && (
        <div role="alert" className="mb-6 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-6 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
          {notice}
        </div>
      )}
      {emailNotice && (
        <div className="mb-6 rounded-xl border border-sky-300 bg-sky-50 px-4 py-3 text-sm text-sky-800 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-300">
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
            className="mt-4 inline-flex h-11 items-center rounded-xl bg-accent-strong px-5 text-sm font-medium text-white transition-colors duration-150 hover:bg-accent-strong dark:bg-accent-strong dark:hover:bg-accent-strong"
          >
            Build my plan
          </Link>
        </div>
      ) : (
        <div className="lg:grid lg:grid-cols-2 lg:items-stretch lg:gap-6">
          {/* left column: Today (kept at least as tall via items-stretch) */}
          <div className="space-y-6">
          <section>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <h2 className="text-base font-semibold text-ink">
                Today{today ? ` · ${formatDay(today)}` : ""}
              </h2>
              <button
                onClick={rescheduleMissed}
                disabled={busy !== null}
                title="Move unfinished past sessions into your next free slots"
                className="inline-flex h-9 items-center rounded-xl border border-line px-3 text-xs font-medium text-muted transition-colors duration-150 hover:border-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:cursor-not-allowed disabled:opacity-60 dark:hover:border-accent-strong dark:hover:text-accent"
              >
                {busy === "resched" ? "Rescheduling…" : "Reschedule missed"}
              </button>
            </div>
            {spreadNote && (
              <p className="mb-4 text-xs text-muted">{spreadNote}</p>
            )}
            {todayTasks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line bg-card p-5 text-center text-sm text-muted">
                <p>Nothing scheduled today. Enjoy the break.</p>
                <Link
                  href="/roadmap"
                  className="mt-3 inline-flex h-11 items-center rounded-xl border border-line px-4 text-sm font-medium text-ink transition-colors duration-150 hover:border-accent hover:text-accent-strong dark:hover:border-accent-strong dark:hover:text-accent"
                >
                  See the roadmap
                </Link>
              </div>
            ) : (
              <>
                {todayTodo.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-emerald-300 bg-emerald-50 p-5 text-center text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    All done for today — great work.
                  </div>
                ) : (
                  <ol className="space-y-4">
                    {todayTodo.map((t) => (
                      <li key={t.id}>
                        <div className="rounded-2xl border border-line bg-card p-4 shadow-sm transition-colors duration-150 dark:shadow-none sm:p-5">
                          {/* line 1: title + mark done */}
                          <div className="flex items-start justify-between gap-2">
                            <a
                              href={t.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-w-0 items-center gap-1.5 text-sm font-medium text-ink underline decoration-transparent transition-colors duration-150 hover:decoration-current"
                            >
                              {t.title}
                              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            </a>
                            <button
                              onClick={() => toggleDone(t)}
                              disabled={t.status !== "done" && t.start > nowHHMM}
                              title={
                                t.status !== "done" && t.start > nowHHMM
                                  ? `Available from ${t.start}`
                                  : undefined
                              }
                              className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 ${
                                t.status === "done"
                                  ? "border border-emerald-400 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:border-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300 dark:hover:bg-emerald-500/30"
                                  : "border border-line text-ink hover:border-accent hover:text-accent-strong dark:hover:border-accent dark:hover:text-accent"
                              }`}
                              aria-label={
                                t.status === "done"
                                  ? `Undo ${t.title}`
                                  : t.start > nowHHMM
                                    ? `${t.title} — available from ${t.start}`
                                    : `Mark ${t.title} done`
                              }
                            >
                              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                                <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                              {t.status === "done" ? "Done · Undo" : "Mark done"}
                            </button>
                          </div>
                          {/* line 2: one muted meta line + the only badge */}
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            {t.id === upNextId && (
                              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent-strong dark:bg-accent-strong/20 dark:text-accent">
                                Up next
                              </span>
                            )}
                            <p className="font-mono text-xs text-muted">
                              {t.start}–{t.end} · <span className="capitalize">{t.type}</span> · {formatDuration(t.effective_hours)}
                              {partLabels.partOf.get(t.id) ? ` · ${partLabels.partOf.get(t.id)}` : ""}
                            </p>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
                {todayDone.length > 0 && (
                  <div className="mt-4 rounded-2xl border border-line bg-card shadow-sm dark:shadow-none">
                    <button
                      onClick={() => setCompletedOpen((o) => !o)}
                      className="flex w-full items-center gap-2 px-4 py-3 text-left"
                      aria-expanded={completedOpen}
                      aria-controls="today-completed"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className={`h-4 w-4 shrink-0 text-muted transition-transform duration-150 ${completedOpen ? "rotate-90" : ""}`}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      <span className="text-sm font-medium text-ink">
                        Completed ({todayDone.length})
                      </span>
                      <span className="ml-auto text-xs text-muted">
                        {completedOpen ? "Hide" : "Show"}
                      </span>
                    </button>
                    {completedOpen && (
                      <ol id="today-completed" className="space-y-2 border-t border-line px-4 pb-4 pt-3">
                        {todayDone.map((t) => (
                          <li key={t.id} className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                            <span className="shrink-0 font-mono text-xs text-muted">{t.start}–{t.end}</span>
                            <a
                              href={t.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-w-0 flex-1 truncate text-sm text-muted line-through underline decoration-transparent transition-colors duration-150 hover:decoration-current"
                            >
                              {t.title}
                            </a>
                            <button
                              onClick={() => toggleDone(t)}
                              className="shrink-0 rounded-lg p-1.5 text-muted transition-colors duration-150 hover:text-accent-strong dark:hover:text-accent"
                              aria-label={`Undo ${t.title}`}
                            >
                              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                <path d="M3 12a9 9 0 1015.5-6.2M3 4v5h5" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                              Undo
                            </button>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
          </div>

          {/* right column: readiness bar, upcoming, soft skills */}
          <div className="mt-6 space-y-6 lg:mt-0">
          <section className="rounded-2xl border border-line bg-card p-4 shadow-sm dark:shadow-none sm:p-5">
            <div className="flex items-baseline justify-between">
              <h2 className="text-base font-semibold text-ink">Career readiness</h2>
              <span className="text-sm font-semibold text-accent-strong dark:text-accent">{pct}% ready</span>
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
                className="h-full rounded-full bg-accent-strong transition-all duration-200 dark:bg-accent"
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="mt-2.5 text-sm text-muted">
              {doneHours.toFixed(1)} of {totalHours.toFixed(1)} hours done across your 4-week plan.
            </p>
          </section>

          {/* 4. upcoming */}
          <section>
            <h2 className="mb-4 text-base font-semibold text-ink">Upcoming</h2>
            {upcoming.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line bg-card p-5 text-center text-sm text-muted">
                Nothing scheduled in the next 7 days.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1">
                {upcomingByDay.map(({ date, items }) => {
                  const holiday = isHoliday(date, userState);
                  return (
                  <div key={date} className="min-w-0 rounded-2xl border border-line bg-card p-4 shadow-sm dark:shadow-none">
                    <h3 className="flex items-baseline gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
                      {formatDay(date)}
                      {holiday && (
                        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-accent-strong dark:bg-accent-strong/20 dark:text-accent">
                          Public holiday
                        </span>
                      )}
                    </h3>
                    <ul className="mt-2 min-w-0 space-y-2 overflow-hidden">
                      {items.map((t) => (
                        <li key={t.id} className="flex min-w-0 items-baseline gap-x-3 overflow-hidden">
                          <span className="shrink-0 font-mono text-xs text-muted">{t.start}–{t.end}</span>
                          <a
                            href={t.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`min-w-0 flex-1 truncate text-sm underline decoration-transparent transition-colors duration-150 hover:decoration-current ${
                              t.status === "done"
                                ? "text-muted line-through"
                                : "text-accent-strong dark:text-accent"
                            }`}
                          >
                            {t.title}
                          </a>
                          <span className="shrink-0 text-xs text-muted">{formatDuration(t.effective_hours)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  );
                })}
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
                        ? "bg-accent-soft text-accent-strong dark:bg-accent-soft dark:text-accent"
                        : "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300"
                  }`}
                >
                  {progress.level}
                </span>
              </div>
              {progress.attempts === 0 ? (
                <>
                  <p className="mt-4 text-sm text-muted">
                    Try your first scenario — takes 3 minutes.
                  </p>
                  <Link
                    href="/coach"
                    className="mt-4 inline-flex h-11 items-center rounded-xl bg-accent-strong px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-accent-strong dark:bg-accent-strong"
                  >
                    Start my first scenario
                  </Link>
                </>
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
              {progress.attempts > 0 && (
                <Link
                  href="/coach"
                  className="mt-4 inline-flex h-11 items-center rounded-xl border border-accent px-4 text-sm font-medium text-accent-strong transition-colors duration-150 hover:bg-accent-soft dark:border-accent-strong dark:text-accent dark:hover:bg-accent-strong/10"
                >
                  Practise with the AI coach
                </Link>
              )}
            </section>
          )}
          </div>
        </div>
      )}
    </PageShell>
  );
}
