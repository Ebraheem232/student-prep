export default function LogoMark({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2"
        y="4"
        width="20"
        height="18"
        rx="3"
        className="fill-accent-strong dark:fill-accent"
      />
      <rect x="2" y="4" width="20" height="5" rx="3" className="fill-accent-strong dark:fill-accent" opacity="0.75" />
      <path
        d="M8 15.5l2.5 2.5 5-5"
        stroke="white"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
