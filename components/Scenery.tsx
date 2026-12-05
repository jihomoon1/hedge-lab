// Decorative line drawings: an oil pumpjack that nods and corn that sways.
// They are plain SVG moved by the CSS in globals.css (the "scn-" classes), so
// they need no JavaScript and stand still for people who ask for less motion.
//
// WHY every moving part is drawn around the point 0,0: a CSS rotation on an
// SVG shape turns it around 0,0 by default, so placing the hinge there (and
// moving the whole part into position with an outer <g>) keeps the hinge fixed.

import type { CSSProperties } from "react";

const delayed = (seconds: number): CSSProperties => ({ animationDelay: `${-seconds}s` });

/** A pumpjack 200 wide, standing on the ground at y = 120. */
function PumpjackParts({ delay = 0 }: { delay?: number }) {
  const style = delayed(delay);
  return (
    <g fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
      {/* Rod down into the well, and the arm that drives the beam from behind */}
      <g transform="translate(40 50)">
        <line className="scn-rod" style={style} x1={0} y1={0} x2={0} y2={60} strokeWidth={1.5} />
      </g>
      <g transform="translate(150 50)">
        <line className="scn-pitman" style={style} x1={0} y1={0} x2={0} y2={54} />
      </g>
      {/* Wellhead and gearbox, filled so they hide the ends of the moving parts */}
      <rect x={34} y={100} width={12} height={20} rx={1.5} fill="var(--paper)" />
      <rect x={134} y={92} width={32} height={28} rx={2} fill="var(--paper)" />
      {/* The A-shaped post the beam sits on */}
      <path d="M84 120 L100 50 L116 120 M90 94 H110" />
      {/* The beam and the curved "horse head" at its front */}
      <g transform="translate(100 50)">
        <g className="scn-beam" style={style}>
          <line x1={-52} y1={0} x2={52} y2={0} strokeWidth={5} />
          <path d="M-50 -5 L-56 -22 A60 60 0 0 0 -56 22 L-50 5 Z" fill="var(--crude)" />
        </g>
        <circle r={3.5} fill="var(--paper)" />
      </g>
      {/* The turning counterweight */}
      <g transform="translate(150 98)">
        <g className="scn-crank" style={style}>
          <line x1={0} y1={0} x2={0} y2={15} strokeWidth={4} />
          <circle cx={0} cy={15} r={6} fill="var(--crude)" />
        </g>
        <circle r={2.5} fill="var(--paper)" />
      </g>
    </g>
  );
}

/** One corn stalk about 105 tall, growing up from 0,0. */
function CornParts({ delay = 0 }: { delay?: number }) {
  return (
    <g
      className="scn-sway"
      style={delayed(delay)}
      fill="none"
      stroke="var(--hedge)"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M0 0 C2 -30 -2 -60 0 -90" />
      <path d="M0 -22 C14 -44 26 -40 32 -22" />
      <path d="M0 -38 C-14 -60 -26 -55 -32 -37" />
      <path d="M0 -58 C12 -75 22 -71 26 -56" />
      <path d="M0 -70 C-10 -85 -18 -81 -22 -68" />
      <path d="M0 -90 L-7 -102 M0 -90 V-105 M0 -90 L7 -102" strokeWidth={1.5} />
      {/* The ear */}
      <ellipse cx={8} cy={-47} rx={5} ry={12} transform="rotate(18 8 -47)" fill="var(--crude)" stroke="var(--crude)" />
      <path d="M2 -36 C4 -46 6 -52 12 -58" strokeWidth={1.5} />
    </g>
  );
}

const SVG = { "aria-hidden": true, focusable: false } as const;

/** Small pumpjack for a card. */
export function Pumpjack({ className }: { className?: string }) {
  return (
    <svg {...SVG} viewBox="20 20 160 106" className={`scn ${className ?? ""}`}>
      <line x1={24} y1={121} x2={176} y2={121} stroke="var(--rule)" strokeWidth={2} strokeLinecap="round" />
      <PumpjackParts />
    </svg>
  );
}

/** Small clump of corn for a card. */
export function Corn({ className }: { className?: string }) {
  return (
    <svg {...SVG} viewBox="0 0 160 106" className={`scn ${className ?? ""}`}>
      <line x1={4} y1={101} x2={156} y2={101} stroke="var(--rule)" strokeWidth={2} strokeLinecap="round" />
      <g transform="translate(40 101) scale(0.8)">
        <CornParts delay={1.1} />
      </g>
      <g transform="translate(82 101) scale(0.92)">
        <CornParts />
      </g>
      <g transform="translate(122 101) scale(0.74)">
        <CornParts delay={2.1} />
      </g>
    </svg>
  );
}

// Where each stalk stands in the wide scene: [x, size, animation offset].
const FIELD: [number, number, number][] = [
  [452, 0.72, 0.4],
  [482, 0.9, 1.7],
  [512, 0.8, 0.9],
  [543, 1.0, 2.4],
  [574, 0.86, 0.2],
  [604, 1.04, 1.3],
  [634, 0.9, 2.8],
  [664, 0.98, 0.7],
  [694, 0.78, 1.9],
];

/** The wide picture on the home page: oil on the left, corn on the right. */
export function Scene({ className }: { className?: string }) {
  const ground = 150;
  return (
    <svg {...SVG} viewBox="0 0 720 160" className={`scn text-ink ${className ?? ""}`}>
      {/* Sun on the horizon */}
      <g transform="translate(8 0)" stroke="var(--crude)" strokeWidth={2} strokeLinecap="round" fill="none">
        <path d={`M330 ${ground} A34 34 0 0 1 398 ${ground}`} />
        <path className="scn-rays" d="M364 104 V94 M330 116 L322 109 M398 116 L406 109 M316 142 H306 M412 142 H422" />
      </g>
      <g transform="translate(200 78) scale(0.6)" opacity={0.55}>
        <PumpjackParts delay={1.3} />
      </g>
      <g transform="translate(24 30)">
        <PumpjackParts />
      </g>
      {FIELD.map(([x, size, delay]) => (
        <g key={x} transform={`translate(${x} ${ground}) scale(${size})`}>
          <CornParts delay={delay} />
        </g>
      ))}
      <line x1={4} y1={ground} x2={716} y2={ground} stroke="var(--rule)" strokeWidth={2} strokeLinecap="round" />
    </svg>
  );
}

/** A closer crop of the same picture for phone screens: one pumpjack, the sun, four stalks. */
export function SceneCompact({ className }: { className?: string }) {
  const ground = 150;
  return (
    <svg {...SVG} viewBox="0 0 360 160" className={`scn text-ink ${className ?? ""}`}>
      <g stroke="var(--crude)" strokeWidth={2} strokeLinecap="round" fill="none">
        <path d={`M176 ${ground} A30 30 0 0 1 236 ${ground}`} />
        <path className="scn-rays" d="M206 110 V101 M177 121 L170 114 M235 121 L242 114" />
      </g>
      <g transform="translate(-14 30)">
        <PumpjackParts />
      </g>
      {FIELD.slice(0, 4).map(([, size, delay], i) => (
        <g key={i} transform={`translate(${262 + i * 26} ${ground}) scale(${size})`}>
          <CornParts delay={delay} />
        </g>
      ))}
      <line x1={4} y1={ground} x2={356} y2={ground} stroke="var(--rule)" strokeWidth={2} strokeLinecap="round" />
    </svg>
  );
}
