/** Calm hills-and-trees illustration for the Today hero. Colours follow the theme tokens. */
export function Landscape({ className }: { className?: string }) {
  const tree = (x: number, y: number, s: number, o: number) => (
    <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${s})`} opacity={o}>
      <rect x={-1.5} y={0} width={3} height={14} rx={1.5} style={{ fill: "var(--ink-2)" }} opacity={0.35} />
      <path d="M0 -34 C 10 -22, 14 -8, 0 2 C -14 -8, -10 -22, 0 -34 Z" style={{ fill: "var(--accent)" }} />
    </g>
  );
  return (
    <svg viewBox="0 0 640 260" preserveAspectRatio="xMaxYMax slice" className={className} aria-hidden>
      <defs>
        <linearGradient id="dm-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--mint)" }} stopOpacity={0.15} />
          <stop offset="1" style={{ stopColor: "var(--mint)" }} stopOpacity={0.9} />
        </linearGradient>
      </defs>
      <rect width="640" height="260" fill="url(#dm-sky)" />
      <circle cx="470" cy="70" r="26" style={{ fill: "var(--surface)" }} opacity={0.9} />
      <g style={{ stroke: "var(--ink-2)" }} strokeWidth={1.6} fill="none" strokeLinecap="round" opacity={0.45}>
        <path d="M380 52 q6 -6 12 0 q6 -6 12 0" />
        <path d="M414 70 q4 -4 8 0 q4 -4 8 0" />
        <path d="M548 44 q5 -5 10 0 q5 -5 10 0" />
      </g>
      <path d="M0 190 C 120 140, 220 150, 330 170 S 540 120, 640 150 V260 H0Z" style={{ fill: "var(--accent)" }} opacity={0.18} />
      <path d="M0 222 C 120 214, 220 200, 320 186 S 450 160, 520 185 S 610 190, 640 180 V260 H0Z" style={{ fill: "var(--accent)" }} opacity={0.28} />
      <path d="M0 230 C 140 200, 320 205, 460 225 S 600 220, 640 215 V260 H0Z" style={{ fill: "var(--accent)" }} opacity={0.42} />
      {[tree(360, 178, 1.1, 0.55), tree(384, 182, 0.8, 0.5), tree(520, 168, 1.3, 0.6), tree(548, 176, 0.9, 0.55), tree(598, 170, 1.15, 0.6), tree(448, 206, 1.4, 0.8), tree(476, 212, 1, 0.75)]}
    </svg>
  );
}
