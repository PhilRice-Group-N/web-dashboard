import { forwardRef, type HTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { AlertTriangle, ChevronDown, Inbox, RotateCw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { describeError } from '@/lib/errors'
import { Button } from './button'

export function Card({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-xl border border-border bg-surface shadow-[0_1px_2px_rgba(30,51,38,0.04)]', className)} {...p} />
}

export function CardHeader({ title, subtitle, actions, className }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5', className)}>
      <div className="min-w-0">
        <h3 className="font-serif text-lg leading-tight sm:text-xl">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-fg-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
    </div>
  )
}

type Tone = 'neutral' | 'green' | 'gold' | 'red' | 'blue' | 'dark' | 'outline'
const tones: Record<Tone, string> = {
  neutral: 'bg-muted text-fg border-transparent',
  green: 'bg-[color-mix(in_oklab,var(--primary)_14%,transparent)] text-primary border-[color-mix(in_oklab,var(--primary)_40%,transparent)]',
  gold: 'bg-[color-mix(in_oklab,var(--gold)_18%,transparent)] text-[color-mix(in_oklab,var(--gold)_60%,var(--fg))] border-[color-mix(in_oklab,var(--gold)_50%,transparent)]',
  red: 'bg-[color-mix(in_oklab,var(--danger)_12%,transparent)] text-danger border-[color-mix(in_oklab,var(--danger)_40%,transparent)]',
  blue: 'bg-[color-mix(in_oklab,var(--info)_14%,transparent)] text-info border-[color-mix(in_oklab,var(--info)_40%,transparent)]',
  dark: 'bg-primary text-primary-fg border-transparent',
  outline: 'bg-surface text-fg border-border',
}

export function Badge({ tone = 'neutral', className, dot, ...p }: HTMLAttributes<HTMLSpanElement> & { tone?: Tone; dot?: boolean }) {
  return (
    <span className={cn('inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium whitespace-nowrap [&_svg]:size-3', tones[tone], className)} {...p}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {p.children}
    </span>
  )
}

/** Toggleable pill used for filter chips / segmented choices. */
export function Chip({ active, className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'inline-flex h-7 items-center rounded-full border px-3 text-[11px] font-medium whitespace-nowrap transition-colors',
        active ? 'border-primary bg-primary text-primary-fg' : 'border-border bg-surface text-fg hover:bg-muted',
        className,
      )}
      {...p}
    />
  )
}

const fieldBase =
  'w-full rounded-lg border border-border bg-surface px-3 text-sm text-fg placeholder:text-fg-muted/80 transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return <input ref={ref} className={cn(fieldBase, 'h-10', className)} {...p} />
})

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...p }, ref) {
  return <textarea ref={ref} className={cn(fieldBase, 'min-h-28 py-2.5', className)} {...p} />
})

/** Native select — renders the OS picker on phones, which is the best mobile UX. */
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...p }, ref) {
  return (
    <div className={cn('relative', className)}>
      <select ref={ref} className={cn(fieldBase, 'h-10 appearance-none pr-9')} {...p}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-fg-muted" />
    </div>
  )
})

export function Label({ className, ...p }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn('mb-1.5 block text-xs font-medium text-fg', className)} {...p} />
}

export function FieldError({ children }: { children?: ReactNode }) {
  if (!children) return null
  return <p className="mt-1.5 text-xs text-danger">{children}</p>
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-muted', className)} />
}

export function Progress({ value, color = 'var(--primary)', className, marker }: { value: number; color?: string; className?: string; marker?: number }) {
  return (
    <div className={cn('relative h-1.5 w-full overflow-hidden rounded-full bg-muted', className)}>
      <div className="h-full rounded-full transition-[width]" style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: color }} />
      {marker != null && <div className="absolute top-0 h-full w-px bg-fg/40" style={{ left: `${Math.min(100, marker)}%` }} />}
    </div>
  )
}

