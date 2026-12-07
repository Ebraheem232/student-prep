"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import LogoMark from "@/components/LogoMark";
import { clearUserId } from "@/lib/session";

const LINKS = [
  { href: "/dashboard", label: "Plan" },
  { href: "/roadmap", label: "Roadmap" },
  { href: "/timetable", label: "Timetable" },
  { href: "/coach", label: "Coach" },
  { href: "/profile", label: "Profile" },
];

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [userName, setUserName] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  // user's first name from the stored session (fetched via API in pages;
  // here we only need it for the greeting chip, so read from localStorage user name)
  useEffect(() => {
    setUserName(window.localStorage.getItem("student-prep:userName"));
  }, [pathname]);

  function switchUser() {
    clearUserId();
    window.localStorage.removeItem("student-prep:userName");
    router.push("/onboarding");
  }

  return (
    <nav className="sticky top-0 z-40 border-b border-line bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold text-ink">
          <LogoMark className="h-6 w-6" />
          <span className="hidden text-sm sm:inline">Student Workplace Prep</span>
          <span className="text-sm sm:hidden">SWP</span>
        </Link>

        {/* desktop links */}
        <div className="ml-4 hidden items-center gap-1 text-sm md:flex">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`rounded-lg px-3 py-2 transition-colors duration-150 ${
                pathname === l.href
                  ? "bg-indigo-50 font-semibold text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"
                  : "text-muted hover:bg-card hover:text-ink"
              }`}
            >
              {l.label}
            </Link>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-2">
          {userName && (
            <span className="hidden text-sm text-muted sm:inline">
              Hi, {userName}
            </span>
          )}
          {userName && (
            <button
              onClick={switchUser}
              className="rounded-lg border border-line px-3 py-2 text-sm text-muted transition-colors duration-150 hover:border-rose-300 hover:text-rose-600 dark:hover:border-rose-700 dark:hover:text-rose-400"
            >
              Switch user
            </button>
          )}

          {/* mobile menu button */}
          <button
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-label="Toggle menu"
            className="rounded-lg border border-line p-2 text-muted md:hidden"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              {menuOpen ? (
                <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
              ) : (
                <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {/* mobile dropdown */}
      {menuOpen && (
        <div className="border-t border-line px-4 py-2 md:hidden">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setMenuOpen(false)}
              className={`block rounded-lg px-3 py-3 text-sm ${
                pathname === l.href
                  ? "bg-indigo-50 font-semibold text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400"
                  : "text-muted"
              }`}
            >
              {l.label}
            </Link>
          ))}
        </div>
      )}
    </nav>
  );
}
