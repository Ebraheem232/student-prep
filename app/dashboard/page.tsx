"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { getUserId } from "@/lib/session";

interface Task {
  id: string;
  date: string;
  start: string;
  end: string;
  effective_hours: number;
  status: "todo" | "done";
  title: string;
  url: string;
  type: string;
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
  const [emailNotice, setEmailNotice] = useState<string | null>(null);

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
      router.replace("/onboarding");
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
  const upcoming = tasks.filter((t) => t.date > upcomingStart && t.date <= upcomingEnd);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">Dashboard</h1>
          <p className="mt-1 text-slate-700 dark:text-slate-300">Dates and times are in Malaysia time (Asia/Kuala_Lumpur).</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={regenerate}
            disabled={busy !== null}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy === "regen" ? "Regenerating…" : "Regenerate plan"}
          </button>
          <button
            onClick={rescheduleMissed}
            disabled={busy !== null}
            className="rounded-lg border border-indigo-600 px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy === "resched" ? "Rescheduling…" : "Reschedule missed tasks"}
          </button>
          <button
            onClick={emailPlan}
            disabled={busy !== null}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {busy === "email" ? "Sending…" : "Email my action plan"}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300 dark:border-red-800">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
          {notice}
        </div>
      )}
      {emailNotice && (
        <div className="rounded-lg border border-sky-300 bg-sky-50 px-3 py-2 text-sm text-sky-800 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-300">
          {emailNotice}
        </div>
      )}

      {tasks.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <p className="text-slate-700 dark:text-slate-300">No plan yet.</p>
          <Link href="/timetable" className="mt-2 inline-block font-semibold text-indigo-700 underline dark:text-indigo-400">
            Mark your timetable and generate a plan →
          </Link>
        </div>
      ) : (
        <>
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
            <h2 className="font-semibold text-slate-900 dark:text-slate-50">Career-readiness progress</h2>
            <div
              className="mt-3 h-4 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-sky-500 transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
              {pct}% — {doneHours.toFixed(1)}h done of {totalHours.toFixed(1)}h effective study
              time in your 4-week plan.
            </p>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
            <h2 className="border-b border-slate-100 px-4 py-3 font-semibold text-slate-900 dark:border-slate-700 dark:text-slate-50">
              Today{today ? ` — ${formatDate(today)}` : ""}
            </h2>
            {todayTasks.length === 0 ? (
              <p className="px-4 py-6 text-center text-slate-700 dark:text-slate-300">
                No tasks today. Enjoy the break, or reschedule missed tasks.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                {todayTasks.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                    <span className="font-mono text-sm text-slate-700 dark:text-slate-300">{t.start}–{t.end}</span>
                    <a
                      href={t.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`font-medium underline ${t.status === "done" ? "text-slate-400 line-through dark:text-slate-500" : "text-indigo-700 hover:text-indigo-900 dark:hover:text-indigo-300"}`}
                    >
                      {t.title}
                    </a>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-700 dark:text-slate-200">{t.type}</span>
                    <span className="text-sm text-slate-700 dark:text-slate-300">{t.effective_hours}h</span>
                    <button
                      onClick={() => toggleDone(t)}
                      className={`ml-auto rounded-lg px-3 py-1.5 text-sm font-semibold ${
                        t.status === "done"
                          ? "border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
                          : "bg-emerald-600 text-white hover:bg-emerald-700"
                      }`}
                    >
                      {t.status === "done" ? "Undo" : "Mark done"}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
            <h2 className="border-b border-slate-100 px-4 py-3 font-semibold text-slate-900 dark:border-slate-700 dark:text-slate-50">
              Upcoming 7 days
            </h2>
            {upcoming.length === 0 ? (
              <p className="px-4 py-6 text-center text-slate-700 dark:text-slate-300">Nothing scheduled in the next 7 days.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                {upcoming.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3">
                    <span className="w-16 text-sm text-slate-700 dark:text-slate-300">{formatDate(t.date)}</span>
                    <span className="font-mono text-sm text-slate-700 dark:text-slate-300">{t.start}–{t.end}</span>
                    <a
                      href={t.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`font-medium underline ${t.status === "done" ? "text-slate-400 line-through dark:text-slate-500" : "text-indigo-700 hover:text-indigo-900 dark:hover:text-indigo-300"}`}
                    >
                      {t.title}
                    </a>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-700 dark:text-slate-200">{t.type}</span>
                    <span className="text-sm text-slate-700 dark:text-slate-300">{t.effective_hours}h</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
