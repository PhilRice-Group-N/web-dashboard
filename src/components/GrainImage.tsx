import type { Kernel } from '@/api/types'
import { rng } from '@/mocks/seed'
import { CHALKY_THRESHOLD, isBorderline, kernelLabel, rChalkColor, wholeKernelLength } from '@/lib/chalkiness'
import { cn } from '@/lib/utils'
import { LABEL_COLOR } from './grade'

/**
 * - rgb: visible-light frame
 * - nir: 850 nm frame (chalky tissue scatters NIR and reads brighter)
 * - outlines: grain masks outlined and labelled with class / R_chalk
 * - chalky: NIR frame with each kernel's chalky region filled, coloured by R_chalk; borderline kernels dashed
 */
export type ImageMode = 'rgb' | 'nir' | 'outlines' | 'chalky'

/**
 * Placeholder for camera captures until the backend serves real images and masks.
 * Draws the kernels of one image pair on a dark tray so outlines line up exactly.
 */
export function GrainImage({
  kernels,
  seed,
  mode = 'rgb',
  threshold = CHALKY_THRESHOLD,
  wholeLength,
  selected,
  onSelect,
  className,
  light,
  bare,
  viewBox = '0 0 1000 1000',
  preserveAspectRatio,
}: {
  kernels: Kernel[]
  seed: number
  mode?: ImageMode
  /** R_chalk cut-off used for chalky labels and fills */
  threshold?: number
  /** Whole-kernel reference length for the broken estimate; defaults to these kernels' own */
  wholeLength?: number
  selected?: number | null
  onSelect?: (kernel: number) => void
  className?: string
  light?: boolean
  /** Hide text labels (for crops and thumbnails) */
  bare?: boolean
  viewBox?: string
  preserveAspectRatio?: string
}) {
  const r = rng(seed)
  const nir = mode === 'nir' || mode === 'chalky'
  const whole = wholeLength ?? wholeKernelLength(kernels)
  const fill = (k: Kernel) => {
    if (nir) return k.cls === 'foreign' ? '#5a5a5a' : k.cls === 'paddy' ? '#8c8c8c' : '#a9a9a9'
    if (k.cls === 'discolored') return '#c9a36a'
    if (k.cls === 'red') return '#b46a55'
    if (k.cls === 'paddy') return '#b8955a'
    if (k.cls === 'foreign') return '#6b5a48'
    return '#ddd6c3'
  }
  const bg = light ? '#e9e4da' : nir ? '#161616' : '#20231f'
  return (
    <svg viewBox={viewBox} preserveAspectRatio={preserveAspectRatio} className={cn('block h-full w-full', className)} role="img" aria-label="Rice sample capture">
      <defs>
        <radialGradient id={`vig-${seed}`} cx="50%" cy="50%" r="70%">
          <stop offset="60%" stopColor={bg} />
          <stop offset="100%" stopColor={light ? '#cfc8b8' : '#0b0c0b'} />
        </radialGradient>
        <filter id={`noise-${seed}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={seed % 100} />
          <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.06 0" />
        </filter>
      </defs>
      <rect width="1000" height="1000" fill={`url(#vig-${seed})`} />
      <rect width="1000" height="1000" filter={`url(#noise-${seed})`} />
      {Array.from({ length: 14 }, (_, i) => (
        <circle key={i} cx={r() * 1000} cy={r() * 1000} r={1 + r() * 2} fill={light ? '#b8b0a0' : '#3b3f39'} />
      ))}
      {kernels.map((k) => {
        const g = geometry(k)
        const rc = k.r_chalk ?? 0
        // Chalky region: an opaque core whose area share is R_chalk.
        const core = Math.sqrt(rc)
        const isSel = selected === k.kernel
        const label = kernelLabel(k, whole, threshold)
        const color = mode === 'chalky' ? rChalkColor(k.r_chalk) : LABEL_COLOR[label]
        return (
          <g
            key={k.kernel}
            onClick={onSelect ? () => onSelect(k.kernel) : undefined}
            className={onSelect ? 'cursor-pointer' : undefined}
            role={onSelect ? 'button' : undefined}
            aria-label={onSelect ? `Kernel ${k.kernel}: ${label}${k.r_chalk != null ? `, R_chalk ${k.r_chalk.toFixed(2)}` : ''}` : undefined}
          >
            <g transform={`rotate(${g.rot} ${g.cx} ${g.cy})`}>
              <rect x={g.cx - g.len / 2} y={g.cy - g.wid / 2} width={g.len} height={g.wid} rx={g.wid / 2} fill={fill(k)} opacity={mode === 'chalky' ? 0.55 : 0.95} />
              {rc > 0.04 && mode !== 'outlines' && (
                <ellipse
                  cx={g.cx}
                  cy={g.cy}
                  rx={(g.len / 2) * core * 0.95}
                  ry={(g.wid / 2) * core * 0.95}
                  fill={mode === 'chalky' ? rChalkColor(k.r_chalk) : nir ? '#f6f6f6' : '#ffffff'}
                  opacity={mode === 'chalky' ? 0.9 : nir ? 0.35 + rc * 0.6 : 0.25 + rc * 0.6}
                />
              )}
              {(mode === 'outlines' || mode === 'chalky' || isSel) && (
                <rect
                  x={g.cx - g.len / 2 - 4}
                  y={g.cy - g.wid / 2 - 4}
                  width={g.len + 8}
                  height={g.wid + 8}
                  rx={g.wid / 2 + 4}
                  fill={isSel ? `${color}33` : 'none'}
                  stroke={isSel ? '#ffffff' : color}
                  strokeWidth={isSel ? 5 : 3}
                  strokeDasharray={mode === 'chalky' && isBorderline(k.r_chalk) ? '8 6' : undefined}
                />
              )}
            </g>
            {mode === 'outlines' && !bare && (
              <text x={g.cx} y={g.cy - g.half - 10} textAnchor="middle" fill={color} fontSize="21" fontWeight="600" fontFamily="Inter, sans-serif">
                {label}
                {k.r_chalk != null && label !== 'clear' && label !== 'broken' ? ` ${k.r_chalk.toFixed(2)}` : ''}
              </text>
            )}
            {mode === 'chalky' && !bare && k.r_chalk != null && k.r_chalk >= 0.3 && (
              <text x={g.cx} y={g.cy - g.half - 10} textAnchor="middle" fill={color} fontSize="21" fontWeight="600" fontFamily="Inter, sans-serif">
                {k.r_chalk.toFixed(2)}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

function geometry(k: Kernel) {
  const cx = (k.x + k.w / 2) * 1000
  const cy = (k.y + k.h / 2) * 1000
  const len = Math.max(k.w, k.h) * 1000 * 0.92
  const wid = Math.min(k.w, k.h) * 1000 * 0.55
  const vertical = k.h > k.w
  const rot = vertical ? 90 + k.angle * 0.2 : k.angle * 0.2
  return { cx, cy, len, wid, rot, half: vertical ? len / 2 : wid / 2 + 6 }
}

/** Zoomed crop of a single kernel. */
export function GrainCrop({ kernel, seed, mode = 'rgb', wholeLength }: { kernel: Kernel; seed: number; mode?: ImageMode; wholeLength?: number }) {
  const cx = (kernel.x + kernel.w / 2) * 1000
  const cy = (kernel.y + kernel.h / 2) * 1000
  const size = Math.max(kernel.w, kernel.h) * 1000 * 1.5
  return (
    <GrainImage
      kernels={[kernel]}
      seed={seed}
      mode={mode}
      wholeLength={wholeLength}
      bare
      viewBox={`${cx - size / 2} ${cy - size * 0.3} ${size} ${size * 0.6}`}
      preserveAspectRatio="xMidYMid slice"
    />
  )
}
