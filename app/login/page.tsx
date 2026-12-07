"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { setUserName } from "@/lib/session";

const inputClass =
  "w-full rounded-xl border border-line bg-background px-3.5 py-2.5 text-base text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30";

export default function Login() {
  const router = useRouter();
  // N1: already logged in -> straight to the dashboard
  const [checking, setChecking] = useState(true);
  useEffect(() => {
    fetch("/api/me")
      .then((res) => {
        if (res.ok) router.replace("/dashboard");
      })
      .catch(() => {
        // network error: show the form
      })
      .finally(() => setChecking(false));
  }, [router]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Wrong email or password");
        return;
      }
      try {
        setUserName(data.name?.split(" ")[0] ?? "");
      } catch {
        // localStorage unavailable
      }
      // go to the dashboard if the user has tasks, else the timetable
      const tasksRes = await fetch("/api/tasks");
      const tasksData = await tasksRes.json().catch(() => ({}));
      router.push(tasksData.tasks?.length > 0 ? "/dashboard" : "/timetable");
    } catch {
      setError("Network error — is the server running?");
    } finally {
      setLoading(false);
    }
  }

  if (checking) {
    return <p className="py-8 text-center text-sm text-muted">Checking your session…</p>;
  }

  return (
    <div className="mx-auto max-w-sm py-8">
      <div className="rounded-2xl border border-line bg-card p-6 shadow-sm dark:shadow-none sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Log in</h1>
        <p className="mt-2 text-sm text-muted">
          Welcome back. No password reset — make it one you remember.
        </p>

        <form onSubmit={onSubmit} className="mt-8 space-y-5" noValidate>
          <div>
            <label htmlFor="login-email" className="mb-1.5 block text-sm font-medium text-ink">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
              placeholder="you@uni.edu.my"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="mb-1.5 block text-sm font-medium text-ink">
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`${inputClass} pr-20`}
                placeholder="Your password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-2 my-auto flex h-8 items-center rounded-lg px-2 text-xs font-medium text-muted hover:text-ink"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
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
            {loading ? "Logging in…" : "Log in"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          No account yet?{" "}
          <Link href="/onboarding" className="font-semibold text-accent-strong underline dark:text-accent">
            Sign up
          </Link>
        </p>
      </div>
    </div>
  );
}
