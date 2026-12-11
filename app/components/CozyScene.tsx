/**
 * The animated hero: Veliko Tarnovo's old town at golden hour, seen from a
 * balcony. Clouds drift, birds fly, windows glow, a lantern sways, a cat's
 * tail swishes and a cup of coffee steams. All motion is CSS (see app.css)
 * and stops for visitors who ask for reduced motion.
 */

const W = 1600;

const PALETTE = {
  walls: ["#fff4e0", "#f6d0c4", "#f7e0a3", "#cfe6df", "#fbe7d6", "#e8d9f0"],
  roofs: ["#b8502f", "#a4452a", "#c45f36"],
  timber: "#6b4a33",
  glow: "#ffd36b",
};

// [x, y, width, height] for two rows of houses stepping down the slope
const BACK_ROW: [number, number, number, number][] = [
  [10, 610, 120, 90], [140, 590, 140, 110], [290, 615, 110, 85], [410, 600, 130, 100],
  [1060, 600, 130, 100], [1200, 585, 150, 115], [1360, 610, 110, 90], [1480, 595, 130, 105],
];
const FRONT_ROW: [number, number, number, number][] = [
  [-20, 690, 150, 120], [140, 675, 130, 135], [280, 700, 160, 110], [450, 680, 140, 130],
  [600, 705, 120, 105], [730, 690, 150, 120], [890, 700, 130, 110], [1030, 680, 150, 130],
  [1190, 700, 130, 110], [1330, 685, 150, 125], [1490, 695, 140, 115],
];

function House({ x, y, w, h, i }: { x: number; y: number; w: number; h: number; i: number }) {
  const wall = PALETTE.walls[i % PALETTE.walls.length];
  const roof = PALETTE.roofs[i % PALETTE.roofs.length];
  const winW = Math.max(14, w * 0.14);
  const winH = h * 0.24;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={wall} />
      <rect x={x} y={y + h * 0.46} width={w} height={6} fill={PALETTE.timber} />
      {/* overhanging upper floor, typical of the old town */}
      <rect x={x - 6} y={y + h * 0.42} width={w + 12} height={5} fill={PALETTE.timber} opacity={0.8} />
      <path d={`M${x - 14} ${y} L${x + w / 2} ${y - h * 0.38} L${x + w + 14} ${y} Z`} fill={roof} />
      <path d={`M${x - 14} ${y} L${x + w + 14} ${y}`} stroke="#7a3320" strokeWidth={3} />
      {[0.18, 0.62].map((f, k) => (
        <g key={f}>
          <rect x={x + w * f} y={y + h * 0.12} width={winW} height={winH} fill="#4a3a33" />
          <rect
            className="a-flicker"
            style={{ animationDelay: `${(i * 0.7 + k * 1.3) % 3.2}s` }}
            x={x + w * f + 2}
            y={y + h * 0.12 + 2}
            width={winW - 4}
            height={winH - 4}
            fill={PALETTE.glow}
            opacity={(i + k) % 3 === 0 ? 0.35 : 0.95}
          />
          <rect x={x + w * f + winW / 2 - 1} y={y + h * 0.12} width={2} height={winH} fill="#4a3a33" />
        </g>
      ))}
      <rect x={x + w * 0.42} y={y + h * 0.62} width={w * 0.16} height={h * 0.38} rx={w * 0.08} fill={PALETTE.timber} />
    </g>
  );
}

function Cloud({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="#fff6e8" opacity={0.92}>
      <ellipse cx={60} cy={40} rx={60} ry={26} />
      <ellipse cx={110} cy={30} rx={50} ry={32} />
      <ellipse cx={160} cy={42} rx={56} ry={24} />
      <ellipse cx={100} cy={52} rx={90} ry={18} />
    </g>
  );
}

function Bird({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path
        className="a-flap"
        d="M0 0 q 9 -9 18 0 q 9 -9 18 0"
        fill="none"
        stroke="#3a2a20"
        strokeWidth={3}
        strokeLinecap="round"
      />
    </g>
  );
}

