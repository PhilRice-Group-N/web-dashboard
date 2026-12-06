import { useEffect, useState, type CSSProperties } from 'react'
import type { Kernel } from '@/api/types'
import { ChalkPct, GradeBadge, LABEL_COLOR } from '@/components/grade'
import { CHALKY_THRESHOLD, kernelLabel } from '@/lib/chalkiness'
import { DEMO_KERNELS, DEMO_SAMPLE, DEMO_WHOLE, useReducedMotion } from '../hooks'

/** Timeline (ms) — one loop of the demo. */
const T = { drop: 200, dropStagger: 70, scan: 2500, scanDur: 1600, result: 4300, loop: 7500 }

const fill = (k: Kernel) => (k.cls === 'discolored' ? '#c9a36a' : k.cls === 'red' ? '#b46a55' : k.cls === 'paddy' ? '#b8955a' : k.cls === 'foreign' ? '#6b5a48' : '#ddd6c3')

/**
 * Hero visual: an animated "scan" of a real-looking sample — grains drop onto the tray, a scanner line sweeps,
 * kernel outlines pop in (labelled with R_chalk for chalky kernels) as the line passes, then the chalkiness result resolves. Loops; static when reduced motion is on.
 */
export function LiveScanHero() {
  const reduce = useReducedMotion()
  const [cycle, setCycle] = useState(0)
  useEffect(() => {
    if (reduce) return
    const id = setInterval(() => setCycle((c) => c + 1), T.loop)
    return () => clearInterval(id)
  }, [reduce])

  const s = DEMO_SAMPLE
  const anim = (name: string, dur: number, delay: number, easing = 'var(--ease-out)'): CSSProperties | undefined =>
    reduce ? undefined : { animation: `${name} ${dur}ms ${easing} ${delay}ms both` }

  return (
    <div className="relative rounded-2xl bg-forest p-2.5 shadow-[0_30px_60px_-20px_rgba(20,35,26,0.55)] sm:p-3" aria-label="Animated demo of a rice sample being graded" role="img">
      {/* device chrome */}
      <div className="flex items-center justify-between px-2 pt-1 pb-2.5 text-[10px] font-medium tracking-wide text-forest-fg/75 uppercase">
        <span className="flex items-center gap-2">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#8fc46a] opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-[#8fc46a]" />
          </span>
          Edge device · live capture
        </span>
        <span className="font-mono normal-case">{DEMO_KERNELS.length} kernels · pair 1</span>
      </div>

      <div key={cycle} className="relative overflow-hidden rounded-xl">
        <svg viewBox="0 80 1000 840" className="block aspect-[25/21] w-full" aria-hidden>
          <defs>
            <radialGradient id="hero-tray" cx="50%" cy="50%" r="70%">
              <stop offset="55%" stopColor="#20231f" />
              <stop offset="100%" stopColor="#0b0c0b" />
            </radialGradient>
            <linearGradient id="hero-scan" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#8fc46a" stopOpacity="0" />
              <stop offset="0.85" stopColor="#8fc46a" stopOpacity="0.28" />
              <stop offset="1" stopColor="#c7f09a" stopOpacity="0.95" />
            </linearGradient>
          </defs>
          <rect y="80" width="1000" height="840" fill="url(#hero-tray)" />
          {/* faint measurement grid */}
          <g stroke="#ffffff" strokeOpacity="0.04">
            {Array.from({ length: 9 }, (_, i) => (
              <line key={`v${i}`} x1={(i + 1) * 100} x2={(i + 1) * 100} y1={80} y2={920} />
            ))}
            {Array.from({ length: 8 }, (_, i) => (
              <line key={`h${i}`} y1={180 + i * 100} y2={180 + i * 100} x1={0} x2={1000} />
            ))}
          </g>

          {/* grains */}
          {DEMO_KERNELS.map((k, i) => {
            const cx = (k.x + k.w / 2) * 1000
            const cy = (k.y + k.h / 2) * 1000
            const len = Math.max(k.w, k.h) * 920
            const wid = Math.min(k.w, k.h) * 550
            const rot = k.h > k.w ? 90 + k.angle * 0.2 : k.angle * 0.2
            const core = Math.sqrt(k.r_chalk ?? 0)
            return (
              <g key={k.kernel} transform={`rotate(${rot} ${cx} ${cy})`}>
                <g className="svg-anim" style={anim('gv-grain-drop', 520, T.drop + i * T.dropStagger)}>
                  <rect x={cx - len / 2} y={cy - wid / 2} width={len} height={wid} rx={wid / 2} fill={fill(k)} />
                  {(k.r_chalk ?? 0) > 0.04 && (
                    <ellipse cx={cx} cy={cy} rx={(len / 2) * core * 0.95} ry={(wid / 2) * core * 0.95} fill="#fff" opacity={0.25 + (k.r_chalk ?? 0) * 0.6} />
                  )}
                </g>
              </g>
            )
          })}

          {/* scanner sweep */}
          {!reduce && (
            <g style={anim('gv-scan-sweep', T.scanDur, T.scan, 'linear')}>
              <rect x="0" y="-40" width="1000" height="120" fill="url(#hero-scan)" />
              <rect x="0" y="78" width="1000" height="3" fill="#c7f09a" />
            </g>
          )}

          {/* bounding boxes appear as the line passes */}
          {DEMO_KERNELS.map((k) => {
            const label = kernelLabel(k, DEMO_WHOLE)
            const color = LABEL_COLOR[label]
            return (
              <g key={`b${k.kernel}`} className="svg-anim" style={anim('gv-box-in', 260, T.scan + ((k.y * 1000 - 80) / 840) * T.scanDur)}>
                <rect x={k.x * 1000} y={k.y * 1000} width={k.w * 1000} height={k.h * 1000} fill="none" stroke={color} strokeWidth={3} rx={3} />
                <text x={k.x * 1000} y={k.y * 1000 - 8} fill={color} fontSize="20" fontWeight="600" fontFamily="Inter, sans-serif">
                  {label === 'chalky' ? `R ${k.r_chalk!.toFixed(2)}` : label}
                </text>
              </g>
            )
          })}
        </svg>

        {/* status pill: "Detecting…" → "Graded" */}
        <div className="absolute top-3 right-3 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-semibold tracking-wide text-white uppercase backdrop-blur">
          {reduce ? (
            'Measured'
          ) : (
            <span className="relative block">
              <span className="block" style={{ animation: `gv-fade-out 200ms ease ${T.result}ms both` }}>
                Segmenting kernels…
              </span>
              <span className="absolute inset-0 text-right text-[#c7f09a]" style={anim('gv-fade-in', 300, T.result)}>
                Measured
              </span>
            </span>
          )}
        </div>

        {/* result card */}
        {s.chalk && (
          <div
            className="absolute right-3 bottom-3 left-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-border bg-surface/95 p-3 shadow-xl backdrop-blur sm:right-auto sm:max-w-[90%]"
            style={anim('gv-rise', 450, T.result)}
          >
            <div className="leading-none">
              <ChalkPct pct={s.chalk.count_chalky_pct} className="font-serif text-3xl font-normal" />
              <div className="mt-1 text-[10px] text-fg-muted">chalky kernels</div>
            </div>
            <div className="min-w-0 text-[11px] leading-snug text-fg">
              <div className="font-semibold">
                Mean R_chalk {s.chalk.mean_r_chalk.toFixed(3)} · cut-off {CHALKY_THRESHOLD.toFixed(2)}
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-fg-muted">
                {s.grade && <GradeBadge grade={s.grade} est short />}
                {s.chalk.chalky_count} of {s.chalk.kernel_count} kernels
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
