import { AlertCircle, CheckCircle2, Clock, Droplet, Loader2, Pencil, Scissors, Sparkles, XCircle } from 'lucide-react'
import type { GrainLabel, ScanStatus } from '@/api/types'
import { GRADES, GRADE_COLOR, GRADE_LABEL, type Factor, type Grade } from '@/lib/grading'
import { cn } from '@/lib/utils'
import { Badge } from './ui/primitives'

export function GradeBadge({ grade, size = 'sm', className, short }: { grade: Grade; size?: 'sm' | 'lg'; className?: string; short?: boolean }) {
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
      {short ? GRADE_LABEL[grade].replace('Grade no. ', 'G') : GRADE_LABEL[grade]}
    </span>
  )
}

const STATUS: Record<ScanStatus, { label: string; tone: 'green' | 'gold' | 'red' | 'blue' | 'neutral'; icon?: React.ReactNode }> = {
  graded: { label: 'Graded', tone: 'green' },
  corrected: { label: 'Corrected', tone: 'gold', icon: <Pencil /> },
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
  brewers: <Sparkles />,
  discolored: <Droplet />,
  red: <XCircle />,
  clear: <CheckCircle2 />,
}

export function FactorChip({ factor }: { factor: Factor | GrainLabel }) {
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

export const LABEL_COLOR: Record<GrainLabel, string> = {
  clear: '#9ccf6a',
  broken: '#e0533f',
  chalky: '#e6b54a',
  brewers: '#c77dd6',
  discolored: '#d98b3a',
  red: '#e0533f',
}
