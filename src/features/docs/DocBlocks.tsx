import { Link } from '@tanstack/react-router'
import { AlertTriangle, ArrowRight, Check, Sprout } from 'lucide-react'
import { GradeBadge } from '@/components/grade'
import { PAGE_ACCESS, ROLE_LABEL, type GuardedPage } from '@/auth/roles'
import type { Role } from '@/auth/types'
import { FACTORS, FACTOR_LABEL, FACTOR_SHORT, GRADES, THRESHOLDS } from '@/lib/grading'
import { cn } from '@/lib/utils'
import { ModelViewer } from './prototype/ModelViewer'
import { RChalkFigure } from './RChalkFigure'
import type { Block } from './content'

const PROSE = 'max-w-[68ch] text-base leading-relaxed text-fg/85'

export function DocBlock({ block: b }: { block: Block }) {
  switch (b.t) {
    case 'p':
      return <p className={PROSE}>{b.text}</p>
    case 'h2':
      return (
        <h2 id={b.id} className="scroll-mt-32 pt-6 font-serif text-2xl leading-snug sm:text-[1.75rem]">
          {b.text}
        </h2>
      )
    case 'list':
      return (
        <ul className={cn(PROSE, 'list-disc space-y-2 pl-5 marker:text-gold')}>
          {b.items.map((x) => (
            <li key={x} className="pl-1">
              {x}
            </li>
          ))}
        </ul>
      )
    case 'steps':
      return (
        <ol className={cn(PROSE, 'space-y-3')}>
          {b.items.map((x, i) => (
            <li key={x} className="flex gap-4">
              <span className="w-5 shrink-0 text-right font-serif text-lg leading-[1.6rem] text-primary tabular-nums">{i + 1}</span>
              <span>{x}</span>
            </li>
          ))}
        </ol>
      )
    case 'code':
      return <pre className="max-w-3xl overflow-x-auto rounded-xl bg-forest p-4 font-mono text-[13px] leading-relaxed text-forest-fg">{b.text}</pre>
    case 'callout': {
      const tip = b.tone === 'tip'
      const Icon = tip ? Sprout : AlertTriangle
      return (
        <aside className={cn('max-w-[68ch] border-l-2 py-1 pl-4', tip ? 'border-primary' : 'border-gold')}>
          <p className="flex items-center gap-2 font-semibold text-fg">
            <Icon className={cn('size-4 shrink-0', tip ? 'text-primary' : 'text-gold')} aria-hidden />
            {b.title}
          </p>
          <p className="mt-1 text-[15px] leading-relaxed text-fg-muted">{b.text}</p>
        </aside>
      )
    }
    case 'links':
      return (
        <ul className="max-w-[68ch] border-t border-border">
          {b.items.map((l) => (
            <li key={l.title} className="border-b border-border">
              <Link to="/docs/$slug" viewTransition={false} params={{ slug: l.to }} className="group flex items-center gap-4 py-4">
                <span className="min-w-0 flex-1">
                  <span className="block font-serif text-lg group-hover:text-primary">{l.title}</span>
                  <span className="mt-0.5 block text-[15px] text-fg-muted">{l.text}</span>
                </span>
                <ArrowRight
                  className="size-4 shrink-0 text-fg-muted transition-transform group-hover:translate-x-0.5 group-hover:text-primary motion-reduce:transition-none"
                  aria-hidden
                />
              </Link>
            </li>
          ))}
        </ul>
      )
    case 'table':
      return <DocTable head={b.head} rows={b.rows} caption={b.caption} />
    case 'roleAccess':
      return <RoleAccess />
    case 'gradeTable':
      return <GradeTable />
    case 'rchalk':
      return <RChalkFigure />
    case 'model':
      return <ModelViewer />
  }
}

