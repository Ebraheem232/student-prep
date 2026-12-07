"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function Home() {
  // logged-in users skip the sign-up funnel: CTA goes straight to the app
  const [loggedIn, setLoggedIn] = useState(false);
  useEffect(() => {
    fetch("/api/me")
      .then((res) => setLoggedIn(res.ok))
      .catch(() => setLoggedIn(false));
  }, []);
  const ctaHref = loggedIn ? "/dashboard" : "/onboarding";
  const ctaLabel = loggedIn ? "Open my dashboard" : "Start now";

  return (
    <div className="space-y-16 pb-16">
      {/* ---------- hero ---------- */}
      <section className="grid items-center gap-10 pt-8 md:grid-cols-2 md:pt-16">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            Turn your free class gaps into career prep
          </h1>
          <p className="mt-4 max-w-md text-base text-muted">
            We find the gaps in your university timetable and fit a curated
            study plan — plus AI coaching for workplace soft skills.
          </p>
          <p className="mt-2 text-sm font-medium text-muted">
            Built for Malaysian university students — works with any timetable (APSpace, MyUM, i-Ma&apos;luum… or type it in).
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href={ctaHref}
              className="inline-flex min-h-11 items-center rounded-xl bg-accent-strong px-6 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong dark:bg-accent-strong dark:hover:bg-accent-strong"
            >
              {ctaLabel}
            </Link>
            <a
              href="#how-it-works"
              className="inline-flex min-h-11 items-center rounded-xl border border-line px-6 py-3 text-sm font-semibold text-ink transition-colors duration-150 hover:border-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong"
            >
              See how it works
            </a>
          </div>
        </div>

        {/* hero preview: Today timeline (recreated from real components) */}
        <div aria-hidden="true" className="mt-8 md:mt-0">
          <div className="rounded-2xl border border-line bg-card p-4 shadow-sm dark:shadow-none">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Today</p>
              <span className="text-sm font-semibold text-accent-strong dark:text-accent">23% ready</span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-line">
              <div className="h-full rounded-full bg-accent-strong dark:bg-accent" style={{ width: "23%" }} />
            </div>
            <ol className="relative mt-4 space-y-3 border-l-2 border-line pl-5">
              {[
                { time: "08:00–10:00", title: "freeCodeCamp: JavaScript certification", part: "Part 1 of 2", done: true },
                { time: "13:00–15:00", title: "Kaggle Learn: Intro to SQL", part: "2h", done: false },
                { time: "15:30–16:30", title: "GitHub Skills: Introduction to GitHub", part: "Part 1 of 2", done: false },
              ].map((t) => (
                <li key={t.time} className="relative">
                  <span
                    className={`absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 ${
                      t.done ? "border-emerald-500 bg-emerald-500" : "border-line bg-card"
                    }`}
                  />
                  <div className="rounded-xl border border-line bg-background/60 p-3 dark:bg-background/40">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm text-muted">{t.time}</span>
                      <span className="rounded-full bg-line/60 px-2 py-0.5 text-xs font-medium text-muted dark:bg-line/40">{t.part}</span>
                    </div>
                    <p className={`mt-1.5 text-sm font-medium ${t.done ? "text-muted line-through" : "text-ink"}`}>
                      {t.title}
                    </p>
                    {!t.done && (
                      <span className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-accent px-3 py-1.5 text-xs font-semibold text-accent-strong dark:text-accent">
                        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                          <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        Mark done
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* ---------- steps ---------- */}
      <section id="how-it-works" className="scroll-mt-20">
        <h2 className="text-xl font-semibold tracking-tight text-ink">
          Three steps, four weeks
        </h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {[
            {
              title: "Upload your timetable",
              body: "Snap your university timetable; the AI reads your classes.",
              icon: (
                <path d="M4 6h16v14H4zM8 3v4M16 3v4M4 10h16" strokeLinecap="round" />
              ),
            },
            {
              title: "Get a plan that fits your gaps",
              body: "Curated free resources, split into 2-hour sessions inside your free slots.",
              icon: <path d="M9 11l3 3 8-8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
            },
            {
              title: "Practise with the AI coach",
              body: "Reply to real workplace scenarios and get scored with a professional rewrite.",
              icon: (
                <path d="M21 12a8 8 0 11-2.34-5.66M21 3v6h-6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              ),
            },
          ].map((s) => (
            <div
              key={s.title}
              className="rounded-2xl border border-line bg-card p-6 shadow-sm dark:shadow-none"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent-strong dark:text-accent">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" aria-hidden="true">
                  {s.icon}
                </svg>
              </div>
              <h3 className="mt-4 text-base font-semibold text-ink">{s.title}</h3>
              <p className="mt-2 text-sm text-muted">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---------- AI coach result preview ---------- */}
      <section>
        <div className="grid items-start gap-10 md:grid-cols-2">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-ink">
              The AI coach tells you what recruiters would
            </h2>
            <p className="mt-3 max-w-md text-sm text-muted">
              Write your reply to a real workplace scenario. Get an honest
              1–10 score, specific feedback, and a professional rewrite you can
              borrow from.
            </p>
            <Link
              href={loggedIn ? "/coach" : "/onboarding"}
              className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-accent-strong px-5 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-accent-strong"
            >
              {loggedIn ? "Practise with the coach" : "Try your first scenario"}
            </Link>
          </div>
          <div aria-hidden="true" className="rounded-2xl border border-line bg-card p-5 shadow-sm dark:shadow-none">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-full border-4 border-accent-strong text-accent-strong dark:border-accent dark:text-accent">
                <span className="text-xl font-bold leading-none">9</span>
                <span className="text-[10px] font-medium">/10</span>
              </div>
              <div>
                <p className="text-sm font-semibold text-ink">Tell me about yourself</p>
                <p className="text-xs text-muted">Feedback</p>
              </div>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Strong present-past-future arc with a concrete internship and
              specific technologies. Name the outcome of your API work to make
              it memorable.
            </p>
            <div className="mt-5 grid gap-3">
              <div className="rounded-xl border border-line p-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Your reply</h3>
                <p className="mt-2 text-sm text-muted">“I study CS and did an internship…”</p>
              </div>
              <div className="rounded-xl border border-accent bg-accent-soft p-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-accent-strong dark:text-accent">Professional rewrite</h3>
                <p className="mt-2 text-sm text-ink">
                  “I’m a second-year CS student focused on backend development.
                  Last summer I shipped REST APIs at a fintech startup…”
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- why it works ---------- */}
      <section>
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { title: "Fits real timetables", body: "Built around your actual free gaps, not a generic schedule." },
            { title: "Honest hour estimates", body: "Every resource has a realistic time cost — no 60-hour marathons." },
            { title: "Workplace soft skills", body: "Practise the scenarios graduates actually face at work." },
          ].map((w) => (
            <div key={w.title} className="flex gap-3">
              <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
              <div>
                <h3 className="text-sm font-semibold text-ink">{w.title}</h3>
                <p className="mt-1 text-sm text-muted">{w.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ---------- footer ---------- */}
      <footer className="border-t border-line pt-6 text-sm text-muted">
        <div className="flex items-center gap-2">
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-accent-strong dark:text-accent" fill="none" aria-hidden="true">
            <rect x="2" y="4" width="20" height="18" rx="3" className="fill-accent-strong dark:fill-accent" />
            <rect x="2" y="4" width="20" height="5" rx="3" className="fill-accent-strong dark:fill-accent" opacity="0.7" />
            <path d="M8 15.5l2.5 2.5 5-5" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>Built with ILMUcode for ILMUcode: Jom Bina</span>
        </div>
      </footer>
    </div>
  );
}
