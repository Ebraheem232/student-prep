"use client";

import { useState } from "react";

export type CalendarScope = "week" | "all";

interface CalendarButtonProps {
  /** Whether there is anything to export (disables the button). */
  disabled: boolean;
  /** Called with the chosen scope. */
  onDownload: (scope: CalendarScope) => void;
}

/**
 * Split "Add to calendar" button: click downloads "This week", the chevron
 * opens a small in-page menu with both scopes plus the import hint.
 * Closes on outside click and Escape; keyboard-reachable.
 *
 * Same height (h-10) as the other action buttons; the help text lives in
 * the title/aria-label tooltip, never as a visible caption.
 */
export default function CalendarButton({ disabled, onDownload }: CalendarButtonProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="relative flex">
      <button
        type="button"
        title="Download your sessions for Google/Apple/Outlook calendar"
        aria-label="Download your sessions for Google/Apple/Outlook calendar"
        onClick={() => onDownload("week")}
        disabled={disabled}
        className="inline-flex h-10 items-center rounded-l-xl border border-line px-4 text-sm font-medium text-ink transition-colors duration-150 hover:border-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:cursor-not-allowed disabled:opacity-60 dark:hover:border-accent-strong dark:hover:text-accent"
      >
        Add to calendar
      </button>
      <button
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        aria-label="Calendar export options"
        title="Calendar export options"
        disabled={disabled}
        className="inline-flex h-10 w-9 items-center justify-center rounded-r-xl border border-l-0 border-line text-muted transition-colors duration-150 hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:cursor-not-allowed disabled:opacity-60 dark:hover:text-accent"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {menuOpen && (
        <>
          <div
            className="fixed inset-0 z-10"
            aria-hidden="true"
            onClick={() => setMenuOpen(false)}
          />
          <div
            className="absolute right-0 top-12 z-20 w-56 rounded-xl border border-line bg-card p-1 shadow-lg"
            role="menu"
            onKeyDown={(e) => {
              if (e.key === "Escape") setMenuOpen(false);
            }}
          >
            <button
              type="button"
              onClick={() => {
                onDownload("week");
                setMenuOpen(false);
              }}
              role="menuitem"
              className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-ink hover:bg-background"
            >
              This week
            </button>
            <button
              type="button"
              onClick={() => {
                onDownload("all");
                setMenuOpen(false);
              }}
              role="menuitem"
              className="block w-full rounded-lg px-3 py-2.5 text-left text-sm font-medium text-ink hover:bg-background"
            >
              All 4 weeks
            </button>
            <p className="px-3 pb-2 pt-1 text-xs text-muted">
              Imports into Google Calendar, Apple Calendar and Outlook.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
