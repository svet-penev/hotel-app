/**
 * Small animated cozy pictures (steaming cup, candle, lantern, gramophone
 * record) used as section ornaments. Motion comes from app.css and stops
 * for visitors who prefer reduced motion.
 */
export type VignetteName = "cup" | "candle" | "lantern" | "record";

export function Vignette({ name, className = "h-20 w-20" }: { name: VignetteName; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      {name === "cup" && <Cup />}
      {name === "candle" && <Candle />}
      {name === "lantern" && <Lantern />}
      {name === "record" && <RecordPlayer />}
    </svg>
  );
}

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

function Cup() {
  return (
    <g>
      {[0, 1, 2].map((k) => (
        <path
          key={k}
          className="a-steam"
          style={{ animationDelay: `${k}s` }}
          d={`M${36 + k * 12} 40 c -6 -7 6 -13 0 -22 c -4 -6 4 -11 1 -16`}
          fill="none"
          stroke="#b8502f"
          strokeWidth={3}
          strokeLinecap="round"
          opacity={0.7}
        />
      ))}
      <path d="M22 46 h 50 v 18 a 20 20 0 0 1 -20 20 h -10 a 20 20 0 0 1 -20 -20 Z" fill="#e3a82b" />
      <path d="M22 54 h 50" stroke="#fffaf0" strokeWidth={3} opacity={0.75} />
      <path d="M72 52 a 10 10 0 0 1 0 20" fill="none" stroke="#e3a82b" strokeWidth={6} />
      <ellipse cx={47} cy={88} rx={36} ry={6} fill="#2a8a87" />
    </g>
  );
}

function Candle() {
  return (
    <g>
      <circle className="a-glow" cx={50} cy={30} r={26} fill="#ffd36b" opacity={0.6} />
      <path className="a-flame" d="M50 14 C 58 26, 58 36, 50 42 C 42 36, 42 26, 50 14 Z" fill="#f59e2b" />
      <path className="a-flame" d="M50 24 C 54 31, 54 36, 50 40 C 46 36, 46 31, 50 24 Z" fill="#fff1c4" />
      <line x1={50} y1={42} x2={50} y2={47} stroke="#3a2a20" strokeWidth={2} />
      <rect x={38} y={47} width={24} height={36} rx={3} fill="#d9577e" />
      <path d="M42 47 v 10 a 3 3 0 0 0 6 0 v -10" fill="#e8799a" />
      <ellipse cx={50} cy={86} rx={26} ry={6} fill="#4f8a5b" />
      <path d="M74 86 a 6 6 0 1 1 0 -1" fill="none" stroke="#4f8a5b" strokeWidth={4} />
    </g>
  );
}

function Lantern() {
  return (
    <g className="a-sway">
      <line x1={50} y1={0} x2={50} y2={20} stroke="#3a2a20" strokeWidth={3} />
      <circle className="a-glow" cx={50} cy={52} r={30} fill="#ffd36b" opacity={0.55} />
      <path d="M36 20 h 28 l 6 10 h -40 Z" fill="#2a8a87" />
      <rect className="a-flicker" x={32} y={30} width={36} height={44} rx={4} fill="#ffd36b" />
      <path d="M32 30 h 36 v 44 h -36 Z M50 30 v 44 M32 52 h 36" fill="none" stroke="#2a8a87" strokeWidth={4} />
      <path d="M28 74 h 44 l -8 10 h -28 Z" fill="#2a8a87" />
    </g>
  );
}

function RecordPlayer() {
  return (
    <g>
      <rect x={10} y={62} width={80} height={26} rx={5} fill="#b8502f" />
      <rect x={10} y={62} width={80} height={6} rx={3} fill="#964026" />
      <g className="a-spin">
        <ellipse cx={46} cy={58} rx={32} ry={10} fill="#3a2a20" />
        <ellipse cx={46} cy={58} rx={22} ry={6.5} fill="none" stroke="#5a463a" strokeWidth={1.5} />
        <ellipse cx={46} cy={58} rx={9} ry={3} fill="#e3a82b" />
      </g>
      <path d="M80 30 L 80 50 L 62 58" fill="none" stroke="#2a8a87" strokeWidth={4} strokeLinecap="round" />
      <circle cx={80} cy={30} r={5} fill="#2a8a87" />
      <g className="a-bob">
        <path d="M22 30 v -14 l 10 -3 v 14" fill="none" stroke="#d9577e" strokeWidth={3} />
        <circle cx={20} cy={30} r={4} fill="#d9577e" />
        <circle cx={30} cy={27} r={4} fill="#d9577e" />
      </g>
    </g>
  );
}
