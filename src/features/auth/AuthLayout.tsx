import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link, Outlet, useRouterState, type LinkProps } from '@tanstack/react-router'
import { Check, Eye, EyeOff } from 'lucide-react'
import { Logo } from '@/components/layout/Logo'
import { TERRACE_PHOTO } from '@/lib/brand'
import { Input } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'

interface ShellSlots {
  aside: HTMLElement | null
  corner: HTMLElement | null
  setLayout: (wide: boolean, tabs: boolean) => void
}
/** Set inside `AuthShell`: the card already exists, so pages only fill it. */
const Shell = createContext<ShellSlots | null>(null)

/**
 * Sign in and sign up share one card (a pathless route in router.tsx), so switching between them keeps the card and its
 * frosted glass in place: the height glides, the tab highlight slides and the content fades. A full page swap
 * (view transition) would morph the card between sizes and drop the blur for a moment.
 */
export function AuthShell() {
  const [aside, setAside] = useState<HTMLElement | null>(null)
  const [corner, setCorner] = useState<HTMLElement | null>(null)
  const [layout, setLayoutState] = useState({ wide: true, tabs: true })
  const value = useMemo<ShellSlots>(
    () => ({ aside, corner, setLayout: (wide, tabs) => setLayoutState((l) => (l.wide === wide && l.tabs === tabs ? l : { wide, tabs })) }),
    [aside, corner],
  )
  return (
    <Shell.Provider value={value}>
      <AuthFrame wide={layout.wide} tabs={layout.tabs} asideRef={setAside} corner={<div ref={setCorner} className="contents" />}>
        <Outlet />
      </AuthFrame>
    </Shell.Provider>
  )
}

/**
 * Auth pages have no navbar. The landing hero's terrace photo fills the page under a 75% forest tint,
 * and one frosted-glass card holds everything: the form (with the logo back to the site) and, from md up,
 * a forest welcome panel (`aside`) to its right. The card is always dark so its text stays readable over the photo.
 * Without `aside` the card is a single narrow column (account status, callback, check your email).
 */
export function AuthLayout({ children, aside, tabs = false, corner }: { children: ReactNode; aside?: ReactNode; tabs?: boolean; corner?: ReactNode }) {
  const shell = useContext(Shell)
  const path = useRouterState({ select: (s) => s.location.pathname })
  const wide = !!aside
  useLayoutEffect(() => shell?.setLayout(wide, tabs), [shell, wide, tabs])
  if (!shell) {
    return (
      <AuthFrame wide={wide} tabs={tabs} aside={aside} corner={corner}>
        {children}
      </AuthFrame>
    )
  }
  // Keyed by page, so each page's content fades in when you switch.
  return (
    <>
      <div key={path} className="anim-auth-in">
        {children}
      </div>
      {aside &&
        shell.aside &&
        createPortal(
          <div key={path} className="anim-auth-in">
            {aside}
          </div>,
          shell.aside,
        )}
      {corner && shell.corner && createPortal(corner, shell.corner)}
    </>
  )
}

