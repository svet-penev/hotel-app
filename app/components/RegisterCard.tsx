import type { ReactNode } from "react";

/**
 * A still, printed-looking card in the style of an old hotel register:
 * aged paper, a double printed rule, engraved corner flourishes, a title
 * between rules and a round ink stamp. No animation.
 */
export function RegisterCard({
  title,
  subtitle,
  stamp,
  className = "",
  children,
}: {
  title: string;
  subtitle?: string;
  /** Words set around the round stamp */
  stamp: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`register ${className}`}>
      {(["left-2.5 top-2.5", "right-2.5 top-2.5 -scale-x-100", "bottom-2.5 left-2.5 -scale-y-100", "bottom-2.5 right-2.5 -scale-100"] as const).map(
        (place) => (
          <Corner key={place} className={`pointer-events-none absolute h-9 w-9 text-brand-700/70 ${place}`} />
        ),
      )}
      <Stamp text={stamp} className="pointer-events-none absolute -bottom-6 right-3 h-24 w-24 rotate-[-14deg] text-brand-700 sm:-bottom-8 sm:right-8 sm:h-28 sm:w-28" />

      <div className="mb-5 flex items-center gap-3 px-6 sm:mb-6">
        <span className="h-px flex-1 bg-gradient-to-r from-transparent to-ink/40" />
        <div className="text-center">
          <p className="font-print text-[13px] font-bold uppercase tracking-[0.32em] text-ink">{title}</p>
          {subtitle && <p className="mt-0.5 font-print text-[13px] italic text-ink/60">{subtitle}</p>}
        </div>
        <span className="h-px flex-1 bg-gradient-to-l from-transparent to-ink/40" />
      </div>

      {children}
    </div>
  );
}

/** An engraved corner flourish, drawn for the top-left corner. */
function Corner({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
      <path d="M2 30 V2 H30" />
      <path d="M6 22 V6 H22" strokeWidth="0.8" />
      <path d="M2 2 C 10 10, 14 6, 18 12 C 20 16, 14 18, 12 14" strokeLinecap="round" />
      <circle cx="9" cy="9" r="1.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** A round rubber stamp with uneven ink. */
function Stamp({ text, className }: { text: string; className: string }) {
  const ring = `${text} · ${text} · `;
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <defs>
        <path id="stamp-ring" d="M60 60 m -42 0 a 42 42 0 1 1 84 0 a 42 42 0 1 1 -84 0" />
        {/* Uneven ink, like a real rubber stamp */}
        <filter id="stamp-ink">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.6 1.25" />
          <feComposite in="SourceGraphic" operator="in" />
        </filter>
      </defs>
      <g filter="url(#stamp-ink)" fill="currentColor" stroke="currentColor" opacity="0.62">
        <circle cx="60" cy="60" r="55" fill="none" strokeWidth="2.5" />
        <circle cx="60" cy="60" r="49" fill="none" strokeWidth="1" />
        <circle cx="60" cy="60" r="30" fill="none" strokeWidth="1" />
        <text fontFamily="Old Standard TT, serif" fontSize="9.5" letterSpacing="1.6" stroke="none">
          <textPath href="#stamp-ring" textLength="262">{ring.toUpperCase()}</textPath>
        </text>
        {/* A key in the middle */}
        <g fill="none" strokeWidth="2.4" strokeLinecap="round">
          <circle cx="51" cy="60" r="8" />
          <path d="M59 60 H78 M72 60 V67 M77 60 V65" />
        </g>
      </g>
    </svg>
  );
}
