import { AlertCircle, CheckCircle2, Clock, Droplet, Loader2, Scissors, XCircle } from 'lucide-react'
import type { ScanStatus } from '@/api/types'
import type { KernelLabel } from '@/lib/chalkiness'
import { GRADES, GRADE_COLOR, GRADE_LABEL, type Factor, type Grade } from '@/lib/grading'
import { cn } from '@/lib/utils'
import { Badge } from './ui/primitives'

/** `est` prefixes the label with "Est." — use it wherever a grade stands alone, since every grade here is an image-based estimate. */
export function GradeBadge({ grade, size = 'sm', className, short, est }: { grade: Grade; size?: 'sm' | 'lg'; className?: string; short?: boolean; est?: boolean }) {
  const c = GRADE_COLOR[grade]
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border font-medium whitespace-nowrap',
        size === 'lg' ? 'h-10 px-4 font-serif text-xl' : 'h-6 px-2.5 text-[11px]',
        className,
      )}
      style={{
        color: `color-mix(in oklab, ${c} 85%, var(--fg))`,
        background: `color-mix(in oklab, ${c} 14%, var(--surface))`,
        borderColor: `color-mix(in oklab, ${c} 55%, transparent)`,
      }}
    >
      {est && 'Est. '}
      {short ? GRADE_LABEL[grade].replace('Grade no. ', 'G') : GRADE_LABEL[grade]}
    </span>
  )
}

const STATUS: Record<ScanStatus, { label: string; tone: 'green' | 'gold' | 'red' | 'blue' | 'neutral'; icon?: React.ReactNode }> = {
  graded: { label: 'Graded', tone: 'green' },
  pending: { label: 'Pending', tone: 'gold' },
  processing: { label: 'Processing', tone: 'blue' },
  failed: { label: 'Failed', tone: 'red' },
}

export function StatusBadge({ status }: { status: ScanStatus }) {
  const s = STATUS[status]
  return (
    <Badge tone={s.tone} dot={!s.icon}>
      {s.icon}
      {s.label}
    </Badge>
  )
}

export function PendingGrade({ status }: { status: ScanStatus }) {
  if (status === 'pending')
    return (
      <Badge tone="neutral">
        <Clock /> Awaiting…
      </Badge>
    )
  if (status === 'processing')
    return (
      <Badge tone="neutral">
        <Loader2 className="animate-spin" /> Processing…
      </Badge>
    )
  return <span className="text-fg-muted">—</span>
}

const FACTOR_ICON: Record<Factor | 'clear', React.ReactNode> = {
  broken: <Scissors />,
  chalky: <AlertCircle />,
  discolored: <Droplet />,
  red: <XCircle />,
  clear: <CheckCircle2 />,
}

export function FactorChip({ factor }: { factor: Factor | 'clear' }) {
  return (
    <Badge tone="neutral" className="text-fg-muted">
      {FACTOR_ICON[factor]}
      {factor}
    </Badge>
  )
}

export function GradeLadder({ current, className }: { current?: Grade | null; className?: string }) {
  return (
    <div className={cn('flex flex-wrap gap-1.5', className)}>
      {GRADES.map((g) => (
        <GradeBadge key={g} grade={g} className={cn(current && current !== g && 'opacity-55', current === g && 'ring-2 ring-offset-1 ring-offset-surface')} />
      ))}
    </div>
  )
}

export const LABEL_COLOR: Record<KernelLabel, string> = {
  clear: '#9ccf6a',
  chalky: '#f08a4b',
  broken: '#6fb3e0',
  discolored: '#d9a03a',
  red: '#e0533f',
  paddy: '#c9b27a',
  foreign: '#b48ad6',
}

/** Chalky % shown as the headline number, coloured by band (< 5 %, 5–10 %, ≥ 10 %). */
export function ChalkPct({ pct, className }: { pct: number; className?: string }) {
  const tone = pct < 5 ? 'text-[var(--grade-2)]' : pct < 10 ? 'text-[color-mix(in_oklab,var(--gold)_80%,var(--fg))]' : 'text-danger'
  return <span className={cn('font-semibold tabular-nums', tone, className)}>{pct.toFixed(1)}%</span>
}
