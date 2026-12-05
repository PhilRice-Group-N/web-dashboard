import { useMemo, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { AlertTriangle, ArrowLeft, ArrowRight, BarChart3, ChevronDown, ClipboardList, Cpu, FileText, Menu, Moon, Search, Sprout, Sun, X } from 'lucide-react'
import { Logo } from '@/components/layout/Logo'
import { GradeBadge } from '@/components/grade'
import { Badge, Card, Input } from '@/components/ui/primitives'
import { Button } from '@/components/ui/button'
import { FACTORS, GRADES, THRESHOLDS } from '@/lib/grading'
import { cn } from '@/lib/utils'
import { useUi } from '@/store'
import { homeFor, useCurrentUser } from '@/auth'
import { NotFound } from '@/components/layout/NotFound'
import { DOCS, SECTIONS, docIndex, type Block, type DocPage } from './content'

export default function DocsPage() {
  const params = useParams({ strict: false }) as { slug?: string }
  const slug = params.slug ?? 'introduction'
  const page = DOCS.find((d) => d.slug === slug)
  const [navOpen, setNavOpen] = useState(false)
  const { theme, toggleTheme } = useUi()
  const user = useCurrentUser()

  if (!page) return <NotFound />
  const i = docIndex(slug)
  const prev = DOCS[i - 1]
  const next = DOCS[i + 1]
  const toc = page.blocks.filter((b): b is Extract<Block, { t: 'h2' }> => b.t === 'h2')

  return (
    <div className="min-h-dvh bg-bg">
      {user && (
        <div className="bg-primary px-4 py-1.5 text-center text-[11px] text-primary-fg">
          Welcome, {user.displayName} · {user.email}
        </div>
      )}
      <header className="sticky top-0 z-30 border-b border-border bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:px-6">
          <button
            type="button"
            className="flex size-9 items-center justify-center rounded-md border border-border bg-surface lg:hidden"
            onClick={() => setNavOpen(true)}
            aria-label="Open docs navigation"
          >
            <Menu className="size-4" />
          </button>
          <Logo tone="dark" sub />
          <div className="ml-auto flex items-center gap-2">
            <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
              <Link to={user ? homeFor(user.role) : '/'}>{user ? 'Back to Dashboard' : 'Home'}</Link>
            </Button>
            <button type="button" onClick={toggleTheme} className="flex size-9 items-center justify-center rounded-md border border-border bg-surface" aria-label="Toggle theme">
              {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-6 sm:px-6 lg:grid-cols-[240px_1fr] xl:grid-cols-[240px_1fr_220px]">
        <aside className="hidden lg:block">
          <div className="sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto">
            <DocsNav current={slug} />
          </div>
        </aside>
        {navOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="animate-fade absolute inset-0 bg-forest/40" onClick={() => setNavOpen(false)} />
            <div className="absolute inset-y-0 left-0 w-[85vw] max-w-xs overflow-y-auto bg-bg p-4 shadow-2xl">
              <div className="mb-3 flex items-center justify-between">
                <span className="eyebrow">Documentation</span>
                <button type="button" onClick={() => setNavOpen(false)} aria-label="Close" className="flex size-8 items-center justify-center rounded-md border border-border">
                  <X className="size-4" />
                </button>
              </div>
              <DocsNav current={slug} onNavigate={() => setNavOpen(false)} />
            </div>
          </div>
        )}

        <article className="min-w-0 pb-16">
          <div className="eyebrow">
            {page.section} / {page.title}
          </div>
          <h1 className="mt-2 font-serif text-4xl leading-tight sm:text-5xl">{page.title}</h1>
          {page.badge && (
            <Badge tone="outline" className="mt-4 rounded-md">
              {page.badge}
            </Badge>
          )}
          <div className="mt-6 max-w-3xl space-y-5">
            {page.blocks.map((b, k) => (
              <DocBlock key={k} block={b} />
            ))}
          </div>
          <nav className="mt-10 flex max-w-3xl items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3 text-xs" aria-label="Pager">
            {prev ? (
              <Link to="/docs/$slug" params={{ slug: prev.slug }} className="flex items-center gap-2 hover:text-primary">
                <ArrowLeft className="size-4" /> {prev.title}
              </Link>
            ) : (
              <span className="text-fg-muted">Previous</span>
            )}
            {next ? (
              <Link to="/docs/$slug" params={{ slug: next.slug }} className="flex items-center gap-2 font-semibold hover:text-primary">
                {next.title} <ArrowRight className="size-4" />
              </Link>
            ) : (
              <span className="text-fg-muted">Next</span>
            )}
          </nav>
        </article>

        <aside className="hidden xl:block">
          <Card className="sticky top-20 p-4">
            <div className="eyebrow mb-3 !text-fg">On this page</div>
            <a href="#top" className="block rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-fg">
              {page.title}
            </a>
            <ul className="mt-2 space-y-1.5 text-xs text-fg-muted">
              {toc.map((h) => (
                <li key={h.id}>
                  <a href={`#${h.id}`} className="hover:text-fg">
                    {h.text}
                  </a>
                </li>
              ))}
              {next && <li>Next → {next.title}</li>}
            </ul>
          </Card>
        </aside>
      </div>
    </div>
  )
}

function DocsNav({ current, onNavigate }: { current: string; onNavigate?: () => void }) {
  const [q, setQ] = useState('')
  const [closed, setClosed] = useState<string[]>([])
  const matches = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return null
    return DOCS.filter((d) => d.title.toLowerCase().includes(t) || d.blocks.some((b) => 'text' in b && b.text.toLowerCase().includes(t)))
  }, [q])

  return (
    <div className="space-y-3">
      <p className="text-xs text-fg-muted">Rice Analytics documentation for operators, administrators, and developers.</p>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-fg-muted" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search docs" className="h-9 pl-8 text-xs" aria-label="Search docs" />
      </div>
      {matches ? (
        <ul className="space-y-1">
          {matches.length === 0 && <li className="text-xs text-fg-muted">No results.</li>}
          {matches.map((d) => (
            <NavLink key={d.slug} page={d} current={current} onNavigate={onNavigate} />
          ))}
        </ul>
      ) : (
        SECTIONS.map((s) => {
          const open = !closed.includes(s)
          const active = DOCS.some((d) => d.section === s && d.slug === current)
          return (
            <div key={s} className={cn('rounded-lg border border-border p-2', active ? 'bg-gold/10' : 'bg-surface')}>
              <button
                type="button"
                onClick={() => setClosed((c) => (open ? [...c, s] : c.filter((x) => x !== s)))}
                className="flex w-full items-center justify-between px-1 py-1 text-xs font-semibold"
                aria-expanded={open}
              >
                {s}
                <ChevronDown className={cn('size-3.5 transition-transform', !open && '-rotate-90')} />
              </button>
              {open && (
                <ul className="mt-1 space-y-1">
                  {DOCS.filter((d) => d.section === s).map((d) => (
                    <NavLink key={d.slug} page={d} current={current} onNavigate={onNavigate} />
                  ))}
                </ul>
              )}
            </div>
          )
        })
      )}
    </div>
  )
}

