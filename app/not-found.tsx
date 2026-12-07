import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60dvh] max-w-md flex-col items-center justify-center text-center">
      <svg viewBox="0 0 24 24" className="h-12 w-12 text-muted/60" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="M21 21l-4.35-4.35M8 11h6" strokeLinecap="round" />
      </svg>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight text-ink">
        Page not found
      </h1>
      <p className="mt-2 text-sm text-muted">
        The page you&apos;re looking for doesn&apos;t exist or moved.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-accent-strong px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong dark:bg-accent-strong dark:hover:bg-accent-strong"
      >
        Back to home
      </Link>
    </div>
  );
}
