import type { Detection } from '@/api/types'
import { rng } from '@/mocks/seed'
import { cn } from '@/lib/utils'
import { LABEL_COLOR } from './grade'

export type ImageMode = 'annotated' | 'raw' | 'ir' | 'annotatedIr'

/**
 * Placeholder for camera captures until the backend serves real images.
 * Draws the detected grains on a dark tray so bounding boxes line up exactly.
 */
export function GrainImage({
  detections,
  seed,
  mode = 'raw',
  selected,
  onSelect,
  className,
  light,
  viewBox = '0 0 1000 1000',
  preserveAspectRatio,
}: {
  viewBox?: string
  preserveAspectRatio?: string
  detections: Detection[]
  seed: number
  mode?: ImageMode
  selected?: number | null
  onSelect?: (grain: number) => void
  className?: string
  light?: boolean
}) {
  const r = rng(seed)
  const ir = mode === 'ir' || mode === 'annotatedIr'
  const annotated = mode === 'annotated' || mode === 'annotatedIr'
  const grainFill = (label: Detection['label']) => {
    if (ir) return label === 'chalky' ? '#f4f4f4' : '#a9a9a9'
    if (label === 'chalky') return '#f1ece0'
    if (label === 'discolored') return '#c9a36a'
    if (label === 'red') return '#b46a55'
    return '#ddd6c3'
  }
  const bg = light ? '#e9e4da' : ir ? '#161616' : '#20231f'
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
      {/* scattered dust */}
      {Array.from({ length: 14 }, (_, i) => (
        <circle key={i} cx={r() * 1000} cy={r() * 1000} r={1 + r() * 2} fill={light ? '#b8b0a0' : '#3b3f39'} />
      ))}
      {detections.map((d) => {
        const cx = (d.x + d.w / 2) * 1000
        const cy = (d.y + d.h / 2) * 1000
        const len = Math.max(d.w, d.h) * 1000 * 0.92
        const wid = Math.min(d.w, d.h) * 1000 * 0.55
        const rot = d.h > d.w ? 90 + d.angle * 0.2 : d.angle * 0.2
        return (
          <g key={d.grain} transform={`rotate(${rot} ${cx} ${cy})`}>
            <rect x={cx - len / 2} y={cy - wid / 2} width={len} height={wid} rx={wid / 2} fill={grainFill(d.label)} opacity={0.95} />
            {d.label === 'chalky' && !ir && <ellipse cx={cx} cy={cy} rx={len / 5} ry={wid / 3.2} fill="#ffffff" opacity={0.85} />}
          </g>
        )
      })}
      {annotated &&
        detections.map((d) => {
          const color = LABEL_COLOR[d.label]
          const isSel = selected === d.grain
          return (
            <g
              key={`b${d.grain}`}
              onClick={onSelect ? () => onSelect(d.grain) : undefined}
              className={onSelect ? 'cursor-pointer' : undefined}
              role={onSelect ? 'button' : undefined}
              aria-label={onSelect ? `Grain ${d.grain}: ${d.label}` : undefined}
            >
              <rect x={d.x * 1000} y={d.y * 1000} width={d.w * 1000} height={d.h * 1000} fill={isSel ? `${color}33` : 'transparent'} stroke={color} strokeWidth={isSel ? 5 : 3} />
              <text x={d.x * 1000} y={d.y * 1000 - 8} fill={color} fontSize="22" fontWeight="600" fontFamily="Inter, sans-serif">
                {d.label} {d.confidence.toFixed(2)}
              </text>
            </g>
          )
        })}
    </svg>
  )
}

/** Zoomed crop of a single grain. */
export function GrainCrop({ detection, seed }: { detection: Detection; seed: number }) {
  const cx = (detection.x + detection.w / 2) * 1000
  const cy = (detection.y + detection.h / 2) * 1000
  const size = Math.max(detection.w, detection.h) * 1000 * 1.5
  return <GrainImage detections={[detection]} seed={seed} mode="raw" viewBox={`${cx - size / 2} ${cy - size * 0.3} ${size} ${size * 0.6}`} preserveAspectRatio="xMidYMid slice" />
}
