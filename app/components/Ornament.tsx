/** A vintage flourish divider, drawn in currentColor. */
export function Ornament({ className = "h-6 w-48" }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 30" className={className} fill="none" stroke="currentColor" aria-hidden="true">
      <path d="M4 15 H 86" strokeWidth={1.5} />
      <path d="M154 15 H 236" strokeWidth={1.5} />
      <path d="M86 15 c 8 -10 18 -10 22 -2 c -6 2 -10 -2 -6 -6" strokeWidth={1.5} strokeLinecap="round" />
      <path d="M154 15 c -8 -10 -18 -10 -22 -2 c 6 2 10 -2 6 -6" strokeWidth={1.5} strokeLinecap="round" />
      <path d="M120 4 L 129 15 L 120 26 L 111 15 Z" fill="currentColor" stroke="none" />
      <circle cx={100} cy={15} r={2.5} fill="currentColor" stroke="none" />
      <circle cx={140} cy={15} r={2.5} fill="currentColor" stroke="none" />
    </svg>
  );
}
