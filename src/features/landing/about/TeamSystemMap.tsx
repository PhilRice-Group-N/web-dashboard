import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { DuotonePhoto } from './DuotonePhoto'
import { LINK_VERB, PARTS, TEAM, type Link, type Member, type PartId } from './team'

type Active = { kind: 'person'; name: string } | { kind: 'part'; id: PartId } | null
interface Line {
  key: string
  member: string
  part: PartId
  link: Link
  d: string
}

const list = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`)
const partName = (id: PartId) => PARTS.find((p) => p.id === id)!.name.toLowerCase()

function describePerson(m: Member) {
  const by = (l: Link) => (Object.entries(m.parts) as [PartId, Link][]).filter(([, v]) => v === l).map(([k]) => k)
  const out: string[] = []
  const builds = by('builds')
  if (builds.length) out.push(`builds the ${list(builds.map(partName))}`)
  if (by('leads').length) out.push('leads the project across every part')
  if (by('tests').length) out.push(by('tests').length + builds.length === PARTS.length ? 'tests the whole system' : `tests the ${list(by('tests').map(partName))}`)
  return `${m.name} ${list(out)}.`
}

/**
 * Interactive "who built what": team cards (duotone photos) connected to the four system parts.
 * Hover (or tap) a person to light up their parts, or a part to light up its people.
 * Connector lines are drawn on wide screens only, where both rows are single lines.
 */
export function TeamSystemMap() {
  const [hover, setHover] = useState<Active>(null)
  const [pinned, setPinned] = useState<Active>(null)
  const active = hover ?? pinned
  const wrap = useRef<HTMLDivElement>(null)
  const personEls = useRef(new Map<string, HTMLElement>())
  const partEls = useRef(new Map<PartId, HTMLElement>())
  const [lines, setLines] = useState<Line[]>([])

  const measure = useCallback(() => {
    const root = wrap.current
    if (!root || !matchMedia('(min-width: 1024px)').matches) return setLines([])
    const o = root.getBoundingClientRect()
    const next: Line[] = []
    for (const m of TEAM) {
      const a = personEls.current.get(m.name)?.getBoundingClientRect()
      if (!a) continue
      for (const [part, link] of Object.entries(m.parts) as [PartId, Link][]) {
        const b = partEls.current.get(part)?.getBoundingClientRect()
        if (!b) continue
        const x1 = a.left + a.width / 2 - o.left
        const y1 = a.bottom - o.top
        const x2 = b.left + b.width / 2 - o.left
        const y2 = b.top - o.top
        const dy = (y2 - y1) / 2
        next.push({ key: `${m.name}-${part}`, member: m.name, part, link, d: `M${x1} ${y1} C${x1} ${y1 + dy} ${x2} ${y2 - dy} ${x2} ${y2}` })
      }
    }
    setLines(next)
  }, [])

  useLayoutEffect(() => {
    measure()
    const ro = new ResizeObserver(measure)
    if (wrap.current) ro.observe(wrap.current)
    return () => ro.disconnect()
  }, [measure])

  const linkOf = (m: Member, part: PartId) => m.parts[part]
  const personLit = (m: Member) => !active || (active.kind === 'person' ? active.name === m.name : !!linkOf(m, active.id))
  const partLit = (id: PartId) => !active || (active.kind === 'part' ? active.id === id : !!TEAM.find((m) => m.name === active.name)?.parts[id])
  const lineOn = (l: Line) => active && (active.kind === 'person' ? active.name === l.member : active.id === l.part)

  const toggle = (a: NonNullable<Active>) => setPinned((p) => (p && JSON.stringify(p) === JSON.stringify(a) ? null : a))
  // Hover/focus preview only for mouse and keyboard; touch uses tap-to-pin (touch has no "leave").
  const hoverProps = (a: NonNullable<Active>) => ({
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === 'mouse' && setHover(a),
    onPointerLeave: (e: React.PointerEvent) => e.pointerType === 'mouse' && setHover(null),
    onFocus: (e: React.FocusEvent<HTMLElement>) => e.currentTarget.matches(':focus-visible') && setHover(a),
    onBlur: () => setHover(null),
    onClick: () => toggle(a),
  })

  let caption = 'Hover or tap a person to see what they work on — or a part to see who builds it.'
  if (active?.kind === 'person') caption = describePerson(TEAM.find((m) => m.name === active.name)!)
  if (active?.kind === 'part') {
    const p = PARTS.find((x) => x.id === active.id)!
    const groups = (['builds', 'leads', 'tests'] as Link[])
      .map((l) => [l, TEAM.filter((m) => linkOf(m, p.id) === l).map((m) => m.name)] as const)
      .filter(([, names]) => names.length)
    caption = groups.length ? `${p.name}: ${groups.map(([l, names]) => `${LINK_VERB[l].toLowerCase()} ${list(names)}`).join(' · ')}.` : `${p.name}: owner to be announced.`
  }

  return (
    <div ref={wrap} className="relative">
      {/* connectors */}
      <svg className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block" aria-hidden>
        {lines.map((l) => {
          const on = lineOn(l)
          return (
            <path
              key={l.key}
              d={l.d}
              fill="none"
              strokeLinecap="round"
              strokeWidth={on ? 2.25 : 1.25}
              strokeDasharray={l.link === 'builds' ? undefined : '4 5'}
              stroke={l.link === 'builds' ? 'var(--primary)' : 'var(--gold)'}
              className="transition-[opacity,stroke-width] duration-300"
              opacity={on ? 1 : active ? 0.06 : 0.22}
            />
          )
        })}
      </svg>

      {/* people */}
      <div className="relative grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {TEAM.map((m) => {
          const lit = personLit(m)
          const focused = active?.kind === 'person' ? active.name === m.name : !!active && lit
          return (
            <button
              key={m.name}
              type="button"
              ref={(el) => void (el ? personEls.current.set(m.name, el) : personEls.current.delete(m.name))}
              aria-pressed={pinned?.kind === 'person' && pinned.name === m.name}
              {...hoverProps({ kind: 'person', name: m.name })}
              className={cn(
                'group overflow-hidden rounded-xl border bg-surface text-left shadow-sm transition-[opacity,transform,box-shadow,border-color] duration-300 outline-none focus-visible:ring-2 focus-visible:ring-primary',
                lit ? 'opacity-100' : 'opacity-40',
                focused ? '-translate-y-1 border-primary shadow-lg' : 'border-border hover:-translate-y-0.5',
              )}
            >
              {m.photo ? (
                <DuotonePhoto src={m.photo} alt={m.name} focus={m.focus} color={focused} className="aspect-square" />
              ) : (
                <div className="flex aspect-square items-center justify-center bg-forest font-serif text-4xl text-gold">{m.name.slice(0, 2)}</div>
              )}
              <div className="p-3.5">
                <div className="font-serif text-base">{m.name}</div>
                <div className="text-[11px] text-fg-muted">{m.fullName}</div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {m.roles.map((r) => (
                    <span key={r} className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-fg-muted">
                      {r}
                    </span>
                  ))}
                </div>
              </div>
            </button>
          )
        })}
      </div>

      <p className="relative my-6 min-h-10 text-center text-sm text-fg-muted lg:my-0 lg:flex lg:h-28 lg:items-center lg:justify-center" aria-live="polite">
        <span className="rounded-full bg-bg/90 px-3 py-1 lg:backdrop-blur">{caption}</span>
      </p>

      {/* system parts */}
      <div className="relative grid grid-cols-2 gap-3 lg:grid-cols-4">
        {PARTS.map((p) => {
          const lit = partLit(p.id)
          const focused = !!active && lit
          return (
            <button
              key={p.id}
              type="button"
              ref={(el) => void (el ? partEls.current.set(p.id, el) : partEls.current.delete(p.id))}
              aria-pressed={pinned?.kind === 'part' && pinned.id === p.id}
              {...hoverProps({ kind: 'part', id: p.id })}
              className={cn(
                'rounded-xl border bg-surface p-4 text-left transition-[opacity,box-shadow,border-color] duration-300 outline-none focus-visible:ring-2 focus-visible:ring-primary',
                lit ? 'opacity-100' : 'opacity-40',
                focused ? 'border-primary shadow-lg' : 'border-border',
              )}
            >
              <div className="flex items-center gap-2">
                <span className={cn('flex size-8 items-center justify-center rounded-lg transition-colors', focused ? 'bg-primary text-primary-fg' : 'bg-muted')}>
                  <p.icon className="size-4" />
                </span>
                <div className="min-w-0">
                  <div className="font-serif text-base leading-tight">{p.name}</div>
                  <div className="truncate font-mono text-[10px] text-fg-muted">{p.repo}</div>
                </div>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-fg-muted">{p.body}</p>
            </button>
          )
        })}
      </div>

      <div className="mt-5 flex flex-wrap justify-center gap-4 text-[11px] text-fg-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-5 rounded bg-primary" /> builds
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-5 border-t-2 border-dashed border-gold" /> tests / leads
        </span>
      </div>
    </div>
  )
}
