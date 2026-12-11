import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { PanelLeft } from 'lucide-react'
import { NotFound } from '@/components/layout/NotFound'
import { Sheet } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { Footer, PublicHeader } from '@/features/landing/PublicLayout'
import { DocBlock } from './DocBlocks'
import { DocsNav } from './DocsNav'
import { DOCS, docIndex, type Block } from './content'
import { useActiveHeading } from './useActiveHeading'

export default function DocsPage() {
  const params = useParams({ strict: false }) as { slug?: string }
  const slug = params.slug ?? 'introduction'
  const page = DOCS.find((d) => d.slug === slug)
  const [navOpen, setNavOpen] = useState(false)
  const toc = (page?.blocks ?? []).filter((b): b is Extract<Block, { t: 'h2' }> => b.t === 'h2')
  const { active, jumpTo } = useActiveHeading(toc.map((h) => h.id))
  const { leaving, dir, onClickCapture } = useDelayedDocsNav(slug, () => setNavOpen(false), jumpTo)

  if (!page) return <NotFound />
  const i = docIndex(slug)
  const prev = DOCS[i - 1]
  const next = DOCS[i + 1]

  return (
    <div className="flex min-h-dvh flex-col bg-bg" onClickCapture={onClickCapture}>
      <PublicHeader themeToggle wide />

      {/* Phones and tablets: the page list opens in a sheet. */}
      <div className="sticky top-14 z-30 border-b border-border bg-bg/95 backdrop-blur lg:hidden">
        <button type="button" onClick={() => setNavOpen(true)} className="flex h-11 w-full items-center gap-2 px-4 text-left text-sm sm:px-[5%]">
          <PanelLeft className="size-4 shrink-0 text-fg-muted" aria-hidden />
          <span className="hidden text-fg-muted sm:inline">{page.section}</span>
          <span className="min-w-0 truncate font-medium">{page.title}</span>
        </button>
      </div>
      <Sheet open={navOpen} onOpenChange={setNavOpen} title="Documentation">
        <div className="p-4">
          <DocsNav current={slug} onNavigate={() => setNavOpen(false)} />
        </div>
      </Sheet>

      <div className="grid w-full flex-1 gap-12 px-4 py-10 sm:px-[5%] lg:grid-cols-[220px_minmax(0,1fr)] lg:py-14 xl:grid-cols-[220px_minmax(0,1fr)_190px]">
        <aside className="hidden lg:block">
          <div className="sticky top-24 max-h-[calc(100dvh-7rem)] scrollbar-none overflow-y-auto pr-2 pb-6">
            <DocsNav current={slug} />
          </div>
        </aside>

        <article
          key={slug}
          className={cn(
            'w-full max-w-[76ch] min-w-0 lg:justify-self-center',
            leaving ? 'animate-[gv-docs-out_150ms_var(--ease-in)_forwards]' : 'motion-safe:animate-[gv-docs-in_320ms_var(--ease-out)]',
          )}
          style={{ '--docs-shift': dir === 'down' ? '28px' : '-28px', '--docs-out': dir === 'down' ? '-16px' : '16px' } as CSSProperties}
        >
          <header className="max-w-[68ch]">
            <p className="text-sm text-fg-muted">{page.section}</p>
            <h1 className="mt-2 min-w-0 font-serif text-4xl leading-[1.1] [overflow-wrap:break-word] sm:text-5xl">{page.title}</h1>
            {page.lede && <p className="mt-4 font-serif text-xl leading-snug text-primary sm:text-2xl">{page.lede}</p>}
          </header>

          <div className="mt-10 space-y-5">
            {page.blocks.map((b, k) => (
              <DocBlock key={`${slug}-${k}`} block={b} />
            ))}
          </div>

          <nav className="mt-16 grid max-w-[68ch] gap-6 border-t border-border pt-6 sm:grid-cols-2" aria-label="Previous and next page">
            {prev ? (
              <Link to="/docs/$slug" viewTransition={false} params={{ slug: prev.slug }} className="group block">
                <span className="block text-sm text-fg-muted">Previous</span>
                <span className="mt-1 block font-serif text-xl group-hover:text-primary">{prev.title}</span>
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link to="/docs/$slug" viewTransition={false} params={{ slug: next.slug }} className="group block sm:text-right">
                <span className="block text-sm text-fg-muted">Next</span>
                <span className="mt-1 block font-serif text-xl group-hover:text-primary">{next.title}</span>
              </Link>
            )}
          </nav>
        </article>

        <aside className="hidden xl:block">
          {toc.length > 0 && (
            <div className="sticky top-24">
              <p className="mb-2 text-sm text-fg-muted">On this page</p>
              <ul className="space-y-0.5 text-sm">
                {toc.map((h) => (
                  <li key={h.id}>
                    <a
                      href={`#${h.id}`}
                      aria-current={active === h.id ? 'location' : undefined}
                      className={cn(
                        '-ml-px block border-l-2 py-1 pl-3 transition-colors motion-reduce:transition-none',
                        active === h.id ? 'border-gold text-fg' : 'border-transparent text-fg-muted hover:text-fg',
                      )}
                    >
                      {h.text}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      <Footer />
    </div>
  )
}

/** How long the current page takes to fade out before the next one opens. */
const LEAVE_MS = 180

type Dir = 'down' | 'up'
const slugOf = (pathname: string) => pathname.split('/')[2] || 'introduction'

/**
 * Clicks on links to another docs page fade the current article out first, then navigate.
 * Going to a page further down the list moves the content up (like scrolling down); going back up moves it down.
 * Caught at the layout, so the sidebar, sheet, pager and in-page links all behave the same.
 * A click on the page you are already on just returns to the top. Modified clicks (new tab) and reduced motion skip the delay.
 */
function useDelayedDocsNav(slug: string, beforeLeave: () => void, onJump: (id: string) => void) {
  const navigate = useNavigate()
  // The page being left. Compared with the current slug so the next page never renders with the fade-out applied.
  const [leavingFrom, setLeavingFrom] = useState<string | null>(null)
  const [dir, setDir] = useState<Dir>('down')
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  // Browser back/forward has no click: take the direction from where we came from.
  const last = useRef(slug)
  useEffect(() => {
    if (last.current === slug) return
    setDir(docIndex(slug) < docIndex(last.current) ? 'up' : 'down')
    last.current = slug
    setLeavingFrom(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug])

  const onClickCapture = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const a = (e.target as HTMLElement).closest('a')
    if (!a || a.target === '_blank') return
    const url = new URL(a.href, window.location.href)
    if (url.origin !== window.location.origin || !url.pathname.startsWith('/docs')) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const target = slugOf(url.pathname)

    // "On this page" links: glide to the heading ourselves instead of letting the router handle a hash change.
    if (url.hash) {
      const el = target === slug && document.getElementById(decodeURIComponent(url.hash.slice(1)))
      if (!el) return
      e.preventDefault()
      e.stopPropagation()
      onJump(el.id)
      el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
      window.history.replaceState(window.history.state, '', url.hash)
      return
    }

    if (target === slug) {
      e.preventDefault()
      e.stopPropagation()
      beforeLeave()
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
      return
    }
    if (reduce) return
    e.preventDefault()
    e.stopPropagation()
    beforeLeave()
    setDir(docIndex(target) < docIndex(slug) ? 'up' : 'down')
    setLeavingFrom(slug)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      void navigate({ to: url.pathname, viewTransition: false })
    }, LEAVE_MS)
  }

  return { leaving: leavingFrom === slug, dir, onClickCapture }
}
