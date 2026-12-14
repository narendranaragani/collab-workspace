export function LogoMark({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--color-blue-600)" />
      <path
        d="M9 11.5 16 8l7 3.5L16 15l-7-3.5Zm0 4.5 7 3.5 7-3.5M9 20.5 16 24l7-3.5"
        fill="none"
        stroke="#fff"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
