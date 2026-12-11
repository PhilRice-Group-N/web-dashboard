import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/primitives'
import { cn } from '@/lib/utils'
import { DOCS, SECTIONS, type Block, type DocPage } from './content'

/** All searchable words of a block. */
function blockText(b: Block): string {
  switch (b.t) {
    case 'p':
    case 'h2':
    case 'code':
      return b.text
    case 'callout':
      return `${b.title} ${b.text}`
    case 'list':
    case 'steps':
      return b.items.join(' ')
    case 'links':
      return b.items.map((l) => `${l.title} ${l.text}`).join(' ')
    case 'table':
      return [...b.head, ...b.rows.flat()].join(' ')
    default:
      return ''
  }
}

const HAYSTACK = new Map(DOCS.map((d) => [d.slug, [d.title, d.lede ?? '', ...d.blocks.map(blockText)].join(' ').toLowerCase()]))

export function DocsNav({ current, onNavigate }: { current: string; onNavigate?: () => void }) {
  const [q, setQ] = useState('')
  const input = useRef<HTMLInputElement>(null)
  // "/" focuses the search box, unless the user is typing somewhere. The nav renders twice (sidebar and phone sheet), so only the visible one answers.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.defaultPrevented) return
      const t = e.target
      if (t instanceof HTMLElement && (t.isContentEditable || t.closest('input, textarea, select'))) return
      const el = input.current
      if (!el || el.offsetParent === null) return
      e.preventDefault()
      el.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const matches = useMemo(() => {
    const t = q.trim().toLowerCase()
    return t ? DOCS.filter((d) => HAYSTACK.get(d.slug)!.includes(t)) : null
  }, [q])

  return (
    <nav aria-label="Documentation" className="space-y-6 text-[15px]">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-fg-muted" aria-hidden />
        <Input
          ref={input}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search the docs"
          className="h-9 pr-8 pl-8 text-sm"
          aria-label="Search the docs"
          aria-keyshortcuts="/"
        />
        {!q && (
          <kbd
            className="pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 rounded border border-border px-1.5 font-sans text-[11px] text-fg-muted lg:block"
            aria-hidden
          >
            /
          </kbd>
        )}
      </div>
      {matches ? (
        <ul className="space-y-0.5">
          {matches.length === 0 && <li className="text-sm text-fg-muted">Nothing matches “{q.trim()}”. Try a shorter word.</li>}
          {matches.map((d) => (
            <NavItem key={d.slug} page={d} current={current} onNavigate={onNavigate} />
          ))}
        </ul>
      ) : (
        SECTIONS.map((s) => (
          <div key={s}>
            <p className="mb-1.5 text-sm text-fg-muted">{s}</p>
            <ul className="space-y-0.5">
              {DOCS.filter((d) => d.section === s).map((d) => (
                <NavItem key={d.slug} page={d} current={current} onNavigate={onNavigate} />
              ))}
            </ul>
          </div>
        ))
      )}
    </nav>
  )
}

function NavItem({ page, current, onNavigate }: { page: DocPage; current: string; onNavigate?: () => void }) {
  const active = page.slug === current
  return (
    <li>
      <Link
        to="/docs/$slug"
        viewTransition={false}
        params={{ slug: page.slug }}
        onClick={onNavigate}
        aria-current={active ? 'page' : undefined}
        className={cn(
          '-ml-px block border-l-2 py-1 pl-3 transition-colors motion-reduce:transition-none',
          active ? 'border-gold font-medium text-fg' : 'border-transparent text-fg-muted hover:border-border hover:text-fg',
        )}
      >
        {page.navTitle ?? page.title}
      </Link>
    </li>
  )
}