/** First column reads as code (endpoints, field names). Becomes a stacked list on phones. */
function DocTable({ head, rows, caption }: { head: string[]; rows: string[][]; caption?: string }) {
  return (
    <figure className="max-w-3xl">
      <table className="hidden w-full text-left text-[15px] sm:table">
        <thead>
          <tr className="border-b border-fg/20">
            {head.map((h) => (
              <th key={h} scope="col" className="py-2 pr-4 text-sm font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="border-b border-border align-top">
              {r.map((c, i) => (
                <td
                  key={i}
                  className={cn('py-2.5 pr-4', i === 0 ? 'font-mono text-[13px] whitespace-nowrap text-fg' : 'text-fg/80', i === 2 && 'font-mono text-[13px] text-fg-muted')}
                >
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="divide-y divide-border border-y border-border sm:hidden">
        {rows.map((r) => (
          <div key={r[0]} className="py-3">
            <dt className="font-mono text-[13px] [overflow-wrap:anywhere]">{r[0]}</dt>
            {r.slice(1).map((c, i) => (
              <dd key={i} className={cn('mt-1', i === 1 ? 'font-mono text-[12px] text-fg-muted' : 'text-[15px] text-fg/80')}>
                {c}
              </dd>
            ))}
          </div>
        ))}
      </dl>
      {caption && <figcaption className="mt-2 text-sm text-fg-muted">{caption}</figcaption>}
    </figure>
  )
}

/** Plain names for the guarded pages. Typed against PAGE_ACCESS, so adding a page there fails the build until it is named here. */
const PAGE_NAME: Record<GuardedPage, string> = {
  '/results': 'Results',
  '/scans': 'Scan detail',
  '/devices': 'Devices',
  '/analytics': 'Analytics',
  '/test-grading': 'Test grading',
  '/suggestions': 'Suggestions',
  '/tasks': 'Evaluation tasks',
  '/profile': 'Profile',
  '/users': 'Users',
}
const ROLES = Object.keys(ROLE_LABEL) as Role[]
const PAGES = Object.keys(PAGE_ACCESS) as GuardedPage[]
const allowed = (role: Role, page: GuardedPage) => (PAGE_ACCESS[page] as readonly Role[]).includes(role)

function RoleAccess() {
  return (
    <figure className="max-w-3xl">
      <table className="hidden w-full text-left text-[15px] sm:table">
        <thead>
          <tr className="border-b border-fg/20">
            <th scope="col" className="py-2 pr-4 text-sm font-semibold">
              Page
            </th>
            {ROLES.map((r) => (
              <th key={r} scope="col" className="px-2 py-2 text-center text-sm font-semibold">
                {ROLE_LABEL[r]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PAGES.map((p) => (
            <tr key={p} className="border-b border-border">
              <th scope="row" className="py-2.5 pr-4 font-normal text-fg/85">
                {PAGE_NAME[p]}
              </th>
              {ROLES.map((r) => (
                <td key={r} className="px-2 py-2.5 text-center">
                  {allowed(r, p) ? (
                    <Check className="mx-auto size-4 text-primary" aria-label="Yes" />
                  ) : (
                    <span className="text-fg-muted/50" aria-label="No">
                      –
                    </span>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="divide-y divide-border border-y border-border sm:hidden">
        {ROLES.map((r) => (
          <div key={r} className="py-3">
            <dt className="font-semibold">{ROLE_LABEL[r]}</dt>
            <dd className="mt-1 text-[15px] text-fg/80">
              {PAGES.filter((p) => allowed(r, p))
                .map((p) => PAGE_NAME[p])
                .join(', ')}
            </dd>
          </div>
        ))}
      </dl>
      <figcaption className="mt-2 text-sm text-fg-muted">Read from the dashboard’s own access rules, so it is always current.</figcaption>
    </figure>
  )
}

function GradeTable() {
  return (
    <figure className="max-w-3xl">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[15px]">
          <thead>
            <tr className="border-b border-fg/20">
              <th scope="col" className="py-2 pr-3 text-sm font-semibold">
                Grade
              </th>
              {FACTORS.map((f) => (
                <th key={f} scope="col" className="px-1.5 py-2 text-right text-sm font-semibold sm:px-2">
                  <span className="capitalize sm:hidden">{FACTOR_SHORT[f]}</span>
                  <span className="hidden sm:inline">{FACTOR_LABEL[f]}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {GRADES.map((g) => (
              <tr key={g} className="border-b border-border">
                <th scope="row" className="py-2 pr-3 font-normal">
                  <GradeBadge grade={g} short />
                </th>
                {FACTORS.map((f) => (
                  <td key={f} className="px-1.5 py-2 text-right font-geist text-sm tabular-nums sm:px-2 sm:text-[15px]">
                    {g === 'off' ? <span className="text-fg-muted">–</span> : `${THRESHOLDS[g][f]}%`}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <figcaption className="mt-2 text-sm text-fg-muted">
        Most allowed per factor, by weight, from PNS/BAFS 290:2025, Table 2. A sample is Off-Grade when any factor is over its Grade 5 limit.
      </figcaption>
    </figure>
  )
}
