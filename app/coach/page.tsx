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

function ScoreBadge({ score }: { score: number }) {
  const color =
    score >= 8
      ? "text-emerald-600 dark:text-emerald-400"
      : score >= 5
        ? "text-amber-600 dark:text-amber-400"
        : "text-rose-600 dark:text-rose-400";
  return (
    <div
      className={`flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-full border-4 ${color}`}
      role="img"
      aria-label={`Score ${score} out of 10`}
    >
      <span className="text-xl font-bold leading-none">{score}</span>
      <span className="text-[10px] font-medium">/10</span>
    </div>
  );
}

export default function Coach() {
  const router = useRouter();
  const [scenarioId, setScenarioId] = useState<string>(SCENARIOS[0].id);
  const [replies, setReplies] = useState<Record<string, string>>({});
  const reply = replies[scenarioId] ?? "";
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<Attempt[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rateLimited, setRateLimited] = useState(false);
  const [copied, setCopied] = useState(false);

  const scenario = SCENARIOS.find((s) => s.id === scenarioId)!;
  const tooShort = reply.trim().length < 20;
  const tooLong = reply.length > 1500;

  useEffect(() => {
    const userId = getUserId();
    if (!userId) {
      router.replace("/login");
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
      router.replace("/login");
      return;
    }
    setError(null);
    setRateLimited(false);
    setResult(null);
    setCopied(false);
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

  async function copyRewrite() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.rewrite);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard unavailable
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          AI Soft-Skill Coach
        </h1>
        <p className="mt-1 text-sm text-muted">
          Pick a scenario, write your reply, get an honest score and a
          professional rewrite.
        </p>
      </div>

      {/* scenario picker */}
      <section>
        <h2 className="mb-3 text-base font-semibold text-ink">1 · Choose a scenario</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {SCENARIOS.map((s) => (
            <button
              key={s.id}
              onClick={() => {
                setScenarioId(s.id);
                setResult(null);
              }}
              aria-pressed={scenarioId === s.id}
              className={`rounded-2xl border p-4 text-left transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                scenarioId === s.id
                  ? "border-indigo-500 bg-indigo-50 dark:border-indigo-400 dark:bg-indigo-500/10"
                  : "border-line bg-card hover:border-indigo-300 dark:hover:border-indigo-600"
              }`}
            >
              <span className="text-sm font-semibold text-ink">{s.title}</span>
              <p className="mt-1 line-clamp-2 text-xs text-muted">{s.situation}</p>
            </button>
          ))}
        </div>
      </section>

      {/* reply box */}
      <section>
        <h2 className="mb-3 text-base font-semibold text-ink">2 · Write your reply</h2>
        <div className="rounded-2xl border border-line bg-card p-4 shadow-sm dark:shadow-none sm:p-5">
          {/* manager message bubble */}
          <div className="flex gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-sm font-bold text-slate-600 dark:bg-slate-700 dark:text-slate-300" aria-hidden="true">
              M
            </div>
            <div className="rounded-2xl rounded-tl-sm bg-slate-100 px-4 py-3 text-sm text-ink dark:bg-slate-700/60">
              <p className="font-semibold">{scenario.title}</p>
              <p className="mt-1 text-muted">{scenario.situation}</p>
            </div>
          </div>

          <div className="mt-4 flex items-baseline justify-between">
            <label htmlFor="reply" className="text-sm font-medium text-ink">
              Your reply
            </label>
            <span
              className={`text-xs ${
                tooLong
                  ? "font-semibold text-rose-600 dark:text-rose-400"
                  : "text-muted"
              }`}
            >
              {reply.length}/1500
            </span>
          </div>
          <textarea
            id="reply"
            value={reply}
            onChange={(e) => setReplies((r) => ({ ...r, [scenarioId]: e.target.value }))}
            rows={7}
            maxLength={1600}
            placeholder="Type your reply here…"
            className="mt-2 w-full rounded-xl border border-line bg-background px-3.5 py-2.5 text-base text-ink placeholder:text-muted/60 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              onClick={submit}
              disabled={loading || tooShort || tooLong}
              className="inline-flex h-11 items-center rounded-xl bg-indigo-600 px-6 text-sm font-medium text-white transition-colors duration-150 hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              {loading ? "Getting feedback…" : "Get feedback"}
            </button>
            {tooShort && reply.length > 0 && (
              <span className="text-xs text-muted">Write at least 20 characters.</span>
            )}
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className={`rounded-xl border px-4 py-3 text-sm ${
            rateLimited
              ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200"
              : "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300"
          }`}
        >
          {error}
        </div>
      )}

      {/* result */}
      {result && (
        <section className="rounded-2xl border border-line bg-card p-4 shadow-sm dark:shadow-none sm:p-6">
          <div className="flex items-center gap-4">
            <ScoreBadge score={result.score} />
            <div>
              <h2 className="text-base font-semibold text-ink">{result.scenario_title}</h2>
              <p className="text-sm text-muted">Feedback</p>
            </div>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-ink">{result.feedback}</p>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-line p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                Your reply
              </h3>
              <p className="mt-2 whitespace-pre-wrap text-sm text-muted">{reply}</p>
            </div>
            <div className="relative rounded-xl border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-800 dark:bg-indigo-500/10">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                  Professional rewrite
                </h3>
                <button
                  onClick={copyRewrite}
                  aria-label="Copy rewrite to clipboard"
                  className="rounded-lg border border-indigo-200 px-2.5 py-1.5 text-xs font-medium text-indigo-700 transition-colors duration-150 hover:bg-indigo-100 dark:border-indigo-700 dark:text-indigo-300 dark:hover:bg-indigo-500/20"
                >
                  {copied ? "Copied ✓" : "Copy"}
                </button>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm text-ink">{result.rewrite}</p>
            </div>
          </div>
        </section>
      )}

      {/* history */}
      {history.length > 0 && (
        <section className="rounded-2xl border border-line bg-card shadow-sm dark:shadow-none">
          <h2 className="border-b border-line px-4 py-3 text-base font-semibold text-ink">
            Recent attempts
          </h2>
          <ul className="divide-y divide-line">
            {history.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-4 py-3">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    a.score >= 8
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300"
                      : a.score >= 5
                        ? "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300"
                        : "bg-rose-100 text-rose-700 dark:bg-rose-900 dark:text-rose-300"
                  }`}
                  aria-label={`Score ${a.score} out of 10`}
                >
                  {a.score}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{a.scenario}</p>
                  <p className="truncate text-xs text-muted">{a.feedback}</p>
                </div>
                <span className="shrink-0 text-xs text-muted">{formatDate(a.created_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
