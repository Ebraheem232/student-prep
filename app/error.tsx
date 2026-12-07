"use client";

import Link from "next/link";

export default function Error({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-[60dvh] max-w-md flex-col items-center justify-center text-center">
      <svg viewBox="0 0 24 24" className="h-12 w-12 text-muted/60" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <path d="M12 9v4M12 17h.01" strokeLinecap="round" />
        <path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" strokeLinejoin="round" />
      </svg>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight text-ink">
        Something went wrong
      </h1>
      <p className="mt-2 text-sm text-muted">
        An unexpected error occurred. It isn&apos;t you — try again, or head
        back to the home page.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <button
          onClick={reset}
          className="min-h-11 rounded-xl bg-accent-strong px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong dark:bg-accent-strong dark:hover:bg-accent-strong"
        >
          Try again
        </button>
        <Link
          href="/"
          className="min-h-11 rounded-xl border border-line px-5 py-2.5 text-sm font-semibold text-ink transition-colors duration-150 hover:border-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong dark:hover:border-accent-strong dark:hover:text-accent"
        >
          Back to home
        </Link>
      </div>
    </div>
  );
}
