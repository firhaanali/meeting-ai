export function Mark({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <rect width="24" height="24" rx="6" className="fill-fg" />
      <rect x="6" y="7" width="12" height="2" rx="1" className="fill-bg" />
      <rect x="6" y="11" width="9" height="2" rx="1" className="fill-bg" />
      <rect x="6" y="15" width="5" height="2" rx="1" className="fill-bg" />
      <circle cx="15" cy="16" r="1.5" className="fill-accent" />
    </svg>
  );
}
