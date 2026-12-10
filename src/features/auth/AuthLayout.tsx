import { useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, Eye, EyeOff } from 'lucide-react'
import { Logo } from '@/components/layout/Logo'
import { Input } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'

export function AuthLayout({ aside, children }: { aside: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-bg lg:grid lg:grid-cols-2">
      {/* Named for view transitions: the panel stays anchored between login/register while the card cross-fades. */}
      <aside className="relative overflow-hidden bg-forest-2 text-forest-fg" style={{ viewTransitionName: 'auth-aside' }}>
        <div className="h-full p-6 sm:p-10 lg:p-14">
          {/* Same max width as the form card, so both halves look even. */}
          <div className="mx-auto flex h-full w-full max-w-lg flex-col gap-6">{aside}</div>
        </div>
      </aside>
      <main className="flex flex-1 items-start justify-center px-4 py-8 sm:items-center sm:py-12">
        <div className="w-full max-w-md lg:max-w-lg" style={{ viewTransitionName: 'auth-card' }}>
          <Link
            to="/"
            className="mb-4 inline-flex size-8 items-center justify-center rounded-md border border-border bg-surface text-fg-muted hover:text-fg"
            aria-label="Back to home"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <div className="rounded-xl border border-border bg-surface p-6 shadow-[0_10px_30px_rgba(30,51,38,0.08)] sm:p-7">{children}</div>
        </div>
      </main>
    </div>
  )
}

export function AuthBrand({ right }: { right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <Logo />
      {right && <span className="text-[11px] text-forest-fg/70">{right}</span>}
    </div>
  )
}

export function GoogleButton({ onClick, label = 'Sign in with Google' }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-gold/60 bg-[color-mix(in_oklab,var(--gold)_8%,var(--surface))] text-xs font-semibold hover:bg-[color-mix(in_oklab,var(--gold)_16%,var(--surface))]"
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
    <div className="my-4 flex items-center gap-3 text-[11px] text-fg-muted">
      <span className="h-px flex-1 bg-border" />
      or
      <span className="h-px flex-1 bg-border" />
    </div>
  )
}

export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <Input {...props} type={show ? 'text' : 'password'} className={cn('pr-10', props.className)} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded text-fg-muted hover:text-fg"
        aria-label={show ? 'Hide password' : 'Show password'}
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  )
}

export function Terms() {
  return (
    <p className="mt-4 text-center text-[11px] text-fg-muted">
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