function AuthFrame({
  wide,
  tabs,
  aside,
  asideRef,
  corner,
  children,
}: {
  wide: boolean
  tabs: boolean
  aside?: ReactNode
  asideRef?: (el: HTMLElement | null) => void
  corner?: ReactNode
  children: ReactNode
}) {
  // The card's height follows its content with a transition, instead of jumping when the page changes.
  const inner = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number>()
  useLayoutEffect(() => {
    const el = inner.current
    if (!el) return
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div className="relative isolate flex min-h-dvh flex-col items-center justify-center gap-4 overflow-hidden bg-[#1a261f] px-3 py-6 sm:px-6 sm:py-10">
      <img {...TERRACE_PHOTO} alt="" className="absolute inset-0 -z-10 size-full object-cover" fetchPriority="high" />
      <div className="absolute inset-0 -z-10 bg-[#1e3326]/75" aria-hidden />
      <div
        className={cn(
          'dark w-full overflow-hidden rounded-2xl border border-white/15 bg-[#142019]/60 text-fg backdrop-blur-2xl backdrop-saturate-50 [color-scheme:dark] shadow-[0_40px_80px_-30px_rgba(8,14,10,0.7)]',
          'transition-[height,max-width] duration-300 ease-out motion-reduce:transition-none',
          wide ? 'max-w-[64rem]' : 'max-w-md',
        )}
        style={{ height }}
      >
        <div ref={inner} className={cn('grid', wide && 'md:grid-cols-[1.15fr_0.85fr]')}>
          <div className="p-5 sm:p-7">
            <Logo tone="dark" className="mb-4" />
            {tabs && <AuthTabs />}
            {children}
          </div>
          {wide && (
            <div ref={asideRef} className="hidden border-l border-white/10 bg-forest/40 p-7 text-forest-fg md:flex md:flex-col md:justify-center lg:p-8">
              {aside}
            </div>
          )}
        </div>
      </div>
      {/* Outside the card, so `fixed` is relative to the viewport. */}
      {corner}
    </div>
  )
}

/** Sign in / Sign up switch at the top of the form. The highlight slides to the page you pick. */
function AuthTabs() {
  const path = useRouterState({ select: (s) => s.location.pathname })
  return (
    <nav className="relative mb-4 grid grid-cols-2 gap-1 rounded-lg bg-black/30 p-1" aria-label="Account">
      <span
        className={cn(
          'absolute inset-y-1 left-1 w-[calc(50%-0.375rem)] rounded-md bg-white/12 ring-1 ring-white/10 transition-transform duration-300 ease-out motion-reduce:transition-none',
          path === '/register' && 'translate-x-[calc(100%+0.25rem)]',
        )}
        aria-hidden
      />
      {(
        [
          ['/login', 'Sign in'],
          ['/register', 'Sign up'],
        ] as const
      ).map(([to, label]) => (
        <AuthSwitch
          key={to}
          to={to}
          className="relative flex h-8 items-center justify-center rounded-md text-xs font-medium transition-colors"
          activeProps={{ className: 'text-fg' }}
          inactiveProps={{ className: 'text-fg-muted hover:text-fg' }}
        >
          {label}
        </AuthSwitch>
      ))}
    </nav>
  )
}

/**
 * Link between sign in and sign up. It skips the page transition (the shared card animates instead) and does nothing
 * on the page you're already on, which would otherwise look like a reload.
 */
export function AuthSwitch({ to, ...props }: Omit<LinkProps, 'to' | 'viewTransition'> & { to: '/login' | '/register'; className?: string }) {
  const path = useRouterState({ select: (s) => s.location.pathname })
  return <Link to={to} viewTransition={false} onClick={(e) => path === to && e.preventDefault()} {...props} />
}

/** Content of the forest welcome panel: serif headline, a line of context, then the page's own details. */
export function AuthAside({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <>
      <h2 className="font-serif text-3xl leading-[0.95] tracking-tight lg:text-4xl">{title}</h2>
      <p className="mt-3 max-w-sm text-xs leading-relaxed text-forest-fg/80">{body}</p>
      {children && <div className="mt-6 border-t border-white/10 pt-5">{children}</div>}
    </>
  )
}

export function AuthTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <>
      <h1 className="font-serif text-xl leading-tight sm:text-2xl">{children}</h1>
      {sub && <p className="mt-1 text-xs leading-relaxed text-fg-muted">{sub}</p>}
    </>
  )
}

export const inputClass = 'h-11 border-white/12 bg-black/25 sm:h-9'

/** Visible label + control + error next to it. The control should use `aria-describedby={`${id}-error`}`. */
export function Field({ id, label, aside, error, children }: { id: string; label: string; aside?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1 flex min-h-5 items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium text-fg">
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
      className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-white/12 bg-black/25 text-xs font-medium transition-colors hover:bg-white/10 sm:h-9"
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
    <div className="my-3 flex items-center gap-3 text-xs text-fg-muted">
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
        className="absolute top-0 right-0 flex size-11 items-center justify-center rounded-lg text-fg-muted sm:size-9 hover:text-fg"
        aria-label={show ? 'Hide password' : 'Show password'}
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  )
}

/** For links whose pages don’t exist yet: a bare "#" would navigate and replay the page transition. */
export const stayPut = (e: { preventDefault: () => void }) => e.preventDefault()

export function Terms() {
  return (
    <p className="mt-3 text-[11px] text-fg-muted">
      By proceeding, you accept the{' '}
      <a href="#" onClick={stayPut} className="underline">
        Terms
      </a>{' '}
      and{' '}
      <a href="#" onClick={stayPut} className="underline">
        Privacy Policy
      </a>
      .
    </p>
  )
}
