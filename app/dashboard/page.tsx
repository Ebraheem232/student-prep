"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getUserId } from "@/lib/session";

interface Task {
  id: string;
  date: string;
  start: string;
  end: string;
  effective_hours: number;
  status: string;
  title: string;
  url: string;
  type: string;
}

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const label = DAY_LABELS[dt.getUTCDay()];
  return `${label} ${d}/${m}`;
}

export default function Dashboard() {
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
      .catch(() => setError("Could not load your plan."))
      .finally(() => setLoading(false));
  }, [router]);

  if (loading) {
    return <p className="text-slate-700">Loading your plan…</p>;
  }

  const byDate = new Map<string, Task[]>();
  for (const t of tasks) {
    const list = byDate.get(t.date) ?? [];
    list.push(t);
    byDate.set(t.date, list);
  }
  const dates = Array.from(byDate.keys()).sort();

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Your study plan</h1>
      <p className="mt-1 text-slate-700">
        {tasks.length} task{tasks.length === 1 ? "" : "s"} over the next 4 weeks.
      </p>

      {error && (
        <div role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      {!error && tasks.length === 0 && (
        <div className="mt-4 rounded-lg border border-slate-200 bg-white px-3 py-6 text-center text-slate-700">
          No tasks yet. Mark your timetable busy slots and generate a plan.
        </div>
      )}

      <div className="mt-6 space-y-6">
        {dates.map((date) => (
          <section key={date} className="rounded-xl border border-slate-200 bg-white shadow-sm">
            <h2 className="border-b border-slate-100 px-4 py-3 font-semibold text-slate-900">
              {formatDate(date)}
            </h2>
            <ul className="divide-y divide-slate-100">
              {byDate.get(date)!.map((t) => (
                <li key={t.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3">
                  <span className="font-mono text-sm text-slate-700">
                    {t.start}–{t.end}
                  </span>
                  <a
                    href={t.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-indigo-700 underline hover:text-indigo-900"
                  >
                    {t.title}
                  </a>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{t.type}</span>
                  <span className="text-sm text-slate-700">{t.effective_hours}h</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
