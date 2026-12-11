import { useEffect, useState, type CSSProperties } from 'react'
import { ChalkPct, GradeBadge, LABEL_COLOR } from '@/components/grade'
import { CHALKY_THRESHOLD, kernelLabel } from '@/lib/chalkiness'
import { useReducedMotion } from '../hooks'
import { DEMO_KERNELS, DEMO_SAMPLE, DEMO_WHOLE, SAMPLE_PHOTO, SAMPLE_SIZE } from '../sample'
import { labelY, Outline } from '../SamplePhoto'

/** Timeline (ms) — one loop of the demo. */
const T = { scan: 1200, scanDur: 1900, result: 3300, loop: 7500 }

/** The part of the photo shown (25:21, the grains sit inside it). */
const VIEW = { y: 70, h: 538 }

/**
 * Hero visual: an animated "scan" of the prototype's capture — a scanner line sweeps,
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
      <div className="flex items-center justify-between px-2 pt-1 pb-2.5 text-[11px] font-medium text-forest-fg/75">
        <span className="flex items-center gap-2">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#8fc46a] opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-[#8fc46a]" />
          </span>
          Prototype capture, illustrative results
        </span>
        <span className="font-mono normal-case">{DEMO_KERNELS.length} objects</span>
      </div>

      <div key={cycle} className="relative overflow-hidden rounded-xl">
        <svg viewBox={`0 ${VIEW.y} ${SAMPLE_SIZE} ${VIEW.h}`} className="block aspect-[25/21] w-full" aria-hidden>
          <defs>
            <linearGradient id="hero-scan" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#8fc46a" stopOpacity="0" />
              <stop offset="0.85" stopColor="#8fc46a" stopOpacity="0.28" />
              <stop offset="1" stopColor="#c7f09a" stopOpacity="0.95" />
            </linearGradient>
          </defs>
          <image href={SAMPLE_PHOTO} width={SAMPLE_SIZE} height={SAMPLE_SIZE} />

          {/* scanner sweep */}
          {!reduce && (
            <g style={anim('gv-scan-sweep', T.scanDur, T.scan, 'linear')}>
              <rect x="0" y="-20" width={SAMPLE_SIZE} height="78" fill="url(#hero-scan)" />
              <rect x="0" y="56" width={SAMPLE_SIZE} height="2" fill="#c7f09a" />
            </g>
          )}

          {/* outlines appear as the line passes */}
          {DEMO_KERNELS.map((k) => {
            const label = kernelLabel(k, DEMO_WHOLE)
            const color = LABEL_COLOR[label]
            return (
              <g key={k.kernel} className="svg-anim" style={anim('gv-box-in', 260, T.scan + ((k.cy - VIEW.y) / VIEW.h) * T.scanDur)}>
                <Outline k={k} color={color} />
                {label === 'chalky' && (
                  <text x={k.cx} y={labelY(k)} textAnchor="middle" fill={color} fontSize="14" fontWeight="600" fontFamily="Inter, sans-serif">
                    R {k.r_chalk!.toFixed(2)}
                  </text>
                )}
              </g>
            )
          })}
        </svg>

        {/* status pill: "Detecting…" → "Graded" */}
        <div className="absolute top-3 right-3 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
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
