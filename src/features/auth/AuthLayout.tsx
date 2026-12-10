import { useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Check, Eye, EyeOff } from 'lucide-react'
import { BotanicalPattern } from '@/components/illustrations'
import { Card, Input } from '@/components/ui/primitives'
import { PublicHeader } from '@/features/landing/PublicLayout'
import { cn } from '@/lib/utils'

/**
 * Auth pages share the public site's look: the forest header, the landing hero's sand + botanical backdrop,
 * a serif intro on the left (desktop only) and the form on a standard card.
 * Without `intro` the card is centred (account status, callback).
 */
export function AuthLayout({ children, intro, tabs = false, corner }: { children: ReactNode; intro?: ReactNode; tabs?: boolean; corner?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <PublicHeader themeToggle />
      <section className="relative flex flex-1 items-center overflow-hidden bg-[#efe9d8] dark:bg-[#1a261f]">
        <BotanicalPattern className="absolute inset-0 h-full w-full text-[#a9b48a] opacity-60 dark:text-[#3a5040]" />
        <div
          className={cn(
            'relative mx-auto grid w-full max-w-7xl items-center gap-12 px-4 py-8 sm:px-6 sm:py-14',
            intro ? 'lg:grid-cols-[1fr_minmax(0,28rem)] lg:gap-16' : 'justify-items-center',
          )}
        >
          {intro && <div className="anim-hero-in hidden max-w-xl lg:block">{intro}</div>}
          <div className="w-full max-w-md justify-self-center lg:justify-self-end" style={{ viewTransitionName: 'auth-card' }}>
            <Card className="p-5 shadow-[0_30px_60px_-24px_rgba(20,35,26,0.35)] sm:p-7">
              {tabs && <AuthTabs />}
              {children}
            </Card>
          </div>
        </div>
      </section>
      {/* Outside the card, so `fixed` is relative to the viewport. */}
      {corner}
    </div>
  )
}

const tab = 'flex h-9 flex-1 items-center justify-center rounded-md text-[11px] font-semibold tracking-[0.08em] uppercase transition-colors'

/** Sign in / Sign up switch at the top of the card. */
function AuthTabs() {
  return (
    <nav className="mb-6 flex gap-1 rounded-lg bg-muted p-1" aria-label="Account">
      {(
        [
          ['/login', 'Sign in'],
          ['/register', 'Sign up'],
        ] as const
      ).map(([to, label]) => (
        <Link key={to} to={to} className={tab} activeProps={{ className: 'bg-surface text-fg shadow-sm' }} inactiveProps={{ className: 'text-fg-muted hover:text-fg' }}>
          {label}
        </Link>
      ))}
    </nav>
  )
}

/** Left column on desktop: same eyebrow + serif headline pairing as the landing hero. */
export function AuthIntro({ eyebrow, title, body, children }: { eyebrow: string; title: string; body: string; children?: ReactNode }) {
  return (
    <>
      <div className="eyebrow mb-4">{eyebrow}</div>
      <h2 className="font-serif text-5xl leading-[0.95] tracking-tight text-fg xl:text-6xl">{title}</h2>
      <p className="mt-5 max-w-md text-sm leading-relaxed text-fg-muted">{body}</p>
      {children && <div className="mt-8">{children}</div>}
    </>
  )
}

/** Forest panel for the intro column, like the landing page's stats band. */
export function IntroPanel({ children }: { children: ReactNode }) {
  return <div className="max-w-md rounded-2xl bg-forest-2 p-5 text-forest-fg shadow-[0_30px_60px_-20px_rgba(20,35,26,0.45)] sm:p-6">{children}</div>
}

export function AuthTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <>
      <h1 className="font-serif text-2xl leading-tight sm:text-3xl">{children}</h1>
      {sub && <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">{sub}</p>}
    </>
  )
}

export const inputClass = 'h-11'

