import { useId } from 'react'
import { CHALKY_THRESHOLD } from '@/lib/chalkiness'
import { cn } from '@/lib/utils'

const X = 1
const W = 46

/**
 * A rice kernel drawn as a gauge: the filled share is its chalky ratio (R_chalk, 0–1) and the tick marks the
 * chalky cut-off. Colour follows `currentColor`. Decorative, so it is hidden from screen readers.
 */
export function KernelGlyph({ r, threshold = CHALKY_THRESHOLD, className }: { r: number; threshold?: number; className?: string }) {
  const clip = `kernel-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const fill = Math.min(1, Math.max(0, r))
  return (
    <svg viewBox="0 0 48 18" className={cn('h-[18px] w-12 shrink-0', className)} aria-hidden focusable="false">
      <defs>
        <clipPath id={clip}>
          <rect x={X} y={3} width={W} height={12} rx={6} />
        </clipPath>
      </defs>
      <rect x={X} y={3} width={W} height={12} rx={6} fill="currentColor" opacity={0.18} />
      <rect x={X} y={3} width={W * fill} height={12} fill="currentColor" clipPath={`url(#${clip})`} />
      <rect x={X + 0.5} y={3.5} width={W - 1} height={11} rx={5.5} fill="none" stroke="currentColor" strokeOpacity={0.55} />
      <line x1={X + W * threshold} x2={X + W * threshold} y1={0.5} y2={17.5} stroke="currentColor" strokeOpacity={0.7} />
    </svg>
  )
}
