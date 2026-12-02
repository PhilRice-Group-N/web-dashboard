import { useEffect, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Menu, X } from 'lucide-react'
import { BRAND } from '@/lib/brand'
import { useAuth } from '@/store'
import { cn } from '@/lib/utils'
import { Logo } from '@/components/layout/Logo'

const LINKS = [
  { to: '/docs', label: 'Documentation' },
  { to: '/about', label: 'About' },
] as const

/**
 * `overlay`: transparent while the page is at the top (sits over the hero), turning solid forest-green once
 * the user scrolls or opens the mobile menu. The page must pull its hero up under the header (-mt-14).
 */
export function PublicHeader({ tone = 'dark', overlay = false }: { tone?: 'dark' | 'light'; overlay?: boolean }) {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const user = useAuth((s) => s.user)
  useEffect(() => {
    if (!overlay) return
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [overlay])
  const clear = overlay && !scrolled && !open
  const dark = tone === 'dark' && !clear
  return (
    <>
      <header
        className={cn(
          'sticky top-0 z-40 transition-[background-color,color,box-shadow,border-color] duration-300',
          clear ? 'bg-transparent text-fg' : dark ? 'bg-forest text-forest-fg shadow-[0_6px_20px_rgba(0,0,0,0.12)]' : 'border-b border-border bg-surface text-fg',
        )}
      >
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Logo tone={dark ? 'light' : 'dark'} />
          <nav className="hidden items-center gap-6 text-[11px] font-semibold tracking-[0.08em] uppercase md:flex">
            {LINKS.map((l) => (
              <Link key={l.to} to={l.to} className="opacity-85 hover:opacity-100">
                {l.label}
              </Link>
            ))}
            <a href={BRAND.githubUrl} target="_blank" rel="noreferrer" className="opacity-85 hover:opacity-100">
              GitHub
            </a>
            <Link to={user ? '/results' : '/login'} className={cn('rounded-full border px-3.5 py-1.5 transition-colors', dark ? 'border-forest-fg/40' : 'border-fg/25')}>
              {user ? 'Dashboard' : 'Log in'}
            </Link>
          </nav>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className={cn('flex size-9 items-center justify-center rounded-md border md:hidden', dark ? 'border-forest-fg/30' : 'border-fg/25')}
            aria-label="Menu"
            aria-expanded={open}
          >
            {open ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
        </div>
        {open && (
          <nav className={cn('anim-dropdown flex flex-col gap-1 border-t px-4 pb-4 text-sm md:hidden', dark ? 'border-white/10' : 'border-border')}>
            {LINKS.map((l) => (
              <Link key={l.to} to={l.to} className="rounded px-2 py-2.5 hover:bg-white/5" onClick={() => setOpen(false)}>
                {l.label}
              </Link>
            ))}
            <a href={BRAND.githubUrl} className="rounded px-2 py-2.5">
              GitHub
            </a>
            <Link to={user ? '/results' : '/login'} className="mt-2 rounded-lg bg-gold px-3 py-2.5 text-center font-semibold text-forest">
              {user ? 'Open dashboard' : 'Log in'}
            </Link>
          </nav>
        )}
      </header>
    </>
  )
}

export function PoweredBy() {
  if (!BRAND.partners.length) return null
  return (
    <div className="bg-forest">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <span className="text-[10px] font-semibold tracking-[0.12em] text-forest-fg/80 uppercase">Powered by</span>
        <div className="flex gap-2">
          {BRAND.partners.map((p) => (
            <span key={p} className="rounded-md bg-surface px-5 py-1.5 text-[11px] font-semibold text-fg">
              {p}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

export function Footer() {
  return (
    <footer className="bg-forest text-forest-fg">
      <div className="mx-auto max-w-7xl px-4 pt-12 pb-8 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1fr_auto] md:gap-20">
          <div className="max-w-xs space-y-3">
            <Logo />
            <p className="text-xs leading-relaxed text-forest-fg/75">
              Automated, standards-based rice quality grading — from kernel capture on the edge device to a graded result in your dashboard.
            </p>
            <p className="text-xs text-forest-fg/75">{BRAND.phone}</p>
            <p className="text-xs text-forest-fg/75">{BRAND.email}</p>
          </div>
          <FooterCol
            title="Navigate"
            links={[
              ['Home', '/'],
              ['Introduction', '/docs'],
              ['About', '/about'],
              ['Login', '/login'],
            ]}
          />
        </div>
        <div className="mt-12 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="font-serif text-6xl leading-[0.9] text-white/10 select-none sm:text-8xl" aria-hidden>
            {BRAND.name.replace(/[[\]]/g, '')}
          </div>
          <div className="flex flex-wrap gap-4 text-[11px] text-forest-fg/70">
            <span>
              © {new Date().getFullYear()} {BRAND.name}. All rights reserved.
            </span>
            <a href="#">Privacy Policy</a>
            <a href="#">Terms of Service</a>
          </div>
        </div>
      </div>
    </footer>
  )
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <div className="mb-3 text-[10px] font-semibold tracking-[0.12em] text-gold uppercase">{title}</div>
      <ul className="space-y-2 text-xs">
        {links.map(([l, href]) => (
          <li key={l}>
            {href.startsWith('/') ? (
              <Link to={href} className="hover:text-gold">
                {l}
              </Link>
            ) : (
              <a href={href} className="hover:text-gold">
                {l}
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Section({ children, className, tone = 'light', id }: { children: ReactNode; className?: string; tone?: 'light' | 'sand' | 'dark'; id?: string }) {
  return (
    <section id={id} className={cn(tone === 'light' && 'bg-surface', tone === 'sand' && 'bg-bg', tone === 'dark' && 'bg-forest-2 text-forest-fg', className)}>
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20">{children}</div>
    </section>
  )
}

export function SectionHead({ eyebrow, title, body, dark }: { eyebrow: string; title: string; body?: string; dark?: boolean }) {
  return (
    <div className="mb-8 max-w-3xl">
      <div className={cn('eyebrow mb-2', dark && '!text-gold')}>{eyebrow}</div>
      <h2 className="font-serif text-3xl leading-tight sm:text-4xl">{title}</h2>
      {body && <p className={cn('mt-3 text-sm leading-relaxed', dark ? 'text-forest-fg/75' : 'text-fg-muted')}>{body}</p>}
    </div>
  )
}
