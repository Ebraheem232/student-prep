"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getUserId } from "@/lib/session";

const SCENARIOS = [
  {
    id: "late-deliverable",
    title: "Late deliverable email",
    situation:
      "You promised your internship manager a report by Friday. It's Thursday evening and you realise you'll miss the deadline by two days. Write the message you'd send them now.",
  },
  {
    id: "decline-extra-work",
    title: "Politely declining extra work",
    situation:
      "A teammate asks you to take on another task this week, but you're already at capacity with your own deadlines. Write your reply declining the request while keeping the relationship positive.",
  },
  {
    id: "ask-for-feedback",
    title: "Asking for feedback",
    situation:
      "You just finished your first two weeks at a part-time job. Write a short message to your supervisor asking for feedback on your performance so far.",
  },
  {
    id: "teammate-disagreement",
    title: "Disagreement with a teammate",
    situation:
      "Your project teammate wants to build the feature one way; you believe another approach is better and have reasons. Write the message you'd send to work through the disagreement.",
  },
  {
    id: "tell-me-about-yourself",
    title: "Tell me about yourself",
    situation:
      "An interviewer opens with: 'Tell me about yourself.' You're a second-year student with one internship and some coursework projects. Write your answer (60-120 words).",
  },
];

interface Result {
  score: number;
  feedback: string;
  rewrite: string;
  scenario_title: string;
}

interface Attempt {
  id: string;
  scenario: string;
  score: number;
  feedback: string;
  rewrite: string;
  created_at: string;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("en-MY", {
    timeZone: "Asia/Kuala_Lumpur",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function Coach() {
  const router = useRouter();
  const [scenarioId, setScenarioId] = useState<string>(SCENARIOS[0].id);
  const [reply, setReply] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<Attempt[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rateLimited, setRateLimited] = useState(false);

  const scenario = SCENARIOS.find((s) => s.id === scenarioId)!;
  const tooShort = reply.trim().length < 20;
  const tooLong = reply.length > 1500;

  useEffect(() => {
    const userId = getUserId();
    if (!userId) {
      router.replace("/onboarding");
      return;
    }
    fetch(`/api/coach/history?userId=${encodeURIComponent(userId)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setHistory(data.attempts ?? []);
      })
      .catch(() => {
        // history is non-critical; leave empty
      });
  }, [router]);

  async function submit() {
    const userId = getUserId();
    if (!userId) {
      router.replace("/onboarding");
      return;
    }
    setError(null);
    setRateLimited(false);
    setResult(null);
    setLoading(true);
    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, scenarioId, reply }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429) setRateLimited(true);
        setError(data.error ?? `Request failed (${res.status})`);
        return;
      }
      setResult(data);
      // refresh history
      const h = await fetch(
        `/api/coach/history?userId=${encodeURIComponent(userId)}`,
      ).then((r) => r.json());
      if (h.attempts) setHistory(h.attempts);
    } catch {
      setError("Network error — is the server running?");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
          AI Soft-Skill Coach
        </h1>
        <p className="mt-1 text-slate-700 dark:text-slate-300">
          Pick a workplace scenario, write your reply, and get an honest score
          with a professional rewrite.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h2 className="font-semibold text-slate-900 dark:text-slate-50">
          1. Choose a scenario
        </h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {SCENARIOS.map((s) => (
            <button
              key={s.id}
              onClick={() => {
                setScenarioId(s.id);
                setResult(null);
              }}
              className={`rounded-lg border px-4 py-3 text-left text-sm font-medium transition ${
                scenarioId === s.id
                  ? "border-indigo-600 bg-indigo-50 text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950 dark:text-indigo-200"
                  : "border-slate-200 text-slate-700 hover:border-slate-300 dark:border-slate-600 dark:text-slate-300 dark:hover:border-slate-500"
              }`}
            >
              {s.title}
            </button>
          ))}
        </div>
        <p className="mt-4 rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-700 dark:bg-slate-700 dark:text-slate-200">
          {scenario.situation}
        </p>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold text-slate-900 dark:text-slate-50">
            2. Write your reply
          </h2>
          <span
            className={`text-sm ${
              tooLong
                ? "font-semibold text-red-600 dark:text-red-400"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            {reply.length}/1500
          </span>
        </div>
        <textarea
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          rows={8}
          maxLength={1600}
          placeholder="Type your reply here…"
          className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
        />
        <button
          onClick={submit}
          disabled={loading || tooShort || tooLong}
          className="mt-4 w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {loading ? "Getting feedback…" : "Get feedback"}
        </button>
        {tooShort && reply.length > 0 && (
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Write at least 20 characters.
          </p>
        )}
      </section>

      {error && (
        <div
          role="alert"
          className={`rounded-lg border px-3 py-2 text-sm ${
            rateLimited
              ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200"
              : "border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300"
          }`}
        >
          {error}
        </div>
      )}

      {result && (
        <section className="space-y-4 rounded-xl border border-indigo-200 bg-white p-5 shadow-sm dark:border-indigo-800 dark:bg-slate-800">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-900 dark:text-slate-50">
              {result.scenario_title}
            </h2>
            <div
              className={`rounded-full px-4 py-1.5 text-lg font-bold ${
                result.score >= 7
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200"
                  : result.score >= 4
                    ? "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200"
                    : "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200"
              }`}
            >
              {result.score}/10
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Feedback
            </h3>
            <p className="mt-1 text-slate-700 dark:text-slate-300">{result.feedback}</p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-600">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Your reply
              </h3>
              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
                {reply}
              </p>
            </div>
            <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-800 dark:bg-indigo-950">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                Professional rewrite
              </h3>
              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-200">
                {result.rewrite}
              </p>
            </div>
          </div>
        </section>
      )}

      {history.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <h2 className="border-b border-slate-100 px-4 py-3 font-semibold text-slate-900 dark:border-slate-700 dark:text-slate-50">
            Your last attempts
          </h2>
          <ul className="divide-y divide-slate-100 dark:divide-slate-700">
            {history.map((a) => (
              <li key={a.id} className="px-4 py-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {a.scenario}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${
                      a.score >= 7
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200"
                        : a.score >= 4
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200"
                          : "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200"
                    }`}
                  >
                    {a.score}/10
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-400">
                  {a.feedback}
                </p>
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  {formatDate(a.created_at)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
