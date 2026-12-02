import { useEffect, useState, type CSSProperties } from 'react'
import type { Detection } from '@/api/types'
import { GradeBadge, LABEL_COLOR } from '@/components/grade'
import { FACTOR_LABEL } from '@/lib/grading'
import { DEMO_SAMPLE, useReducedMotion } from '../hooks'

/** Timeline (ms) — one loop of the demo. */
const T = { drop: 200, dropStagger: 70, scan: 2500, scanDur: 1600, result: 4300, loop: 7500 }

const fill = (label: Detection['label']) => (label === 'chalky' ? '#f1ece0' : label === 'discolored' ? '#c9a36a' : label === 'red' ? '#b46a55' : '#ddd6c3')

/**
 * Hero visual: an animated "scan" of a real-looking sample — grains drop onto the tray, a scanner line sweeps,
 * bounding boxes pop in as the line passes each kernel, then the grade resolves. Loops; static when reduced motion is on.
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
  const flagged = s.detections.filter((d) => d.label !== 'clear').length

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
        <span className="font-mono normal-case">{s.totalGrains} kernels</span>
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
          {s.detections.map((d, i) => {
            const cx = (d.x + d.w / 2) * 1000
            const cy = (d.y + d.h / 2) * 1000
            const len = Math.max(d.w, d.h) * 920
            const wid = Math.min(d.w, d.h) * 550
            const rot = d.h > d.w ? 90 + d.angle * 0.2 : d.angle * 0.2
            return (
              <g key={d.grain} transform={`rotate(${rot} ${cx} ${cy})`}>
                <g className="svg-anim" style={anim('gv-grain-drop', 520, T.drop + i * T.dropStagger)}>
                  <rect x={cx - len / 2} y={cy - wid / 2} width={len} height={wid} rx={wid / 2} fill={fill(d.label)} />
                  {d.label === 'chalky' && <ellipse cx={cx} cy={cy} rx={len / 5} ry={wid / 3.2} fill="#fff" opacity={0.85} />}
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
          {s.detections.map((d) => {
            const color = LABEL_COLOR[d.label]
            return (
              <g key={`b${d.grain}`} className="svg-anim" style={anim('gv-box-in', 260, T.scan + ((d.y * 1000 - 80) / 840) * T.scanDur)}>
                <rect x={d.x * 1000} y={d.y * 1000} width={d.w * 1000} height={d.h * 1000} fill="none" stroke={color} strokeWidth={3} rx={3} />
                <text x={d.x * 1000} y={d.y * 1000 - 8} fill={color} fontSize="20" fontWeight="600" fontFamily="Inter, sans-serif">
                  {d.label} {d.confidence.toFixed(2)}
                </text>
              </g>
            )
          })}
        </svg>

        {/* status pill: "Detecting…" → "Graded" */}
        <div className="absolute top-3 right-3 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-semibold tracking-wide text-white uppercase backdrop-blur">
          {reduce ? (
            'Graded'
          ) : (
            <span className="relative block">
              <span className="block" style={{ animation: `gv-fade-out 200ms ease ${T.result}ms both` }}>
                Detecting kernels…
              </span>
              <span className="absolute inset-0 text-right text-[#c7f09a]" style={anim('gv-fade-in', 300, T.result)}>
                Graded
              </span>
            </span>
          )}
        </div>

        {/* result card */}
        {s.grade && (
          <div
            className="absolute right-3 bottom-3 left-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border bg-surface/95 p-3 shadow-xl backdrop-blur sm:right-auto sm:max-w-[85%]"
            style={anim('gv-rise', 450, T.result)}
          >
            <GradeBadge grade={s.grade} size="lg" />
            <div className="min-w-0 text-[11px] leading-snug text-fg">
              <div className="font-semibold">PNS/BAFS 290:2025</div>
              <div className="text-fg-muted">
                {s.limitingFactor ? `Limited by ${FACTOR_LABEL[s.limitingFactor].toLowerCase()}` : 'All factors within Premium'} · {flagged} flagged of {s.totalGrains}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