function NavLink({ page, current, onNavigate }: { page: DocPage; current: string; onNavigate?: () => void }) {
  return (
    <li>
      <Link
        to="/docs/$slug"
        params={{ slug: page.slug }}
        onClick={onNavigate}
        className={cn(
          'block rounded-md border px-2.5 py-1.5 text-xs',
          page.slug === current ? 'border-gold/60 bg-gold/20 font-semibold' : 'border-border bg-surface text-fg-muted hover:text-fg',
        )}
      >
        {page.title}
      </Link>
    </li>
  )
}

const ICONS = { results: FileText, devices: Cpu, analytics: BarChart3, grading: ClipboardList }

function DocBlock({ block: b }: { block: Block }) {
  switch (b.t) {
    case 'p':
      return <p className="text-sm leading-relaxed text-fg-muted">{b.text}</p>
    case 'h2':
      return (
        <h2 id={b.id} className="scroll-mt-24 pt-2 font-serif text-2xl">
          {b.text}
        </h2>
      )
    case 'list':
      return (
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-fg-muted">
          {b.items.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      )
    case 'code':
      return <pre className="overflow-x-auto rounded-lg bg-forest p-4 text-xs leading-relaxed text-forest-fg">{b.text}</pre>
    case 'callout':
      return (
        <div className={cn('rounded-lg border p-4', b.tone === 'tip' ? 'border-primary/40 bg-primary/10' : 'border-gold/50 bg-gold/10')}>
          <div
            className={cn(
              'flex items-center gap-2 text-xs font-semibold tracking-wide uppercase',
              b.tone === 'tip' ? 'text-primary' : 'text-[color-mix(in_oklab,var(--gold)_60%,var(--fg))]',
            )}
          >
            {b.tone === 'tip' ? <Sprout className="size-4" /> : <AlertTriangle className="size-4" />} {b.title}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-fg-muted">{b.text}</p>
        </div>
      )
    case 'cards':
      return (
        <div className="grid gap-3 sm:grid-cols-2">
          {b.items.map((c) => {
            const Icon = ICONS[c.icon]
            return (
              <Link
                key={c.title}
                to="/docs/$slug"
                params={{ slug: c.to }}
                className="rounded-lg border border-border bg-surface p-4 shadow-sm transition-colors hover:border-primary/50"
              >
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <span className="flex size-7 items-center justify-center rounded-md bg-muted">
                    <Icon className="size-4" />
                  </span>
                  {c.title}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-fg-muted">{c.text}</p>
              </Link>
            )
          })}
        </div>
      )
    case 'gradeTable':
      return (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full min-w-[560px] text-xs">
            <thead>
              <tr className="eyebrow border-b border-border bg-surface-2 text-left">
                <th className="px-3 py-2.5 font-semibold">Grade</th>
                {FACTORS.map((f) => (
                  <th key={f} className="px-3 py-2.5 font-semibold">
                    {f} (%)
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {GRADES.map((g) => (
                <tr key={g} className="border-b border-border last:border-0">
                  <td className="px-3 py-2.5">
                    <GradeBadge grade={g} />
                  </td>
                  {FACTORS.map((f) => (
                    <td key={f} className="px-3 py-2.5 tabular-nums">
                      {g === 'off' ? '—' : THRESHOLDS[g][f]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-wrap justify-between gap-2 border-t border-border px-3 py-2 text-[11px] text-fg-muted">
            <span>Maximum % by weight · PNS/BAFS 290:2025, Table 2</span>
            <span>Off-Grade: one or more Grade no. 5 limits exceeded.</span>
          </div>
        </div>
      )
  }
}
