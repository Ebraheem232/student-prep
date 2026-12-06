import Link from "next/link";

export default function Home() {
  return (
    <div className="space-y-10">
      <section className="rounded-2xl bg-gradient-to-br from-indigo-600 to-sky-500 px-8 py-14 text-white">
        <h1 className="text-4xl font-bold">Turn free periods into career prep</h1>
        <p className="mt-4 max-w-2xl text-lg text-indigo-100">
          Student Workplace Prep finds the gaps in your university timetable,
          fills them with a curated study plan, and coaches you through real
          workplace scenarios with AI feedback.
        </p>
        <Link
          href="/onboarding"
          className="mt-8 inline-block rounded-lg bg-white px-6 py-3 font-semibold text-indigo-700 hover:bg-indigo-50"
        >
          Start now
        </Link>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          {
            title: "1. Mark your busy times",
            body: "Click cells in a weekly grid — classes, labs, commitments.",
          },
          {
            title: "2. Get your plan",
            body: "We fit curated courses, labs and videos into your free gaps.",
          },
          {
            title: "3. Level up soft skills",
            body: "Reply to workplace scenarios, get scored with a professional rewrite.",
          },
        ].map((c) => (
          <div
            key={c.title}
            className="rounded-xl border-t-4 border-t-indigo-500 border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="font-semibold text-slate-900">{c.title}</h2>
            <p className="mt-2 text-sm text-slate-700">{c.body}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
