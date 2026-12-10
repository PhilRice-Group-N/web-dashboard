import { useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, Eye, EyeOff, Lock, type LucideIcon } from 'lucide-react'
import { BotanicalPattern } from '@/components/illustrations'
import { Logo } from '@/components/layout/Logo'
import { Input } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'

// Ragged "torn paper" edges of the form panel
const TORN_SIDE =
  'M0 0 L10.8 0.0 L4.5 14.3 L7.3 28.6 L2 42.9 L2.6 57.1 L2 71.4 L2 85.7 L2.1 100.0 L2 114.3 L2 128.6 L2 142.9 L2 157.1 L2 171.4 L7.9 185.7 L2 200.0 L2 214.3 L4.3 228.6 L12.4 242.9 L13.7 257.1 L11.9 271.4 L20.5 285.7 L12.3 300.0 L18.7 314.3 L15.0 328.6 L8.6 342.9 L2 357.1 L2 371.4 L7.7 385.7 L2 400.0 L3.5 414.3 L6.0 428.6 L3.7 442.9 L4.5 457.1 L2 471.4 L2 485.7 L2 500.0 L5.2 514.3 L3.9 528.6 L2 542.9 L3.5 557.1 L2.7 571.4 L2 585.7 L7.3 600.0 L10.9 614.3 L6.3 628.6 L7.6 642.9 L8.1 657.1 L14.8 671.4 L19.0 685.7 L15.1 700.0 L23.8 714.3 L16.9 728.6 L15.4 742.9 L20.1 757.1 L13.8 771.4 L13.6 785.7 L5.3 800.0 L8.3 814.3 L13.1 828.6 L14.4 842.9 L21.2 857.1 L17.8 871.4 L21.3 885.7 L23.0 900.0 L24.5 914.3 L23.7 928.6 L26 942.9 L26 957.1 L25.5 971.4 L26 985.7 L18.1 1000.0 L0 1000 Z'
const TORN_TOP =
  'M0 28 L0.0 17.6 L16.7 20.3 L33.3 26 L50.0 26 L66.7 22.1 L83.3 20.1 L100.0 23.1 L116.7 14.5 L133.3 13.8 L150.0 7.8 L166.7 2 L183.3 2 L200.0 6.8 L216.7 2 L233.3 2 L250.0 2 L266.7 8.7 L283.3 2 L300.0 2 L316.7 2.9 L333.3 9.8 L350.0 15.5 L366.7 22.1 L383.3 18.1 L400.0 16.6 L416.7 14.0 L433.3 20.9 L450.0 26 L466.7 19.7 L483.3 13.9 L500.0 9.1 L516.7 4.3 L533.3 4.0 L550.0 5.6 L566.7 2 L583.3 2 L600.0 2 L616.7 2 L633.3 3.2 L650.0 11.3 L666.7 14.8 L683.3 15.1 L700.0 17.2 L716.7 20.3 L733.3 12.3 L750.0 19.5 L766.7 24.5 L783.3 26 L800.0 26 L816.7 24.1 L833.3 22.2 L850.0 15.1 L866.7 17.5 L883.3 9.6 L900.0 2 L916.7 2 L933.3 2 L950.0 2 L966.7 2 L983.3 2 L1000.0 2 L1000 28 Z'

/** The home page's botanical background, with a torn panel for the form and a headline beside it. */

/** Branding used by account status and callback pages. */
export function AuthBrand() {
  return <Logo tone="dark" />
}

type AuthLayoutProps = {
  title?: string
  body?: string
  aside?: ReactNode
  children: ReactNode
}

/** The home page's botanical background, with a torn panel for the form and a headline beside it. */
export function AuthLayout({ title, body, aside, children }: AuthLayoutProps) {
  return (
    <div className="relative flex min-h-dvh flex-col bg-[#efe9d8] dark:bg-[#1a261f] lg:flex-row lg:items-stretch lg:justify-between lg:pt-10 lg:pl-10">
      {/* Named for view transitions: the background stays put between login/register while the panel cross-fades. */}
      <div className="absolute inset-0 overflow-hidden" style={{ viewTransitionName: 'auth-aside' }} aria-hidden>
        <BotanicalPattern className="size-full text-[#a9b48a] opacity-60 dark:text-[#3a5040]" />
      </div>

      <div className="relative flex min-h-52 flex-col items-center justify-center px-6 pt-8 pb-3 text-center text-fg lg:order-2 lg:min-h-0 lg:flex-1 lg:px-14 lg:py-14">
        {aside ?? (
          <>
            {title && <p className="max-w-xl text-3xl font-serif text-balance lg:text-6xl">{title}</p>}
            {body && <p className="mt-3 max-w-md text-sm leading-relaxed text-fg-muted lg:text-base">{body}</p>}
          </>
        )}
      </div>

      <div className="relative flex flex-1 flex-col drop-shadow-2xl lg:w-[30rem] lg:flex-none" style={{ viewTransitionName: 'auth-card' }}>
        <svg viewBox="0 0 1000 28" preserveAspectRatio="none" className="block h-5 w-full fill-surface lg:hidden" aria-hidden>
          <path d={TORN_TOP} />
        </svg>

        <svg viewBox="0 0 28 1000" preserveAspectRatio="none" className="absolute inset-y-0 left-full -ml-px hidden h-full w-7 fill-surface lg:block" aria-hidden>
          <path d={TORN_SIDE} />
        </svg>

        <main className="-mt-px flex flex-1 flex-col bg-surface px-6 pt-5 pb-8 sm:px-12 lg:mt-0 lg:px-14 lg:pt-8">
          <div className="mx-auto flex w-full max-w-sm flex-1 flex-col">
            <div className="flex items-center justify-between gap-3">
              <Logo tone="dark" />
              <Link to="/" className="inline-flex items-center gap-1.5 rounded text-xs text-fg-muted hover:text-fg">
                <ArrowLeft className="size-3.5" aria-hidden />
                Back to home
              </Link>
            </div>

            <div className="my-auto pt-10">{children}</div>
          </div>
        </main>
      </div>
    </div>
  )
}

export function GoogleButton({ onClick, label = 'Sign in with Google' }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-border bg-surface text-sm font-semibold transition-colors hover:bg-surface-2"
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

const pill = 'h-12 rounded-full border-transparent bg-[color-mix(in_oklab,var(--primary)_13%,var(--surface))] pl-12 placeholder:text-fg-muted'
const fieldIcon = 'pointer-events-none absolute top-1/2 left-4.5 size-4.5 -translate-y-1/2 text-primary'

export function IconInput({ icon: Icon, className, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { icon: LucideIcon }) {
  return (
    <div className="relative">
      <Input {...props} className={cn(pill, 'pr-4', className)} />
      <Icon className={fieldIcon} aria-hidden />
    </div>
  )
}

export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <Input {...props} type={show ? 'text' : 'password'} className={cn(pill, 'pr-11', props.className)} />
      <Lock className={fieldIcon} aria-hidden />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute top-1/2 right-3 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-fg-muted hover:text-fg"
        aria-label={show ? 'Hide password' : 'Show password'}
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  )
}

export function Terms() {
  return (
    <p className="mt-4 text-center text-xs text-fg-muted">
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
