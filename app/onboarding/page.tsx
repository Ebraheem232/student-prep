"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { setUserName } from "@/lib/session";
import { refreshSession } from "@/components/SessionContext";
import { YEAR_MIN, YEAR_MAX, NAME_MAX, EMAIL_MAX, UNI_MAX, MAJOR_MAX } from "@/lib/constants";

const YEARS = Array.from({ length: YEAR_MAX - YEAR_MIN + 1 }, (_, i) => YEAR_MIN + i);

const ROLES = [
  {
    id: "Software Developer",
    label: "Software Developer",
    icon: <path d="M8 9l-4 3 4 3M16 9l4 3-4 3M13 5l-2 14" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  },
  {
    id: "AI/ML Engineer",
    label: "AI/ML Engineer",
    icon: <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" strokeWidth="2" strokeLinecap="round" />,
  },
  {
    id: "Data Analyst",
    label: "Data Analyst",
    icon: <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" strokeWidth="2" strokeLinecap="round" />,
  },
  {
    id: "Cybersecurity Analyst",
    label: "Cybersecurity Analyst",
    icon: <path d="M12 3l8 3v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-3zM9 12l2 2 4-4" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  },
];

const inputClass =
  "w-full rounded-xl border border-line bg-background px-3.5 py-2.5 text-base text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30";

