/** Decorative lightbox art for the auth pages: rice kernels on a backlit tray. */

/** One rice kernel, long axis horizontal, centred on 0,0 (about 70 × 24). */
const KERNEL = 'M-35 1C-33-8-18-12 2-12C22-12 35-6 35 0C35 7 20 12 0 12C-19 12-30 9-31 5C-34 4-35 3-35 1Z'

/** Small seeded PRNG (mulberry32), so the tray looks the same on every visit. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const rand = seeded(290)
// 8 × 5 jittered grid over a 1440 × 900 viewBox.
const KERNELS = Array.from({ length: 40 }, (_, i) => ({
  x: Math.round((i % 8) * 180 + 30 + rand() * 120),
  y: Math.round(Math.floor(i / 8) * 180 + 30 + rand() * 120),
  r: Math.round(rand() * 360),
  s: +(0.8 + rand() * 0.4).toFixed(2),
}))

export function KernelField() {
  return (
    <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
      {KERNELS.map((k, i) => (
        <path key={i} d={KERNEL} transform={`translate(${k.x} ${k.y}) rotate(${k.r}) scale(${k.s})`} fill="var(--kernel)" stroke="var(--kernel-edge)" strokeWidth={1} />
      ))}
    </svg>
  )
}

/** The one measured kernel: chalky core in gold, with a leader line to its readout. */
export function MeasuredKernel({ readout, className }: { readout: string; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 320 200" aria-hidden>
      <g transform="translate(120 128) rotate(-24) scale(3)">
        <path d={KERNEL} fill="var(--kernel)" stroke="var(--fg)" strokeWidth={0.4} />
        {/* 0.79 linear scale ≈ 0.62 of the kernel's area, matching the readout. */}
        <path d={KERNEL} transform="scale(0.79)" fill="var(--gold)" fillOpacity={0.55} />
      </g>
      <path className="lb-leader" d="M142 112L190 40H312" pathLength={1} fill="none" stroke="var(--fg)" strokeWidth={1} />
      <circle cx={142} cy={112} r={3} fill="var(--fg)" />
      <text x={312} y={30} textAnchor="end" className="fill-fg font-mono text-[12px]">
        {readout}
      </text>
    </svg>
  )
}