/** Visible label + control + error next to it. The control should use `aria-describedby={`${id}-error`}`. */
export function Field({ id, label, aside, error, children }: { id: string; label: string; aside?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex min-h-6 items-center justify-between gap-2">
        <label htmlFor={id} className="text-[11px] font-semibold tracking-[0.08em] text-fg uppercase">
          {label}
        </label>
        {aside}
      </div>
      {children}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

/** Form-level notice or error, shown above the submit button. */
export function Notice({ children, tone = 'error' }: { children: ReactNode; tone?: 'error' | 'info' }) {
  return (
    <p role="alert" className={cn('rounded-lg border px-3 py-2 text-xs', tone === 'error' ? 'border-danger/40 bg-danger/5 text-danger' : 'border-info/40 bg-info/10 text-fg')}>
      {children}
    </p>
  )
}

const STAGES = [
  ['Request', 'Sign up with your name and email.'],
  ['Confirm email', 'Open the link we send you.'],
  ['Admin approves', 'An administrator assigns your role.'],
] as const

/** Where a new account is: 1 request, 2 confirm email, 3 approval. `dark` for the forest intro panel. */
export function Track({ stage, dark = false }: { stage: 1 | 2 | 3; dark?: boolean }) {
  return (
    <ol className="space-y-3" aria-label="Account steps">
      {STAGES.map(([label, hint], i) => {
        const n = i + 1
        const done = n < stage
        const current = n === stage
        return (
          <li key={label} aria-current={current ? 'step' : undefined} className="flex items-start gap-3">
            <span
              className={cn(
                'flex size-7 shrink-0 items-center justify-center rounded-full border font-serif text-sm',
                done || current ? 'border-gold bg-gold text-forest' : dark ? 'border-forest-fg/30 text-forest-fg/70' : 'border-border text-fg-muted',
              )}
            >
              {done ? <Check className="size-3.5" aria-label="Done" /> : n}
            </span>
            <span className="min-w-0 pt-0.5">
              <span className={cn('block text-sm font-medium', !(done || current) && (dark ? 'text-forest-fg/70' : 'text-fg-muted'))}>{label}</span>
              <span className={cn('block text-xs', dark ? 'text-forest-fg/65' : 'text-fg-muted')}>{hint}</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}

export function GoogleButton({ onClick, label = 'Continue with Google' }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-border bg-surface text-sm font-medium transition-colors hover:bg-surface-2"
    >
      <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
        <path fill="#4285F4" d="M22.6 12.2c0-.7-.1-1.4-.2-2.1H12v4h6c-.3 1.4-1.1 2.6-2.3 3.4v2.8h3.7c2.1-2 3.2-4.9 3.2-8.1z" />
        <path fill="#34A853" d="M12 23c3.1 0 5.7-1 7.6-2.8l-3.7-2.8c-1 .7-2.3 1.1-3.9 1.1-3 0-5.5-2-6.4-4.7H1.8v2.9C3.7 20.5 7.6 23 12 23z" />
        <path fill="#FBBC05" d="M5.6 13.8c-.2-.7-.4-1.4-.4-2.2s.1-1.5.4-2.2V6.5H1.8C1 8 .6 9.7.6 11.6s.4 3.6 1.2 5.1l3.8-2.9z" />
        <path fill="#EA4335" d="M12 4.6c1.7 0 3.2.6 4.4 1.7l3.3-3.3C17.7 1.2 15.1.2 12 .2 7.6.2 3.7 2.7 1.8 6.5l3.8 2.9C6.5 6.6 9 4.6 12 4.6z" />
      </svg>
      {label}
    </button>
  )
}

export function OrDivider() {
  return (
    <div className="my-4 flex items-center gap-3 text-[10px] font-semibold tracking-[0.12em] text-fg-muted uppercase">
      <span className="h-px flex-1 bg-border" />
      or
      <span className="h-px flex-1 bg-border" />
    </div>
  )
}

export function PasswordInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <Input {...props} type={show ? 'text' : 'password'} className={cn(inputClass, 'pr-12', props.className)} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute top-0 right-0 flex size-11 items-center justify-center rounded-lg text-fg-muted hover:text-fg"
        aria-label={show ? 'Hide password' : 'Show password'}
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  )
}

export function Terms() {
  return (
    <p className="mt-4 text-[11px] text-fg-muted">
      By proceeding, you accept the{' '}
      <a href="#" className="underline">
        Terms
      </a>{' '}
      and{' '}
      <a href="#" className="underline">
        Privacy Policy
      </a>
      .
    </p>
  )
}