export default function Onboarding() {
  const router = useRouter();
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    confirm: "",
    uni: "",
    year: "",
    major: "",
    target_role: "",
    weekly_hours: "",
  });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // N1: the SERVER decides; /api/me 200 -> straight to the dashboard
  useEffect(() => {
    fetch("/api/me")
      .then((res) => {
        if (res.ok) router.replace("/dashboard");
      })
      .catch(() => {
        // network error: let the form proceed
      });
  }, [router]);

  function update(field: keyof typeof form, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  /** pure check, independent of the touched state */
  function validateField(field: keyof typeof form): string | null {
    if (field === "name" && form.name.trim().length < 2) return "Please enter your name";
    if (field === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
      return "That doesn't look like an email";
    if (field === "password" && (form.password.length < 8 || form.password.length > 72))
      return "Between 8 and 72 characters";
    if (field === "confirm" && form.confirm !== form.password) return "Passwords don't match";
    if (field === "year" && form.year === "") return "Pick your year";
    if (field === "target_role" && form.target_role === "") return "Pick a role";
    if (field === "weekly_hours" && !(Number(form.weekly_hours) >= 1 && Number(form.weekly_hours) <= 40))
      return "Between 1 and 40";
    if (field === "weekly_hours" && !Number.isInteger(Number(form.weekly_hours)))
      return "Whole numbers only";
    return null;
  }

  function fieldError(field: keyof typeof form): string | null {
    if (!touched[field]) return null;
    return validateField(field);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    // validate in the browser: surface every field error, no API call.
    // validateField is pure (no stale-state trap): compute BEFORE marking
    // touched, then mark all touched to reveal the per-field messages.
    const fields = ["name", "email", "password", "confirm", "year", "target_role", "weekly_hours"] as const;
    const hasError = fields.some((f) => validateField(f) !== null);
    setTouched({
      name: true,
      email: true,
      password: true,
      confirm: true,
      year: true,
      target_role: true,
      weekly_hours: true,
    });
    if (hasError) return;
    setLoading(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          email: form.email,
          password: form.password,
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
        setUserName(form.name.trim().split(" ")[0]);
      } catch {
        // localStorage unavailable
      }
      // re-read the session so the navbar/user updates WITHOUT a reload,
      // then land on the timetable (full navigation so the middleware and
      // page caches see the fresh cookie)
      await refreshSession();
      window.location.assign("/timetable");
    } catch {
      setError("Network error — is the server running?");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl py-4">
      <div className="rounded-2xl border border-line bg-card p-6 shadow-sm dark:shadow-none sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          Create your account
        </h1>
        <p className="mt-2 text-sm text-muted">
          Two minutes now, a realistic four-week plan after.
        </p>

        <form onSubmit={onSubmit} className="mt-8 space-y-6" noValidate>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="name" className="mb-1.5 block text-sm font-medium text-ink">
                Full name *
              </label>
              <input
                id="name"
                required
                maxLength={NAME_MAX}
                autoComplete="name"
                value={form.name}
                onChange={(e) => update("name", e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, name: true }))}
                aria-invalid={!!fieldError("name")}
                className={inputClass}
                placeholder="Aisyah Rahman"
              />
              {fieldError("name") && (
                <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{fieldError("name")}</p>
              )}
            </div>

            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-ink">
                Email *
              </label>
              <input
                id="email"
                type="email"
                maxLength={EMAIL_MAX}
                autoComplete="email"
                required
                value={form.email}
                onChange={(e) => update("email", e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                aria-invalid={!!fieldError("email")}
                className={inputClass}
                placeholder="aisyah@uni.edu.my"
              />
              {fieldError("email") && (
                <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{fieldError("email")}</p>
              )}
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-ink">
                Password *
              </label>
              <input
                id="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={72}
                value={form.password}
                onChange={(e) => update("password", e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                aria-invalid={!!fieldError("password")}
                className={inputClass}
                placeholder="8+ characters"
              />
              <p className="mt-1.5 text-xs text-muted">
                Choose a password you&apos;ll remember. We can&apos;t recover or
                reset passwords. If you lose it, you&apos;ll need to create a new
                account.
              </p>
              {fieldError("password") && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{fieldError("password")}</p>
              )}
            </div>

            <div>
              <label htmlFor="confirm" className="mb-1.5 block text-sm font-medium text-ink">
                Confirm password *
              </label>
              <input
                id="confirm"
                type="password"
                autoComplete="new-password"
                required
                value={form.confirm}
                onChange={(e) => update("confirm", e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
                aria-invalid={!!fieldError("confirm")}
                className={inputClass}
                placeholder="Repeat your password"
              />
              {fieldError("confirm") && (
                <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{fieldError("confirm")}</p>
              )}
            </div>

            <div>
              <label htmlFor="uni" className="mb-1.5 block text-sm font-medium text-ink">
                University
              </label>
              <input
                id="uni"
                maxLength={UNI_MAX}
                autoComplete="organization"
                value={form.uni}
                onChange={(e) => update("uni", e.target.value)}
                className={inputClass}
                placeholder="Universiti Malaya"
              />
            </div>

            <div>
              <label htmlFor="year" className="mb-1.5 block text-sm font-medium text-ink">
                Year of study *
              </label>
              <select
                id="year"
                required
                value={form.year}
                onChange={(e) => update("year", e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, year: true }))}
                className={inputClass}
              >
                <option value="" disabled>
                  Select year
                </option>
                {YEARS.map((y) => (
                  <option key={y} value={y}>
                    Year {y}
                  </option>
                ))}
              </select>
              {fieldError("year") && (
                <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{fieldError("year")}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="major" className="mb-1.5 block text-sm font-medium text-ink">
                Major
              </label>
              <input
                id="major"
                maxLength={MAJOR_MAX}
                value={form.major}
                onChange={(e) => update("major", e.target.value)}
                className={inputClass}
                placeholder="Computer Science"
              />
            </div>
          </div>

          {/* role cards */}
          <fieldset>
            <legend className="mb-1.5 block text-sm font-medium text-ink">
              Target role *
            </legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ROLES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    update("target_role", r.id);
                    setTouched((t) => ({ ...t, target_role: true }));
                  }}
                  aria-pressed={form.target_role === r.id}
                  className={`flex min-h-11 items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong ${
                    form.target_role === r.id
                      ? "border-accent bg-accent-soft text-accent-strong dark:border-accent dark:bg-accent-strong/10 dark:text-accent"
                      : "border-line bg-card text-ink hover:border-accent dark:hover:border-accent-strong"
                  }`}
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" aria-hidden="true">
                    {r.icon}
                  </svg>
                  {r.label}
                </button>
              ))}
            </div>
            {fieldError("target_role") && (
              <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{fieldError("target_role")}</p>
            )}
          </fieldset>

          <div className="max-w-48">
            <label htmlFor="weekly_hours" className="mb-1.5 block text-sm font-medium text-ink">
              Weekly study hours (1–40) *
            </label>
            <input
              id="weekly_hours"
              type="number"
              inputMode="numeric"
              required
              min={1}
              max={40}
              step={1}
              value={form.weekly_hours}
              onChange={(e) => update("weekly_hours", e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, weekly_hours: true }))}
              aria-invalid={!!fieldError("weekly_hours")}
              className={inputClass}
              placeholder="8"
            />
            {fieldError("weekly_hours") && (
              <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{fieldError("weekly_hours")}</p>
            )}
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-accent-strong px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:cursor-not-allowed disabled:opacity-60 dark:bg-accent-strong dark:hover:bg-accent-strong"
          >
            {loading ? "Creating account…" : "Continue to timetable"}
          </button>
        </form>

        <div className="mt-6 space-y-2">
          <p className="text-sm text-muted">
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-accent-strong underline dark:text-accent">
              Log in
            </Link>
          </p>
          <p className="text-xs leading-relaxed text-muted">
            We store your profile (name, email, role, weekly hours) and your
            plan. Passwords are stored hashed — even we can&apos;t read them.
            Timetable images and pasted text are never stored. You can delete
            your data anytime from the dashboard.
          </p>
        </div>
      </div>
    </div>
  );
}
