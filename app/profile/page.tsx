"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { clearSession, setUserName } from "@/lib/session";
import { YEAR_MIN, YEAR_MAX, NAME_MAX, UNI_MAX, MAJOR_MAX } from "@/lib/constants";
import { STATES } from "@/lib/holidays";
import PageShell from "@/components/PageShell";
import { useSession } from "@/components/SessionContext";
import { useCached, invalidateCache } from "@/lib/useCached";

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

interface ProfileData {
  name: string;
  email: string;
  uni: string;
  year: string;
  major: string;
  target_role: string;
  weekly_hours: string;
  include_weekends: boolean;
  state: string;
}

const inputClass =
  "w-full rounded-xl border border-line bg-background px-3.5 py-2.5 text-base text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30";

export default function ProfilePage() {
  const router = useRouter();
  const [form, setForm] = useState<ProfileData | null>(null);
  const [original, setOriginal] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  // total effective hours in the user's track, for the weekly-hours hint
  const [contentHours, setContentHours] = useState<number | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  /** Delete the account; the DB cascades dependent rows. */
  async function deleteAccount() {
    setDeleting(true);
    try {
      const res = await fetch("/api/users/delete", { method: "POST" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Could not delete the account.");
        setDeleting(false);
        return;
      }
      clearSession();
      router.push("/");
    } catch {
      setError("Network error — could not delete the account.");
      setDeleting(false);
    }
  }

  // shared session (one /api/me) + cached profile
  const { user, loading: sessionLoading } = useSession();
  const profileUrl = user?.userId ? `/api/users/${encodeURIComponent(user.userId)}` : "";
  const { data: profile, loading: profileLoading } = useCached<Record<string, unknown>>(
    "profile",
    profileUrl,
  );

  useEffect(() => {
    // only redirect once the session has LOADED and is truly empty;
    // during loading user is null but the user may be logged in
    if (!sessionLoading && user === null) {
      router.replace("/login");
      return;
    }
    if (user?.userId) setUserId(user.userId);
  }, [user, sessionLoading, router]);

  useEffect(() => {
    if (!profile) return;
    const data = profile as {
      name?: string; email?: string; uni?: string; year?: number; major?: string;
      target_role?: string; weekly_hours?: number;
      include_weekends?: boolean; state?: string; content_hours?: number;
    };
    const loaded: ProfileData = {
      name: data.name ?? "",
      email: data.email ?? "",
      uni: data.uni ?? "",
      year: data.year ? String(data.year) : "",
      major: data.major ?? "",
      target_role: data.target_role ?? "",
      weekly_hours: data.weekly_hours ? String(data.weekly_hours) : "",
      include_weekends: data.include_weekends === true,
      state: typeof data.state === "string" ? data.state : "",
    };
    if (typeof data.content_hours === "number" && data.content_hours > 0) {
      setContentHours(data.content_hours);
    }
    setForm(loaded);
    setOriginal(loaded);
    setLoading(false);
  }, [profile]);

  // recompute the content-hours hint whenever the (possibly unsaved) role
  // changes, so the hint previews the new track before AND after saving
  useEffect(() => {
    const role = form?.target_role;
    if (!role || !userId) return;
    let cancelled = false;
    fetch(`/api/users/${encodeURIComponent(userId)}?role=${encodeURIComponent(role)}`)
      .then(async (res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((data) => {
        if (cancelled || typeof data?.content_hours !== "number") return;
        setContentHours(data.content_hours > 0 ? data.content_hours : null);
      })
      .catch(() => {
        // hint is non-critical
      });
    return () => {
      cancelled = true;
    };
  }, [form?.target_role, userId]);

  function update(field: keyof ProfileData, value: string) {
    setForm((f) => (f ? { ...f, [field]: value } : f));
    setSaved(false);
    setSavedMessage(null);
  }

  function updateFlag(field: "include_weekends", value: boolean) {
    setForm((f) => (f ? { ...f, [field]: value } : f));
    setSaved(false);
    setSavedMessage(null);
  }

  async function save() {
    if (!form || !userId) return;
    setError(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(userId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          uni: form.uni,
          year: form.year === "" ? undefined : Number(form.year),
          major: form.major,
          target_role: form.target_role,
          weekly_hours: form.weekly_hours === "" ? undefined : Number(form.weekly_hours),
          include_weekends: form.include_weekends,
          state: form.state === "" ? null : form.state,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? `Save failed (${res.status})`);
        return;
      }
      try {
        setUserName(form.name.trim().split(" ")[0]);
        window.dispatchEvent(new Event("student-prep:name-changed"));
      } catch {
        // localStorage unavailable
      }
      // role, weekly hours, weekend or state changed -> regenerate the plan
      const planChanged =
        original !== null &&
        (original.target_role !== form.target_role ||
          original.weekly_hours !== form.weekly_hours ||
          original.include_weekends !== form.include_weekends ||
          original.state !== form.state);
      const nextOriginal = { ...form };
      setOriginal(nextOriginal);
      // profile changed -> refresh the cached profile everywhere
      invalidateCache("profile");
      if (!planChanged) {
        setSaved(true);
        return;
      }
      // auto-update the plan right after a successful save
      try {
        const planRes = await fetch("/api/plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        // the plan (tasks) changed either way: refresh the cache
        invalidateCache("tasks");
        invalidateCache("progress");
        if (planRes.ok) {
          setSaved(true);
          setSavedMessage("Saved — your plan was updated.");
        } else if (planRes.status === 429) {
          setSaved(true);
          setSavedMessage("Saved. Plan update limit reached — press Regenerate on the Plan page later.");
        } else {
          const planData = await planRes.json().catch(() => ({}));
          setSaved(true);
          setError(planData.error ?? "Saved, but the plan could not be updated.");
        }
      } catch {
        setSaved(true);
        setError("Saved, but the plan could not be updated (network error).");
      }
    } catch {
      setError("Network error — could not save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  if (loading || (profileLoading && !form)) {
    return (
      <PageShell title="Your profile" narrow>
        <div className="h-96 animate-pulse rounded-2xl border border-line bg-card" />
      </PageShell>
    );
  }

  return (
    <PageShell
      title="Your profile"
      subtitle="Your email is your account identity and where your plan is sent — it can't be changed here."
      narrow
    >
      <div>
        <div className="rounded-2xl border border-line bg-card p-6 shadow-sm dark:shadow-none sm:p-8">

        {form && (
          <form
            className="mt-6 space-y-6"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="p-name" className="mb-1.5 block text-sm font-medium text-ink">
                  Full name
                </label>
                <input
                  id="p-name"
                  maxLength={NAME_MAX}
                  required
                  minLength={2}
                  value={form.name}
                  onChange={(e) => update("name", e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="p-email" className="mb-1.5 block text-sm font-medium text-ink">
                  Email (read-only)
                </label>
                <input
                  id="p-email"
                  type="email"
                  value={form.email}
                  readOnly
                  aria-readonly="true"
                  className={`${inputClass} cursor-not-allowed text-muted`}
                />
              </div>

              <div>
                <label htmlFor="p-uni" className="mb-1.5 block text-sm font-medium text-ink">
                  University
                </label>
                <input
                  id="p-uni"
                  maxLength={UNI_MAX}
                  value={form.uni}
                  onChange={(e) => update("uni", e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="p-year" className="mb-1.5 block text-sm font-medium text-ink">
                  Year of study
                </label>
                <select
                  id="p-year"
                  value={form.year}
                  onChange={(e) => update("year", e.target.value)}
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
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="p-major" className="mb-1.5 block text-sm font-medium text-ink">
                  Major
                </label>
                <input
                  id="p-major"
                  maxLength={MAJOR_MAX}
                  value={form.major}
                  onChange={(e) => update("major", e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <fieldset>
              <legend className="mb-1.5 block text-sm font-medium text-ink">
                Target role
              </legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {ROLES.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => update("target_role", r.id)}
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
            </fieldset>

            <div className="max-w-48">
              <label htmlFor="p-hours" className="mb-1.5 block text-sm font-medium text-ink">
                Weekly study hours (1–40)
              </label>
              <input
                id="p-hours"
                type="number"
                inputMode="numeric"
                required
                min={1}
                max={40}
                step={1}
                value={form.weekly_hours}
                onChange={(e) => update("weekly_hours", e.target.value)}
                className={inputClass}
              />
              {contentHours !== null && (
                <p className="mt-1 text-xs text-muted">
                  Your {form.target_role || "current"} track has about {contentHours.toFixed(0)}h of content.
                </p>
              )}
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="p-state" className="mb-1.5 block text-sm font-medium text-ink">
                  State (for public holidays)
                </label>
                <select
                  id="p-state"
                  value={form.state}
                  onChange={(e) => update("state", e.target.value)}
                  className={inputClass}
                >
                  <option value="">Not set</option>
                  {STATES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-muted">
                  Used to work out your state&apos;s public holidays.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-xl border border-line px-4 py-3">
              <div>
                <label htmlFor="p-weekends" className="text-sm font-medium text-ink">
                  Include weekends &amp; public holidays
                </label>
                <p className="mt-0.5 text-xs text-muted">
                  Let the plan use Saturday, Sunday and public-holiday free time too.
                </p>
              </div>
              <button
                id="p-weekends"
                type="button"
                role="switch"
                aria-checked={form.include_weekends}
                onClick={() =>
                  updateFlag("include_weekends", !form.include_weekends)
                }
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong ${
                  form.include_weekends ? "bg-accent-strong" : "bg-line"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform duration-150 ${
                    form.include_weekends ? "translate-x-6" : "translate-x-1"
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-accent-strong px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:cursor-not-allowed disabled:opacity-60 dark:bg-accent-strong dark:hover:bg-accent-strong"
            >
              {saving ? "Saving…" : "Save profile"}
            </button>
            {error && (
              <p role="alert" className="mt-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300">
                {error}
              </p>
            )}
            {saved && (
              <p className="mt-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                {savedMessage ?? "Saved."}
              </p>
            )}
          </form>
        )}

        {/* account settings, collapsed by default; holds the danger zone */}
        <section className="mt-8 rounded-2xl border border-line bg-card dark:shadow-none">
          <button
            type="button"
            onClick={() => setAccountOpen((o) => !o)}
            aria-expanded={accountOpen}
            aria-controls="account-settings"
            className="flex w-full items-center gap-2 p-5 text-left"
          >
            <svg
              viewBox="0 0 24 24"
              className={`h-4 w-4 shrink-0 text-muted transition-transform duration-150 ${accountOpen ? "rotate-90" : ""}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="text-base font-semibold text-ink">Account settings</span>
            <span className="ml-auto text-xs text-muted">
              {accountOpen ? "Hide" : "Show"}
            </span>
          </button>
          {accountOpen && (
            <div id="account-settings" className="border-t border-line px-5 pb-5 pt-4">
              <h3 className="text-sm font-semibold text-ink">Danger zone</h3>
              <p className="mt-1 text-sm text-muted">
                Deleting your account removes your profile, timetable, plan and coach
                history permanently.
              </p>
          {confirmDelete ? (
            <div className="mt-4 space-y-3 rounded-xl border border-rose-300 bg-rose-50 p-4 dark:border-rose-800 dark:bg-rose-950">
              <p className="text-sm font-medium text-rose-700 dark:text-rose-300">
                Really delete your account and all data? This cannot be undone.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={deleteAccount}
                  disabled={deleting}
                  className="inline-flex h-11 items-center rounded-xl bg-rose-600 px-5 text-sm font-medium text-white transition-colors duration-150 hover:bg-rose-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {deleting ? "Deleting…" : "Yes, delete everything"}
                </button>
                <button
                  onClick={() => setConfirmDelete(false)}
                  disabled={deleting}
                  className="inline-flex h-11 items-center rounded-xl border border-line px-5 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Keep my account
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setConfirmDelete(true)}
              className="mt-4 inline-flex h-11 items-center rounded-xl border border-rose-300 px-4 text-sm font-medium text-rose-600 transition-colors duration-150 hover:bg-rose-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950"
            >
              Delete my account and data
            </button>
          )}
            </div>
          )}
        </section>
      </div>
      </div>
    </PageShell>
  );
}