export function Kpi({
  label,
  value,
  hint,
  children,
  className,
  valueClassName,
}: {
  label: string
  value?: ReactNode
  hint?: ReactNode
  children?: ReactNode
  className?: string
  valueClassName?: string
}) {
  return (
    <Card className={cn('p-4', className)}>
      <div className="eyebrow">{label}</div>
      {value != null && <div className={cn('mt-1.5 font-serif text-2xl leading-none sm:text-3xl', valueClassName)}>{value}</div>}
      {children}
      {hint && <div className="mt-2 text-xs text-fg-muted">{hint}</div>}
    </Card>
  )
}

/** Page summary: one lead figure set large, the supporting figures as a ledger beside it (Results, Analytics). */
export function SummaryBand({ label, value, note, columns = 3, children }: { label: string; value: ReactNode; note?: ReactNode; columns?: 3 | 4; children: ReactNode }) {
  return (
    <section aria-label="Summary" className="grid gap-6 border-b border-border pb-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:items-end lg:gap-10">
      <div>
        <p className="text-sm text-fg-muted">{label}</p>
        <p className="mt-1 font-serif text-6xl leading-none tracking-tight sm:text-7xl">{value}</p>
        <p className="mt-2 min-h-5 text-sm text-fg-muted">{note}</p>
      </div>
      <dl
        className={cn(
          'grid grid-cols-1 gap-4',
          columns === 4
            ? 'sm:grid-cols-2 xl:grid-cols-4 xl:gap-0 xl:divide-x xl:divide-border [&>div]:sm:px-0 [&>div]:xl:px-4 [&>div]:xl:first:pl-0 [&>div]:xl:last:pr-0'
            : 'sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-border',
        )}
      >
        {children}
      </dl>
    </section>
  )
}

/** One entry in a SummaryBand ledger. */
export function Figure({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 sm:block sm:px-6 sm:first:pl-0 sm:last:pr-0">
      <dt className="text-sm text-fg-muted">{label}</dt>
      <dd className="min-w-0 text-right sm:mt-1 sm:text-left">
        <span className="font-serif text-3xl leading-none tabular-nums">{value}</span>
        {note && <span className="mt-1 block text-xs text-fg-muted">{note}</span>}
      </dd>
    </div>
  )
}

export function EmptyState({ title, body, icon, className }: { title: string; body?: string; icon?: ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-lg bg-surface-2 p-6 text-center', className)}>
      <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-surface text-primary">{icon ?? <Inbox className="size-5" />}</div>
      <p className="text-sm font-semibold">{title}</p>
      {body && <p className="mt-1 text-xs text-fg-muted">{body}</p>}
    </div>
  )
}

export function ErrorState({ title, body, onRetry, className }: { title: string; body?: string; onRetry?: () => void; className?: string }) {
  return (
    <div className={cn('rounded-lg border border-danger/40 bg-[color-mix(in_oklab,var(--danger)_6%,var(--surface))] p-5', className)}>
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" />
        <div>
          <p className="text-sm font-semibold">{title}</p>
          {body && <p className="mt-1 text-xs text-fg-muted">{body}</p>}
          {onRetry && (
            <Button size="sm" variant="danger" className="mt-3" onClick={onRetry}>
              <RotateCw /> Retry
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

/** ErrorState for a failed query: picks wording from the error (offline, 403, 404, 503…) and shows the request id. */
export function QueryError({ error, what, onRetry, className }: { error: unknown; what?: string; onRetry?: () => void; className?: string }) {
  const info = describeError(error, what)
  return (
    <ErrorState
      className={className}
      title={info.title}
      body={info.requestId ? `${info.body} (Request ID: ${info.requestId})` : info.body}
      onRetry={info.retryable ? onRetry : undefined}
    />
  )
}

export function Tabs<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div role="tablist" className={cn('scrollbar-none flex gap-1 overflow-x-auto', className)}>
      {items.map((it) => (
        <button
          key={it.value}
          role="tab"
          type="button"
          aria-selected={value === it.value}
          onClick={() => onChange(it.value)}
          className={cn(
            'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors',
            value === it.value ? 'bg-surface text-fg shadow-sm ring-1 ring-border' : 'text-fg-muted hover:text-fg',
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  )
}