export function CozyScene({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${W} 900`}
      preserveAspectRatio="xMidYMax slice"
      className={className}
      role="img"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="cs-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6fb3ad" />
          <stop offset="0.45" stopColor="#f2b98f" />
          <stop offset="0.8" stopColor="#f7d488" />
        </linearGradient>
        <radialGradient id="cs-sun">
          <stop offset="0" stopColor="#fff1c4" stopOpacity="0.95" />
          <stop offset="1" stopColor="#fff1c4" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="cs-lamp">
          <stop offset="0" stopColor="#ffd36b" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffd36b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="cs-river" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5fb0a8" />
          <stop offset="1" stopColor="#2a8a87" />
        </linearGradient>
      </defs>

      {/* Sky and sun */}
      <rect width={W} height={900} fill="url(#cs-sky)" />
      <circle className="a-glow" cx={1180} cy={300} r={190} fill="url(#cs-sun)" />
      <circle cx={1180} cy={300} r={82} fill="#fde7a6" />

      {/* Drifting clouds (two copies, so the loop is seamless) */}
      <g className="a-drift">
        {[0, W].map((offset) => (
          <g key={offset} transform={`translate(${offset} 0)`}>
            <Cloud x={80} y={90} s={1} />
            <Cloud x={620} y={170} s={0.7} />
            <Cloud x={1050} y={70} s={0.9} />
            <Cloud x={1400} y={190} s={0.6} />
          </g>
        ))}
      </g>
      <g className="a-drift-2" opacity={0.7}>
        {[0, W].map((offset) => (
          <g key={offset} transform={`translate(${offset} 0)`}>
            <Cloud x={350} y={250} s={0.5} />
            <Cloud x={900} y={240} s={0.45} />
          </g>
        ))}
      </g>

      {/* Birds crossing the sky */}
      <g className="a-fly">
        <Bird x={0} y={170} />
        <Bird x={40} y={150} s={0.8} />
        <Bird x={70} y={185} s={0.7} />
      </g>
      <g className="a-fly-2">
        <Bird x={0} y={240} s={0.7} />
        <Bird x={30} y={225} s={0.6} />
      </g>

      {/* Distant hills */}
      <path d="M0 560 C 200 470, 380 520, 560 480 C 760 440, 980 500, 1200 450 C 1380 410, 1500 470, 1600 450 L1600 900 L0 900 Z" fill="#e6a983" opacity={0.6} />
      <path d="M0 600 C 240 540, 420 590, 640 560 C 900 520, 1120 580, 1360 540 C 1480 520, 1560 550, 1600 545 L1600 900 L0 900 Z" fill="#9fb98c" />

      {/* Tsarevets: the hill, the walls, Baldwin's Tower and the Patriarchal church */}
      <g transform="translate(470 360)">
        <path d="M-40 300 C 80 140, 240 90, 360 92 C 500 96, 620 160, 720 300 Z" fill="#7f9e6f" />
        <path d="M-40 300 C 120 190, 280 160, 380 165 C 520 172, 640 230, 720 300 Z" fill="#6b8a5c" />
        <path d="M60 172 L 100 150 L 620 150 L 670 186 L 670 200 L 50 200 Z" fill="#d9c39f" />
        {Array.from({ length: 22 }, (_, i) => (
          <rect key={i} x={72 + i * 26} y={139} width={13} height={13} fill="#d9c39f" />
        ))}
        <rect x={110} y={66} width={66} height={110} fill="#cdb48e" />
        {Array.from({ length: 4 }, (_, i) => (
          <rect key={i} x={110 + i * 19} y={54} width={11} height={14} fill="#cdb48e" />
        ))}
        <rect x={134} y={100} width={16} height={26} rx={8} fill="#5b4a3a" />
        <rect x={380} y={62} width={140} height={92} fill="#f3e6cf" />
        <path d="M370 64 L 450 22 L 530 64 Z" fill="#b8502f" />
        <rect x={420} y={0} width={60} height={64} fill="#f3e6cf" />
        <path d="M412 4 L 450 -30 L 488 4 Z" fill="#b8502f" />
        <path d="M450 -30 L 450 -64 M 438 -52 L 462 -52" stroke="#e3a82b" strokeWidth={5} />
        <rect className="a-flicker" x={440} y={16} width={20} height={30} rx={10} fill={PALETTE.glow} />
        <rect className="a-flicker" style={{ animationDelay: "1.1s" }} x={398} y={88} width={18} height={34} rx={9} fill={PALETTE.glow} />
        <rect className="a-flicker" style={{ animationDelay: "2s" }} x={484} y={88} width={18} height={34} rx={9} fill={PALETTE.glow} />
      </g>

      {/* The Yantra river, shimmering */}
      <path d="M0 660 C 300 640, 520 700, 800 672 C 1060 646, 1300 690, 1600 660 L1600 720 L0 720 Z" fill="url(#cs-river)" />
      <path className="a-shimmer" d="M40 682 C 300 666, 520 712, 800 690 C 1060 668, 1300 706, 1580 684" fill="none" stroke="#e8f6f2" strokeWidth={3} strokeDasharray="18 42" strokeLinecap="round" opacity={0.8} />

      {/* Old town houses */}
      {BACK_ROW.map(([x, y, w, h], i) => <House key={`b${i}`} x={x} y={y} w={w} h={h} i={i + 3} />)}
      {FRONT_ROW.map(([x, y, w, h], i) => <House key={`f${i}`} x={x} y={y} w={w} h={h} i={i} />)}

      {/* Our balcony in the foreground */}
      <rect x={0} y={815} width={W} height={20} fill="#5a3b2a" />
      {Array.from({ length: 54 }, (_, i) => (
        <rect key={i} x={i * 30 + 6} y={835} width={10} height={65} rx={4} fill="#6b4a33" />
      ))}
      <rect x={0} y={880} width={W} height={20} fill="#4d3224" />

      {/* Flower boxes with geraniums */}
      {[180, 1300].map((bx) => (
        <g key={bx}>
          <rect x={bx} y={780} width={170} height={38} rx={6} fill="#b8502f" />
          <rect x={bx} y={780} width={170} height={8} fill="#964026" />
          {[20, 55, 90, 125, 155].map((dx, k) => (
            <g key={dx} className="a-bob" style={{ animationDelay: `${k * 0.4}s` }}>
              <path d={`M${bx + dx} 782 q -6 -24 0 -40`} stroke="#4f8a5b" strokeWidth={4} fill="none" />
              <ellipse cx={bx + dx - 10} cy={765} rx={10} ry={6} fill="#4f8a5b" />
              <circle cx={bx + dx} cy={740} r={11} fill={k % 2 ? "#d9577e" : "#e2453c"} />
              <circle cx={bx + dx - 7} cy={746} r={8} fill={k % 2 ? "#e8799a" : "#ef6a5c"} />
            </g>
          ))}
        </g>
      ))}

      {/* A cup of coffee, steaming */}
      <g transform="translate(560 742)">
        {[0, 14, 28].map((dx, k) => (
          <path
            key={dx}
            className="a-steam"
            style={{ animationDelay: `${k * 1}s` }}
            d={`M${18 + dx} 8 c -8 -10 8 -18 0 -30 c -6 -9 6 -16 2 -24`}
            fill="none"
            stroke="#fffaf0"
            strokeWidth={4}
            strokeLinecap="round"
          />
        ))}
        <path d="M6 18 h 62 v 30 a 26 26 0 0 1 -26 26 h -10 a 26 26 0 0 1 -26 -26 Z" fill="#e3a82b" />
        <path d="M6 30 h 62" stroke="#fffaf0" strokeWidth={4} opacity={0.7} />
        <path d="M68 28 a 14 14 0 0 1 0 28" fill="none" stroke="#e3a82b" strokeWidth={7} />
        <ellipse cx={38} cy={76} rx={50} ry={8} fill="#fffaf0" />
      </g>

      {/* A cat on the railing, tail swishing */}
      <g transform="translate(990 728)">
        <path className="a-sway" style={{ transformOrigin: "0% 100%" }} d="M70 82 C 110 80, 118 40, 100 18" fill="none" stroke="#3a2a20" strokeWidth={9} strokeLinecap="round" />
        <ellipse cx={45} cy={62} rx={40} ry={28} fill="#3a2a20" />
        <circle cx={22} cy={22} r={22} fill="#3a2a20" />
        <path d="M5 10 L 4 -12 L 20 2 Z M 26 2 L 40 -12 L 40 10 Z" fill="#3a2a20" />
        <ellipse cx={14} cy={20} rx={3.5} ry={4.5} fill="#e3a82b" />
        <ellipse cx={30} cy={20} rx={3.5} ry={4.5} fill="#e3a82b" />
      </g>

      {/* Café string lights draped across the sky, gently flickering */}
      <path d={`M0 ${FESTOON.y0} Q ${W / 2} ${FESTOON.yMid} ${W} ${FESTOON.y0}`} fill="none" stroke="#3a2a20" strokeWidth={3} />
      {FESTOON_BULBS.map(([x, y], i) => (
        <g key={i}>
          <line x1={x} y1={y} x2={x} y2={y + 10} stroke="#3a2a20" strokeWidth={2} />
          <circle className="a-glow" style={{ animationDelay: `${(i * 0.37) % 4}s` }} cx={x} cy={y + 20} r={18} fill="url(#cs-lamp)" />
          <ellipse
            className="a-flicker"
            style={{ animationDelay: `${(i * 0.53) % 3.2}s` }}
            cx={x}
            cy={y + 19}
            rx={6}
            ry={8}
            fill={BULB_COLOURS[i % BULB_COLOURS.length]}
          />
        </g>
      ))}
    </svg>
  );
}

// The string sags from (0, y0) to (W/2, yMid) and back up to (W, y0)
const FESTOON = { y0: 200, yMid: 330 };
const BULB_COLOURS = ["#ffd36b", "#f59e9e", "#ffd36b", "#9fe0d6", "#ffd36b", "#ffb36b"];
const FESTOON_BULBS: [number, number][] = Array.from({ length: 23 }, (_, i) => {
  const t = (i + 1) / 24;
  // Point on the quadratic curve (control point at x = W/2)
  const y = (1 - t) ** 2 * FESTOON.y0 + 2 * (1 - t) * t * FESTOON.yMid + t ** 2 * FESTOON.y0;
  return [Math.round(W * t), Math.round(y)];
});
