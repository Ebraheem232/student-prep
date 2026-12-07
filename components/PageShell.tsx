"use client";

/**
 * One page shell for all 5 app pages: the same container as the header
 * (max-w-3xl lg:max-w-6xl, mx-auto, px-4 sm:px-6), the same h1 size,
 * the same spacing under the subtitle, and an optional actions slot
 * aligned right on the title row. The left edge of the content lines
 * up with the logo in the header on every page.
 */

interface PageShellProps {
  title: string;
  subtitle?: React.ReactNode;
  /** right-aligned on the title row */
  actions?: React.ReactNode;
  children: React.ReactNode;
  /** narrow centered content (profile form) */
  narrow?: boolean;
}

export default function PageShell({ title, subtitle, actions, children, narrow }: PageShellProps) {
  return (
    <div className={narrow ? "max-w-2xl" : ""}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
