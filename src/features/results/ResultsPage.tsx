import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Calendar, ChevronLeft, ChevronRight, Cpu, Download, Layers, Search, Sprout } from 'lucide-react'
import { HIGH_CHALK_PCT, REPLAY_DEVICE_ID, getResultsSummary, listDemoDevices, listScans } from '@/api'
import { listAllCultivars } from '@/api/capture'
import type { ResultsQuery, Scan, ScanStatus } from '@/api/types'
import { PageBody, Topbar } from '@/components/layout/AppShell'
import { ChalkPct, GradeBadge, PendingGrade } from '@/components/grade'
import { Button } from '@/components/ui/button'
import { Card, EmptyState, Figure, Input, QueryError, Select, Skeleton, SummaryBand, Tabs } from '@/components/ui/primitives'
import { FACTOR_LABEL, GRADE_LABEL } from '@/lib/grading'
import { cultivarLabel } from '@/lib/cultivar'
import { cn, downloadFile, fmtDateTime, shortId, toCsv } from '@/lib/utils'
import { useUi } from '@/store'
import { ScanPreview } from './ScanPreview'

export default function ResultsPage() {
  const { tab = 'all' } = useSearch({ from: '/app/results' })
  const navigate = useNavigate({ from: '/results' })
  const region = useUi((s) => s.region)
  const [search, setSearch] = useState('')
  const [deviceId, setDeviceId] = useState('all')
  const [cultivarId, setCultivarId] = useState('all')
  const [chalk, setChalk] = useState<ResultsQuery['chalk']>('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [preview, setPreview] = useState<Scan | null>(null)

  const query: ResultsQuery = { tab, search, deviceId, cultivarId: cultivarId === 'all' ? undefined : cultivarId, chalk, region, from: from || undefined, to: to || undefined }
  const { data: scans, isLoading, error, refetch } = useQuery({ queryKey: ['scans', query], queryFn: () => listScans(query), placeholderData: (p) => p })

  // Pagination (client-side for now; the API will take ?page=&pageSize= later).
  const [page, setPage] = useState(1)
  const queryHash = JSON.stringify(query)
  useEffect(() => setPage(1), [queryHash])
  const pageCount = Math.max(1, Math.ceil((scans?.length ?? 0) / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const rows = scans?.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE) ?? []
  const { data: summary } = useQuery({ queryKey: ['results-summary', region], queryFn: () => getResultsSummary(region) })
  const { data: devices } = useQuery({ queryKey: ['devices', 'demo'], queryFn: listDemoDevices })
  const { data: cultivars } = useQuery({ queryKey: ['cultivars'], queryFn: listAllCultivars })
  const deviceName = useMemo(() => Object.fromEntries((devices ?? []).map((d) => [d.id, d.name])), [devices])

  const exportCsv = () => {
    if (!scans) return
    downloadFile(
      `scans-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv(
        scans.map((s) => ({
          id: s.id,
          status: s.status,
          captured_at: s.capturedAt,
          device: deviceName[s.deviceId] ?? (s.deviceId === REPLAY_DEVICE_ID ? 'dataset replay' : s.deviceId),
          operator: s.operator,
          cultivar_nsic_code: s.cultivar?.nsic_code ?? '',
          cultivar_name: s.cultivar?.common_name ?? '',
          model_config: s.model.config,
          method: s.model.method,
          model_version: s.model.version,
          kernels: s.chalk?.kernel_count ?? '',
          chalky_count: s.chalk?.chalky_count ?? '',
          count_chalky_pct: s.chalk ? +s.chalk.count_chalky_pct.toFixed(2) : '',
          mean_r_chalk: s.chalk ? +s.chalk.mean_r_chalk.toFixed(4) : '',
          threshold: s.chalk?.threshold ?? '',
          est_pns_grade: s.grade ? GRADE_LABEL[s.grade] : '',
          est_limiting_factor: s.limitingFactor ?? '',
          ...Object.fromEntries(Object.entries(s.factors ?? {}).map(([f, v]) => [`est_${f}_pct`, v])),
          paddy: s.paddyCount,
          foreign_matter: s.foreignCount,
        })),
      ),
    )
  }

  return (
    <>
      <Topbar title="Results" subtitle="Chalkiness results from every device in your fleet." />
      <PageBody>
        <Summary summary={summary} />

        <Card>
          <div className="border-b border-border px-3 pt-3 sm:px-4">
            <Tabs
              value={tab}
              onChange={(t) => navigate({ search: { tab: t } })}
              className="pb-3"
              items={[
                { value: 'all', label: 'All results' },
                {
                  value: 'attention',
                  label: (
                    <>
                      Needs attention
                      {summary && <span className="text-danger tabular-nums">{summary.attentionCount}</span>}
                    </>
                  ),
                },
              ]}
            />
          </div>

          <div className="flex flex-col gap-2 p-3 sm:flex-row sm:flex-wrap sm:items-center sm:p-4">
            <div className="relative sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-muted" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search operator, cultivar, device, model…"
                className="h-9 pl-9 text-xs"
                aria-label="Search results"
              />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <label className="relative flex items-center">
                <Cpu className="pointer-events-none absolute left-3 z-10 size-3.5 text-fg-muted" />
                <Select
                  value={deviceId}
                  onChange={(e) => setDeviceId(e.target.value)}
                  className="w-full sm:w-40 [&_select]:h-9 [&_select]:pl-8 [&_select]:text-xs"
                  aria-label="Device"
                >
                  <option value="all">All devices</option>
                  {devices?.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="relative flex items-center">
                <Sprout className="pointer-events-none absolute left-3 z-10 size-3.5 text-fg-muted" />
                <Select
                  value={cultivarId}
                  onChange={(e) => setCultivarId(e.target.value)}
                  className="w-full sm:w-44 [&_select]:h-9 [&_select]:pl-8 [&_select]:text-xs"
                  aria-label="Cultivar"
                >
                  <option value="all">All cultivars</option>
                  {cultivars?.map((c) => (
                    <option key={c.cultivar_id} value={c.cultivar_id}>
                      {cultivarLabel(c)}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="relative flex items-center">
                <Layers className="pointer-events-none absolute left-3 z-10 size-3.5 text-fg-muted" />
                <Select
                  value={chalk}
                  onChange={(e) => setChalk(e.target.value as ResultsQuery['chalk'])}
                  className="w-full sm:w-40 [&_select]:h-9 [&_select]:pl-8 [&_select]:text-xs"
                  aria-label="Chalky share"
                >
                  <option value="all">Any chalkiness</option>
                  <option value="low">Under 5% chalky</option>
                  <option value="mid">5 to {HIGH_CHALK_PCT}% chalky</option>
                  <option value="high">{HIGH_CHALK_PCT}%+ chalky</option>
                </Select>
              </label>
              <DateRange from={from} to={to} onChange={(f, t) => (setFrom(f), setTo(t))} />
            </div>
            <Button size="sm" className="sm:ml-auto" onClick={exportCsv} disabled={!scans?.length}>
              <Download /> Export
            </Button>
          </div>

          {isLoading && !scans ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-11" />
              ))}
            </div>
          ) : error && !scans ? (
            <div className="p-4">
              <QueryError error={error} what="results" onRetry={() => refetch()} />
            </div>
          ) : !scans?.length ? (
            <div className="p-4">
              <EmptyState title="No scans match these filters" body="Try clearing the search or widening the date range." />
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-y border-border text-left text-fg-muted">
                      {['Chalky kernels', 'Mean R_chalk', 'Est. PNS grade', 'Status', 'Model', 'Device', 'Operator', 'Cultivar', 'Captured'].map((h) => (
                        <th key={h} className="px-4 py-2.5 font-medium whitespace-nowrap first:pl-5">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((s) => (
                      <tr
                        key={s.id}
                        tabIndex={0}
                        onClick={() => setPreview(s)}
                        onKeyDown={(e) => e.key === 'Enter' && setPreview(s)}
                        className="cursor-pointer border-b border-border transition-colors last:border-0 hover:bg-surface-2 focus:bg-surface-2"
                      >
                        <td className="py-3 pr-4 pl-5 text-sm">{s.chalk ? <ChalkCell pct={s.chalk.count_chalky_pct} /> : <PendingGrade status={s.status} />}</td>
                        <td className="px-4 py-3 tabular-nums">{s.chalk ? s.chalk.mean_r_chalk.toFixed(3) : '—'}</td>
                        <td className="px-4 py-3" title={s.limitingFactor ? `Limited by ${FACTOR_LABEL[s.limitingFactor].toLowerCase()}` : undefined}>
                          {s.grade ? <GradeBadge grade={s.grade} est short /> : <span className="text-fg-muted">—</span>}
                        </td>
                        <td className="px-4 py-3">
                          <StatusText status={s.status} />
                        </td>
                        <td className="px-4 py-3 font-medium">{s.model.config ?? '—'}</td>
                        <td className="px-4 py-3 font-mono text-fg-muted" title={deviceName[s.deviceId]}>
                          {s.deviceId === REPLAY_DEVICE_ID ? <span className="font-sans">Replay</span> : shortId(s.deviceId)}
                        </td>
                        <td className="px-4 py-3">{s.operator}</td>
                        <td className="px-4 py-3 text-fg-muted">{cultivarLabel(s.cultivar)}</td>
                        <td className="px-4 py-3 whitespace-nowrap">{fmtDateTime(s.capturedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {/* Mobile cards */}
              <ul className="divide-y divide-border border-t border-border md:hidden">
                {rows.map((s) => (
                  <li key={s.id}>
                    <button type="button" onClick={() => setPreview(s)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-surface-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {s.chalk ? <ChalkCell pct={s.chalk.count_chalky_pct} /> : <PendingGrade status={s.status} />}
                          {s.grade && <GradeBadge grade={s.grade} est short />}
                        </div>
                        <div className="text-xs text-fg-muted">
                          {deviceName[s.deviceId] ?? shortId(s.deviceId)}, {s.operator}
                          {s.status !== 'graded' && (
                            <>
                              {', '}
                              <StatusText status={s.status} />
                            </>
                          )}
                        </div>
                        <div className="text-xs text-fg-muted tabular-nums">
                          {fmtDateTime(s.capturedAt)}
                          {s.chalk && <span className="ml-3">R_chalk {s.chalk.mean_r_chalk.toFixed(3)}</span>}
                        </div>
                      </div>
                      <ChevronRight className="size-4 text-fg-muted" />
                    </button>
                  </li>
                ))}
              </ul>
              <Pagination page={currentPage} pageCount={pageCount} total={scans.length} onChange={setPage} />
            </>
          )}
        </Card>
      </PageBody>
      <ScanPreview scan={preview} onClose={() => setPreview(null)} />
    </>
  )
}

const PAGE_SIZE = 15

type Summary = Awaited<ReturnType<typeof getResultsSummary>>

/** The fleet at a glance: the 7-day chalky share leads, the rest reads as a ledger beside it. */
function Summary({ summary }: { summary?: Summary }) {
  const offline = summary ? summary.totalDevices - summary.online : 0
  const delta = summary?.scansDelta ?? 0
  const scansNote = !summary ? undefined : delta === 0 ? 'Same as yesterday' : `${Math.abs(delta)} ${delta > 0 ? 'more' : 'fewer'} than yesterday`
  return (
    <SummaryBand
      label="Chalky kernels, last 7 days"
      value={summary?.avgChalkyPct != null ? <ChalkPct pct={summary.avgChalkyPct} className="font-normal" /> : <span className="text-fg-muted">–</span>}
      note={summary && `Across ${summary.recentRuns} runs. A kernel counts as chalky at R_chalk 0.50 or more.`}
    >
      <Figure label="Mean R_chalk" value={summary?.meanRChalk != null ? summary.meanRChalk.toFixed(3) : '–'} note="Chalky area ÷ kernel area" />
      <Figure label="Scans today" value={summary?.scansToday ?? '–'} note={scansNote} />
      <Figure
        label="Devices online"
        value={summary ? `${summary.online} of ${summary.totalDevices}` : '–'}
        note={summary ? offline === 0 ? 'All online' : <span className="text-warning">{offline} not active</span> : undefined}
      />
    </SummaryBand>
  )
}

/** Chalky share with a bar on a 0–20% scale; the tick marks the needs-attention line. */
function ChalkCell({ pct }: { pct: number }) {
  const SCALE = 20
  return (
    <span className="inline-flex items-center gap-3">
      <ChalkPct pct={pct} className="w-12 text-right" />
      <span className="relative h-1.5 w-16 rounded-full bg-muted" aria-hidden>
        <span className="absolute inset-y-0 left-0 rounded-full bg-current opacity-70" style={{ width: `${Math.min(pct / SCALE, 1) * 100}%`, color: chalkTone(pct) }} />
        <span className="absolute -inset-y-1 w-px bg-fg-muted" style={{ left: `${(HIGH_CHALK_PCT / SCALE) * 100}%` }} />
      </span>
    </span>
  )
}

const chalkTone = (pct: number) => (pct < 5 ? 'var(--grade-2)' : pct < HIGH_CHALK_PCT ? 'var(--gold)' : 'var(--danger)')

const STATUS_TEXT: Record<ScanStatus, { label: string; className: string }> = {
  graded: { label: 'Graded', className: 'text-fg-muted' },
  pending: { label: 'Pending', className: 'text-warning' },
  processing: { label: 'Processing', className: 'text-info' },
  failed: { label: 'Failed', className: 'text-danger font-medium' },
}

function StatusText({ status }: { status: ScanStatus }) {
  const s = STATUS_TEXT[status]
  return <span className={cn('whitespace-nowrap', s.className)}>{s.label}</span>
}

function Pagination({ page, pageCount, total, onChange }: { page: number; pageCount: number; total: number; onChange: (p: number) => void }) {
  const start = (page - 1) * PAGE_SIZE + 1
  const end = Math.min(total, page * PAGE_SIZE)
  // Compact page list: first, last, current ±1, with gaps.
  const pages = [...new Set([1, page - 1, page, page + 1, pageCount])].filter((p) => p >= 1 && p <= pageCount).sort((a, b) => a - b)
  return (
    <nav className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs" aria-label="Pagination">
      <span className="text-fg-muted">
        Showing{' '}
        <b className="text-fg">
          {start}–{end}
        </b>{' '}
        of <b className="text-fg">{total}</b>
      </span>
      <div className="flex items-center gap-1">
        <Button size="icon" variant="outline" className="size-8" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page">
          <ChevronLeft />
        </Button>
        {pages.map((p, i) => (
          <span key={p} className="flex items-center gap-1">
            {i > 0 && p - pages[i - 1]! > 1 && <span className="px-1 text-fg-muted">…</span>}
            <button
              type="button"
              onClick={() => onChange(p)}
              aria-current={p === page ? 'page' : undefined}
              className={`flex size-8 items-center justify-center rounded-lg text-xs font-medium tabular-nums transition-colors ${p === page ? 'bg-primary text-primary-fg' : 'hover:bg-muted'}`}
            >
              {p}
            </button>
          </span>
        ))}
        <Button size="icon" variant="outline" className="size-8" disabled={page >= pageCount} onClick={() => onChange(page + 1)} aria-label="Next page">
          <ChevronRight />
        </Button>
      </div>
    </nav>
  )
}

function DateRange({ from, to, onChange }: { from: string; to: string; onChange: (from: string, to: string) => void }) {
  const [open, setOpen] = useState(false)
  const label = from || to ? `${from || 'Any'} to ${to || 'today'}` : 'Date range'
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 w-full items-center gap-2 rounded-lg border border-border bg-surface px-3 text-xs whitespace-nowrap sm:w-auto"
        aria-expanded={open}
      >
        <Calendar className="size-3.5 text-fg-muted" />
        <span className="truncate">{label}</span>
      </button>
      {open && (
        <div className="absolute top-11 right-0 z-20 w-64 space-y-2 rounded-lg border border-border bg-surface p-3 shadow-md sm:left-0">
          <label className="block text-[11px] text-fg-muted">
            From
            <Input type="date" value={from} onChange={(e) => onChange(e.target.value, to)} className="mt-1 h-9 text-xs" />
          </label>
          <label className="block text-[11px] text-fg-muted">
            To
            <Input type="date" value={to} onChange={(e) => onChange(from, e.target.value)} className="mt-1 h-9 text-xs" />
          </label>
          <div className="flex justify-between pt-1">
            <Button size="sm" variant="ghost" onClick={() => onChange('', '')}>
              Clear
            </Button>
            <Button size="sm" onClick={() => setOpen(false)}>
              Done
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
