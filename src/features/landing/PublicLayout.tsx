import { useEffect, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Menu, Moon, Sun, X } from 'lucide-react'
import { useUi } from '@/store'
import { BRAND } from '@/lib/brand'
import { homeFor, useCurrentUser } from '@/auth'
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
export function PublicHeader({
  overlay = false,
  themeToggle = false,
  wide = false,
}: {
  overlay?: boolean
  themeToggle?: boolean
  /** Full-width bar with 5% side padding instead of the centred 7xl container. */
  wide?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const user = useCurrentUser()
  const dashboard = user ? homeFor(user.role) : '/login'
  useEffect(() => {
    if (!overlay) return
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [overlay])
  const clear = overlay && !scrolled && !open
  const dark = !clear
  return (
    <>
      <header
        className={cn(
          'sticky top-0 z-40 transition-[background-color,color,box-shadow,border-color] duration-300',
          clear ? 'dark bg-transparent text-fg' : dark ? 'bg-forest text-forest-fg shadow-[0_6px_20px_rgba(0,0,0,0.12)]' : 'border-b border-border bg-surface text-fg',
        )}
      >
        <div className={cn('flex h-14 items-center gap-3 px-4', wide ? 'sm:px-[5%]' : 'mx-auto max-w-7xl sm:px-6')}>
          <Logo tone={dark ? 'light' : 'dark'} className="mr-auto" />
          <nav className="hidden items-center gap-6 text-[13px] font-medium md:flex">
            {LINKS.map((l) => (
              <Link key={l.to} to={l.to} className="opacity-85 hover:opacity-100">
                {l.label}
              </Link>
            ))}
            <a href={BRAND.githubUrl} target="_blank" rel="noreferrer" className="opacity-85 hover:opacity-100">
              GitHub
            </a>
            <Link to={dashboard} className={cn('rounded-full border px-3.5 py-1.5 transition-colors', dark ? 'border-forest-fg/40' : 'border-fg/25')}>
              {user ? 'Dashboard' : 'Log in'}
            </Link>
          </nav>
          {themeToggle && <ThemeToggle dark={dark} />}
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
            <Link to={dashboard} className="mt-2 rounded-lg bg-gold px-3 py-2.5 text-center font-semibold text-forest">
              {user ? 'Open dashboard' : 'Log in'}
            </Link>
          </nav>
        )}
      </header>
    </>
  )
}

export function ThemeToggle({ dark }: { dark: boolean }) {
  const { theme, toggleTheme } = useUi()
  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={cn('flex size-9 items-center justify-center rounded-md border', dark ? 'border-forest-fg/30' : 'border-fg/25')}
      aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
    >
      {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  )
}

export function PoweredBy() {
  if (!BRAND.partners.length) return null
  return (
    <div className="relative border-t border-white/10">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <span className="text-xs text-forest-fg/80">In collaboration with</span>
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
    <footer className="border-t border-white/10 bg-forest text-forest-fg">
      <div className="mx-auto max-w-7xl px-4 pt-10 pb-6 sm:px-6">
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-[2fr_1fr_1.2fr] md:gap-10">
          <div className="col-span-2 max-w-xs space-y-3 md:col-span-1">
            <Logo />
            <p className="text-xs leading-relaxed text-forest-fg/75">
              Automated rice chalkiness measurement: RGB-NIR capture on the edge device, kernel-level results in your dashboard.
            </p>
            <p className="text-[11px] text-forest-fg/60">Aligned with NCT Chapter XVI and PNS/BAFS 290:2025. Grades are image-based estimates.</p>
          </div>
          <FooterCol
            title="Explore"
            links={[
              { label: 'How it works', to: '/', hash: 'how' },
              { label: 'Try the grader', to: '/', hash: 'grader' },
              { label: 'The prototype', to: '/about', hash: 'prototype' },
              { label: 'Our team', to: '/about', hash: 'team' },
            ]}
          />
          <FooterCol
            title="Contact"
            links={[
              { label: BRAND.email, href: `mailto:${BRAND.email}` },
              { label: BRAND.phone, href: `tel:${BRAND.phone.replace(/\s/g, '')}` },
              { label: 'Contact the team', to: '/about', hash: 'contact' },
              { label: 'GitHub', href: BRAND.githubUrl, external: true },
            ]}
          />
        </div>
        <div className="mt-8 flex flex-col gap-4 border-t border-white/10 pt-5 md:flex-row md:justify-end">
          <div className="flex flex-wrap gap-4 text-[11px] text-forest-fg/70">
            <span>
              © {new Date().getFullYear()} {BRAND.name}. All rights reserved.
            </span>
            <a href="#" onClick={(e) => e.preventDefault()}>
              Privacy Policy
            </a>
            <a href="#" onClick={(e) => e.preventDefault()}>
              Terms of Service
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}

type FooterLink = { label: string } & ({ to: string; hash?: string } | { href: string; external?: boolean })

function FooterCol({ title, links }: { title: string; links: FooterLink[] }) {
  return (
    <div className="min-w-0">
      <div className="mb-3 text-xs font-semibold text-gold">{title}</div>
      <ul className="space-y-2 text-xs">
        {links.map((l) => (
          <li key={l.label} className="truncate">
            {'to' in l ? (
              <Link to={l.to} hash={l.hash} className="hover:text-gold">
                {l.label}
              </Link>
            ) : (
              <a href={l.href} className="hover:text-gold" {...(l.external ? { target: '_blank', rel: 'noreferrer' } : {})}>
                {l.label}
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Section({
  children,
  className,
  tone = 'light',
  id,
  wide,
}: {
  children: ReactNode
  className?: string
  tone?: 'light' | 'sand' | 'dark'
  id?: string
  /** Wider content area (about 1440 px instead of 1280 px) for text-heavy sections. */
  wide?: boolean
}) {
  return (
    <section id={id} className={cn(tone === 'light' && 'bg-surface', tone === 'sand' && 'bg-bg', tone === 'dark' && 'bg-forest-2 text-forest-fg', className)}>
      <div className={cn('mx-auto px-4 py-14 sm:px-6 sm:py-20', wide ? 'max-w-[90rem]' : 'max-w-7xl')}>{children}</div>
    </section>
  )
}

/** `kicker`: a short sentence-case line above the title, only when it names the section for wayfinding (footer links, "How it works"). */
export function SectionHead({ kicker, title, body, dark }: { kicker?: string; title: string; body?: string; dark?: boolean }) {
  return (
    <div className="mb-8 max-w-3xl">
      {kicker && <p className={cn('mb-2 text-sm font-medium', dark ? 'text-gold' : 'text-primary')}>{kicker}</p>}
      <h2 className="font-serif text-3xl leading-tight sm:text-4xl">{title}</h2>
      {body && <p className={cn('mt-3 text-sm leading-relaxed', dark ? 'text-forest-fg/75' : 'text-fg-muted')}>{body}</p>}
    </div>
  )
}
