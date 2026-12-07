"use client";

import { useEffect, useMemo, useState } from "react";
import PageShell from "@/components/PageShell";
import { useSession } from "@/components/SessionContext";
import { useCached, invalidateCache } from "@/lib/useCached";
import { Scenario, scenariosForRole, SCENARIOS } from "@/lib/scenarios";

const POOL_SIZE = 5;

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

interface AiScenario {
  title: string;
  situation: string;
  signature: string;
}

export default function Coach() {
  // shared session + cached profile/history (parallel, no duplicates)
  const { user } = useSession();
  const profileUrl = user?.userId ? `/api/users/${encodeURIComponent(user.userId)}` : "";
  const { data: profile } = useCached<{ target_role?: string }>("profile", profileUrl);
  const { data: historyData } = useCached<{ attempts: Attempt[] }>("coach-history", "/api/coach/history");
  const role = typeof profile?.target_role === "string" ? profile.target_role : "";
  const history = historyData?.attempts ?? [];

  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [scenarioId, setScenarioId] = useState<string>("");
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rateLimited, setRateLimited] = useState(false);
  const [copied, setCopied] = useState(false);
  // AI-generated scenario (client-held; scoring uses its signature)
  const [aiScenario, setAiScenario] = useState<AiScenario | null>(null);
  const [generating, setGenerating] = useState(false);

  // bank for the user's role (or the full bank when the role has no
  // scenarios / profile failed to load); re-shuffles via shuffleSeed
  const bank = useMemo<Scenario[]>(() => {
    const forRole = scenariosForRole(role);
    return forRole.length >= POOL_SIZE ? forRole : SCENARIOS;
  }, [role]);

  const pool = useMemo<Scenario[]>(() => {
    const shuffled = [...bank];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled.slice(0, POOL_SIZE);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bank, shuffleSeed]);

  // pick the first scenario once the bank is ready, and keep a valid
  // selection whenever the pool changes (the AI card keeps its selection)
  useEffect(() => {
    setScenarioId((cur) =>
      cur === AI_ID || (cur && pool.some((s) => s.id === cur)) ? cur : pool[0]?.id ?? "",
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool]);

  // selected scenario: bank card or the AI-generated one
  const AI_ID = "__ai__";
  const scenario: Scenario | null = aiScenario
    ? { id: AI_ID, title: aiScenario.title, situation: aiScenario.situation }
    : bank.find((s) => s.id === scenarioId) ?? null;
  const reply = replies[scenarioId] ?? "";
  const tooShort = reply.trim().length < 20;
  const tooLong = reply.length > 1500;

  async function generateScenario() {
    setError(null);
    setRateLimited(false);
    setGenerating(true);
    try {
      const res = await fetch("/api/coach/scenario", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429) setRateLimited(true);
        setError(data.error ?? `Request failed (${res.status})`);
        return;
      }
      setAiScenario({
        title: data.title,
        situation: data.situation,
        signature: data.signature,
      });
      setScenarioId(AI_ID);
      setResult(null);
    } catch {
      setError("Network error — could not generate a scenario.");
    } finally {
      setGenerating(false);
    }
  }

  async function submit() {
    setError(null);
    setRateLimited(false);
    setResult(null);
    setCopied(false);
    setLoading(true);
    try {
      const isAi = aiScenario !== null && scenarioId === AI_ID;
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isAi
            ? {
                title: aiScenario!.title,
                situation: aiScenario!.situation,
                signature: aiScenario!.signature,
                reply,
              }
            : { scenarioId, reply },
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429) setRateLimited(true);
        setError(data.error ?? `Request failed (${res.status})`);
        return;
      }
      setResult(data);
      // fresh history via the shared cache (also refreshes the dashboard)
      invalidateCache("coach-history");
      invalidateCache("progress");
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
    <PageShell
      title="AI Soft-Skill Coach"
      subtitle="Pick a scenario, write your reply, get an honest score and a professional rewrite."
    >
      {/* scenario picker: buttons in the section heading row, even grid */}
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-ink">
            1 · Choose a scenario{role ? ` · ${role}` : ""}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                setShuffleSeed((n) => n + 1);
                setResult(null);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-medium text-muted transition-colors duration-150 hover:border-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong dark:hover:border-accent-strong dark:hover:text-accent"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M4 4v5h5M20 20v-5h-5M4 9a8 8 0 0114-3M20 15a8 8 0 01-14 3" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              New scenarios
            </button>
            <button
              onClick={generateScenario}
              disabled={generating || loading}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-medium text-ink transition-colors duration-150 hover:border-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:cursor-not-allowed disabled:opacity-60 dark:hover:border-accent-strong dark:hover:text-accent"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M5 3v4M3 5h4M6 17v4M4 19h4M13 3l2.5 6.5L22 12l-6.5 2.5L13 21l-2.5-6.5L4 12l6.5-2.5L13 3z" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {generating ? "Generating…" : "✨ Generate a new scenario"}
            </button>
          </div>
        </div>
        {/* even grid: 3 columns on desktop, 1 on mobile, no empty gaps */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {aiScenario && (
            <button
              onClick={() => {
                setScenarioId(AI_ID);
                setResult(null);
              }}
              aria-pressed={scenarioId === AI_ID}
              className={`rounded-2xl border p-4 text-left transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong ${
                scenarioId === AI_ID
                  ? "border-accent bg-accent-soft dark:border-accent dark:bg-accent-soft"
                  : "border-accent/60 bg-card hover:border-accent dark:border-accent-strong/60 dark:hover:border-accent-strong"
              }`}
            >
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-ink">{aiScenario.title}</span>
                <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-accent-strong dark:bg-accent-strong/20 dark:text-accent">
                  AI-generated
                </span>
              </span>
              <p className="mt-2 line-clamp-2 text-[13px] text-muted">{aiScenario.situation}</p>
            </button>
          )}
          {pool.map((s, i) => {
            // fill the grid: when the count isn't a multiple of the column
            // count, the last card spans the remaining columns so there is
            // no empty slot (sm = 2 cols, lg = 3 cols)
            const totalCards = (aiScenario ? 1 : 0) + pool.length;
            const isLast = i === pool.length - 1;
            const spansSm = isLast && totalCards % 2 !== 0 && totalCards > 2;
            const spansLg = isLast && totalCards % 3 !== 0 && totalCards > 3;
            const spanClass = `${spansSm ? "sm:col-span-2" : ""} ${spansLg ? "lg:col-span-2" : ""}`;
            return (
            <button
              key={s.id}
              onClick={() => {
                setScenarioId(s.id);
                setResult(null);
              }}
              aria-pressed={scenarioId === s.id}
              className={`rounded-2xl border p-4 text-left transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong ${spanClass} ${
                scenarioId === s.id
                  ? "border-accent bg-accent-soft dark:border-accent dark:bg-accent-soft"
                  : "border-line bg-card hover:border-accent dark:hover:border-accent-strong"
              }`}
            >
              <span className="text-sm font-semibold text-ink">{s.title}</span>
              <p className="mt-2 line-clamp-2 text-[13px] text-muted">{s.situation}</p>
            </button>
            );
          })}
        </div>
      </section>

      {/* reply box */}
      <section>
        <h2 className="mb-3 text-base font-semibold text-ink">2 · Write your reply</h2>
        {!scenario ? (
          <p className="text-sm text-muted">Loading scenarios…</p>
        ) : (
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
              className={`text-[13px] font-medium ${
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
            className="mt-2 w-full rounded-xl border border-line bg-background px-3.5 py-2.5 text-base text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
          />
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              onClick={submit}
              disabled={loading || tooShort || tooLong}
              className="inline-flex h-11 items-center rounded-xl bg-accent-strong px-6 text-sm font-medium text-white transition-colors duration-150 hover:bg-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:cursor-not-allowed disabled:opacity-60 dark:bg-accent-strong dark:hover:bg-accent-strong"
            >
              {loading ? "Getting feedback…" : "Get feedback"}
            </button>
            {tooShort && reply.length > 0 && (
              <span className="text-xs text-muted">Write at least 20 characters.</span>
            )}
          </div>
        </div>
        )}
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
            <div className="relative rounded-xl border border-accent bg-accent-soft p-4 dark:border-accent-strong dark:bg-accent-strong/10">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-accent-strong dark:text-accent">
                  Professional rewrite
                </h3>
                <button
                  onClick={copyRewrite}
                  aria-label="Copy rewrite to clipboard"
                  className="rounded-lg border border-accent px-2.5 py-1.5 text-xs font-medium text-accent-strong transition-colors duration-150 hover:bg-accent-soft dark:border-accent-strong dark:text-accent dark:hover:bg-accent-strong/20"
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
                  <p className="truncate text-[13px] text-muted">{a.feedback}</p>
                </div>
                <span className="shrink-0 text-xs text-muted">{formatDate(a.created_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </PageShell>
  );
}
