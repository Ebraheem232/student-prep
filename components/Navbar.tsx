"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import LogoMark from "@/components/LogoMark";
import { useSession, invalidateSession } from "@/components/SessionContext";
import { clearSession, getUserName } from "@/lib/session";
import { invalidateCache } from "@/lib/useCached";

const LINKS = [
  { href: "/dashboard", label: "Plan" },
  { href: "/roadmap", label: "Roadmap" },
  { href: "/timetable", label: "Timetable" },
  { href: "/coach", label: "Coach" },
  { href: "/profile", label: "Profile" },
];

// pages where the fixed bottom tab bar is hidden (auth + landing)
const HIDE_TABS = ["/", "/login", "/onboarding"];

const TABS = [
  { href: "/dashboard", label: "Plan", icon: <path d="M4 5h16v4H4zM4 11h16v8H4z" strokeLinejoin="round" /> },
  { href: "/timetable", label: "Timetable", icon: <path d="M4 6h16v14H4zM8 3v4M16 3v4M4 10h16" strokeLinecap="round" /> },
  { href: "/coach", label: "Coach", icon: <path d="M12 3a8 8 0 018 8 8 8 0 01-8 8 8 8 0 01-8-8 8 8 0 018-8zM8 12h3l1-3 2 6 1-3h1" strokeLinecap="round" strokeLinejoin="round" /> },
  { href: "/profile", label: "Profile", icon: <path d="M12 12a4 4 0 100-8 4 4 0 000 8zM5 20a7 7 0 0114 0" strokeLinecap="round" /> },
];

export default function Navbar() {
  const pathname = usePathname();
  // one shared /api/me call per page load (SessionContext); no fetch here
  const { user } = useSession();
  const [userName, setUserName] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  // N1: localStorage shows the name instantly, the session decides the
  // logged-in state; close the menu on navigation
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    // local hint first, then the authoritative session name
    const local = getUserName();
    setUserName(user?.name?.split(" ")[0] ?? local ?? null);
    if (user === null) {
      try {
        window.localStorage.removeItem("student-prep:userName");
      } catch {
        // localStorage unavailable
      }
    }
  }, [user, pathname]);

  // name changes on /profile refresh the greeting immediately (L2)
  useEffect(() => {
    const refresh = () => setUserName(getUserName());
    window.addEventListener("student-prep:name-changed", refresh);
    return () => window.removeEventListener("student-prep:name-changed", refresh);
  }, []);

  async function logout() {
    try {
      await fetch("/api/logout", { method: "POST" });
    } catch {
      // best effort: clear the local session regardless
    }
    clearSession();
    // clear cached page data and the shared session; full navigation so
    // every page starts clean with a logged-out navbar
    invalidateCache();
    invalidateSession();
    setUserName(null);
    setMenuOpen(false);
    window.location.assign("/login");
  }

  const showTabs = !HIDE_TABS.includes(pathname);

  return (
    <>
      <nav className="sticky top-0 z-40 border-b border-line bg-background/80 backdrop-blur-md">
        <div
          className="mx-auto flex w-full max-w-3xl items-center gap-4 px-4 py-3 sm:px-6 lg:max-w-6xl"
          style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
        >
          <Link href="/" className="flex items-center gap-2 font-semibold text-ink">
            <LogoMark className="h-6 w-6" />
            <span className="hidden text-sm sm:inline">Student Workplace Prep</span>
            <span className="text-sm sm:hidden">SWP</span>
          </Link>

          {/* desktop links (logged in) */}
          {userName && (
            <div className="ml-4 hidden items-center gap-1 text-sm md:flex">
              {LINKS.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className={`rounded-lg px-3 py-2 transition-colors duration-150 ${
                    pathname === l.href
                      ? "bg-accent-soft font-semibold text-accent-strong dark:bg-accent-strong/10 dark:text-accent"
                      : "text-muted hover:bg-card hover:text-ink"
                  }`}
                >
                  {l.label}
                </Link>
              ))}
            </div>
          )}

          <div className="ml-auto flex items-center gap-2">
            {userName ? (
              <>
                <span className="hidden text-sm text-muted sm:inline">Hi, {userName}</span>
                <div className="relative">
                  <button
                    onClick={() => setMenuOpen((v) => !v)}
                    aria-expanded={menuOpen}
                    aria-label="Account menu"
                    className="min-h-11 rounded-lg border border-line p-2 text-muted"
                  >
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      {menuOpen ? (
                        <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                      ) : (
                        <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
                      )}
                    </svg>
                  </button>
                  {menuOpen && (
                    <div className="absolute right-0 mt-2 w-44 rounded-xl border border-line bg-card p-1 shadow-lg">
                      <Link
                        href="/profile"
                        className="block rounded-lg px-3 py-3 text-sm text-ink hover:bg-background"
                      >
                        Profile
                      </Link>
                      <button
                        onClick={logout}
                        className="block w-full rounded-lg px-3 py-3 text-left text-sm text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950"
                      >
                        Log out
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="min-h-11 rounded-xl px-4 py-2.5 text-sm font-semibold text-ink transition-colors duration-150 hover:bg-card"
                >
                  Log in
                </Link>
                <Link
                  href="/onboarding"
                  className="min-h-11 rounded-xl bg-accent-strong px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-accent-strong dark:bg-accent-strong dark:hover:bg-accent-strong"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* fixed bottom tab bar (phones, logged-in app pages) */}
      {showTabs && userName && (
        <nav
          className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-background/95 backdrop-blur-md md:hidden"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
          aria-label="Main navigation"
        >
          <div className="flex h-14 items-stretch">
            {TABS.map((t) => {
              const active = pathname === t.href;
              return (
                <Link
                  key={t.href}
                  href={t.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                    active ? "text-accent-strong dark:text-accent" : "text-muted"
                  }`}
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    {t.icon}
                  </svg>
                  {t.label}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </>
  );
}
