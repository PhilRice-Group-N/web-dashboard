import { useId, useState } from 'react'
import { CHALKY_THRESHOLD, SWEEP_MAX, SWEEP_MIN, SWEEP_STEP, isBorderline } from '@/lib/chalkiness'
import { cn } from '@/lib/utils'

/** Twelve example kernels, spread so that half of them sit in the borderline band. Illustrative, not measured. */
const KERNELS = [0.06, 0.17, 0.29, 0.41, 0.45, 0.48, 0.52, 0.55, 0.59, 0.66, 0.78, 0.91]

/**
 * A kernel standing upright, with its chalky core drawn as a concentric ellipse scaled by √R_chalk,
 * so the white area really is R_chalk of the kernel's area.
 */
function Kernel({ r, chalky, clip }: { r: number; chalky: boolean; clip: string }) {
  const s = Math.sqrt(r)
  return (
    <svg viewBox="0 0 40 84" className="h-20 w-auto sm:h-24" aria-hidden>
      <defs>
        <clipPath id={clip}>
          <ellipse cx="20" cy="42" rx="14" ry="36" />
        </clipPath>
      </defs>
      <ellipse cx="20" cy="42" rx="14" ry="36" className="fill-forest-fg/15" />
      <ellipse cx="20" cy="42" rx={14 * s} ry={36 * s} clipPath={`url(#${clip})`} className="fill-forest-fg/90" />
      <ellipse cx="20" cy="42" rx="15.5" ry="37.5" fill="none" strokeWidth="2" className={chalky ? 'stroke-gold' : 'stroke-transparent'} />
    </svg>
  )
}

/** Docs figure: move the chalky cut-off and watch which example kernels count. Uses the dashboard's own constants. */
export function RChalkFigure() {
  const [cut, setCut] = useState(CHALKY_THRESHOLD)
  const id = useId()
  const chalky = KERNELS.filter((r) => r >= cut).length
  const changed = KERNELS.filter((r) => r >= cut !== r >= CHALKY_THRESHOLD).length
  const pct = Math.round((chalky / KERNELS.length) * 100)
  const atDefault = Math.abs(cut - CHALKY_THRESHOLD) < 1e-9

  return (
    <figure className="rounded-2xl bg-forest-2 p-5 text-forest-fg sm:p-7">
      <ul className="grid grid-cols-6 justify-items-center gap-y-4 sm:grid-cols-12" aria-label="Example kernels">
        {KERNELS.map((r, i) => {
          const on = r >= cut
          return (
            <li key={r} className="flex flex-col items-center gap-1.5">
              <Kernel r={r} chalky={on} clip={`${id}-k${i}`} />
              <span className={cn('font-geist text-xs tabular-nums', isBorderline(r) ? 'text-forest-fg' : 'text-forest-fg/55')}>{r.toFixed(2)}</span>
              <span className="sr-only">{on ? 'counts as chalky' : 'not chalky'}</span>
            </li>
          )
        })}
      </ul>

      <div className="mt-6 border-t border-white/10 pt-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <label htmlFor={`${id}-cut`} className="text-sm text-forest-fg/80">
            Chalky cut-off
          </label>
          <output htmlFor={`${id}-cut`} className="font-serif text-3xl text-gold tabular-nums">
            {cut.toFixed(2)}
          </output>
        </div>
        <input
          id={`${id}-cut`}
          type="range"
          min={SWEEP_MIN}
          max={SWEEP_MAX}
          step={SWEEP_STEP}
          value={cut}
          onChange={(e) => setCut(+e.target.value)}
          className="mt-3 w-full accent-gold"
        />
        <div className="mt-1 flex justify-between text-xs text-forest-fg/55 tabular-nums">
          <span>{SWEEP_MIN.toFixed(2)}</span>
          <span>{SWEEP_MAX.toFixed(2)}</span>
        </div>

        <dl className="mt-5 grid grid-cols-3 gap-3 sm:gap-4" aria-live="polite">
          <div>
            <dt className="text-sm text-forest-fg/70">Chalky kernels</dt>
            <dd className="mt-0.5 font-serif text-xl tabular-nums sm:text-2xl">
              {chalky} of {KERNELS.length}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-forest-fg/70">Chalky share</dt>
            <dd className="mt-0.5 font-serif text-xl tabular-nums sm:text-2xl">{pct}%</dd>
          </div>
          <div>
            <dt className="text-sm text-forest-fg/70">Changed from {CHALKY_THRESHOLD.toFixed(2)}</dt>
            <dd className="mt-0.5 font-serif text-xl tabular-nums sm:text-2xl">{changed}</dd>
          </div>
        </dl>
      </div>

      <figcaption className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-forest-fg/70">
        <span>
          Gold outline: counts as chalky at this cut-off. The white core is drawn to scale, and the brighter numbers are borderline. Example kernels, not a measured sample.
        </span>
        {!atDefault && (
          <button
            type="button"
            onClick={() => setCut(CHALKY_THRESHOLD)}
            className="rounded-full border border-forest-fg/30 px-3 py-1 text-forest-fg hover:border-forest-fg/60 hover:bg-white/5"
          >
            Back to {CHALKY_THRESHOLD.toFixed(2)}
          </button>
        )}
      </figcaption>
    </figure>
  )
}
