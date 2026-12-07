import Link from "next/link";
import LogoMark from "@/components/LogoMark";

export default function Home() {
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
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/onboarding"
              className="inline-flex min-h-11 items-center rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors duration-150 hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:bg-indigo-500 dark:hover:bg-indigo-400 dark:focus-visible:ring-indigo-400"
            >
              Start now
            </Link>
            <a
              href="#how-it-works"
              className="inline-flex min-h-11 items-center rounded-xl border border-line px-6 py-3 text-sm font-semibold text-ink transition-colors duration-150 hover:border-indigo-300 hover:text-indigo-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 dark:hover:border-indigo-600 dark:hover:text-indigo-400"
            >
              See how it works
            </a>
          </div>
        </div>

        {/* decorative mini-timetable */}
        <div aria-hidden="true" className="hidden md:block">
          <div className="rounded-2xl border border-line bg-card p-5 shadow-sm dark:shadow-none">
            <div className="mb-3 flex justify-between text-xs font-medium text-muted">
              <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span>
            </div>
            <div className="space-y-1.5">
              {[
                ["busy", "busy", "busy", "busy", "busy"],
                ["busy", "busy", "busy", "busy", "busy"],
                ["busy", "free", "busy", "free", "busy"],
                ["free", "chip", "free", "free", "busy"],
                ["free", "free", "busy", "free", "free"],
                ["free", "free", "busy", "free", "free"],
              ].map((row, i) => (
                <div key={i} className="grid grid-cols-5 gap-1.5">
                  {row.map((cell, j) => (
                    <div
                      key={j}
                      className={
                        cell === "busy"
                          ? "h-5 rounded-md border border-rose-200 bg-rose-500/20 dark:border-rose-900"
                          : cell === "chip"
                            ? "flex h-5 items-center justify-center rounded-md border border-emerald-300 bg-emerald-100 text-[8px] font-semibold text-emerald-800 dark:border-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                            : "h-5 rounded-md border border-emerald-200/60 bg-emerald-50/50 transition-colors duration-150 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-500/5 dark:hover:bg-emerald-500/10"
                      }
                    >
                      {cell === "chip" ? "Learn SQL · 2h" : null}
                    </div>
                  ))}
                </div>
              ))}
            </div>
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
              title: "Paint your timetable",
              body: "Tap the cells when you're in class. Everything else is your study time.",
              icon: (
                <rect x="3" y="4" width="18" height="17" rx="2" strokeWidth="2" />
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
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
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
          <LogoMark className="h-4 w-4" />
          <span>Built with ILMUcode for ILMUcode: Jom Bina</span>
        </div>
      </footer>
    </div>
  );
}
