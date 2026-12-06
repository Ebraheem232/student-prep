"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { setUserId } from "@/lib/session";

const ROLES = [
  "AI/ML Engineer",
  "Software Developer",
  "Data Analyst",
  "Cybersecurity Analyst",
] as const;

export default function Onboarding() {
  const router = useRouter();
  const [form, setForm] = useState({
    name: "",
    email: "",
    uni: "",
    year: "",
    major: "",
    target_role: "",
    weekly_hours: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function update(field: keyof typeof form, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          email: form.email,
          uni: form.uni,
          year: form.year === "" ? undefined : Number(form.year),
          major: form.major,
          target_role: form.target_role,
          weekly_hours: form.weekly_hours === "" ? undefined : Number(form.weekly_hours),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? `Request failed (${res.status})`);
        return;
      }
      try {
        setUserId(data.user_id);
      } catch {
        // localStorage can be unavailable (private mode); the plan still works
        // within this page load, but we continue anyway.
      }
      router.push("/timetable");
    } catch {
      setError("Network error — is the server running?");
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500";

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-2xl font-bold text-slate-900">Tell us about you</h1>
      <p className="mt-1 text-slate-600">
        We use this to pick the right resources for your target role.
      </p>

      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="name" className="mb-1 block text-sm font-medium text-slate-700">
            Full name *
          </label>
          <input
            id="name"
            required
            minLength={2}
            value={form.name}
            onChange={(e) => update("name", e.target.value)}
            className={inputClass}
            placeholder="Aisyah Rahman"
          />
        </div>

        <div>
          <label htmlFor="email" className="mb-1 block text-sm font-medium text-slate-700">
            Email *
          </label>
          <input
            id="email"
            type="email"
            required
            value={form.email}
            onChange={(e) => update("email", e.target.value)}
            className={inputClass}
            placeholder="aisyah@uni.edu.my"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="uni" className="mb-1 block text-sm font-medium text-slate-700">
              University
            </label>
            <input
              id="uni"
              value={form.uni}
              onChange={(e) => update("uni", e.target.value)}
              className={inputClass}
              placeholder="Universiti Malaya"
            />
          </div>
          <div>
            <label htmlFor="year" className="mb-1 block text-sm font-medium text-slate-700">
              Year of study *
            </label>
            <select
              id="year"
              required
              value={form.year}
              onChange={(e) => update("year", e.target.value)}
              className={inputClass}
            >
              <option value="" disabled>
                Select year
              </option>
              {[1, 2, 3, 4, 5, 6].map((y) => (
                <option key={y} value={y}>
                  Year {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="major" className="mb-1 block text-sm font-medium text-slate-700">
            Major
          </label>
          <input
            id="major"
            value={form.major}
            onChange={(e) => update("major", e.target.value)}
            className={inputClass}
            placeholder="Computer Science"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="target_role" className="mb-1 block text-sm font-medium text-slate-700">
              Target role *
            </label>
            <select
              id="target_role"
              required
              value={form.target_role}
              onChange={(e) => update("target_role", e.target.value)}
              className={inputClass}
            >
              <option value="" disabled>
                Select a role
              </option>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="weekly_hours" className="mb-1 block text-sm font-medium text-slate-700">
              Weekly study hours (1–40) *
            </label>
            <input
              id="weekly_hours"
              type="number"
              required
              min={1}
              max={40}
              value={form.weekly_hours}
              onChange={(e) => update("weekly_hours", e.target.value)}
              className={inputClass}
              placeholder="8"
            />
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Saving…" : "Continue to timetable"}
        </button>
      </form>
    </div>
  );
}
