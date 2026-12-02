import { useMemo, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ChevronDown, Save, X } from 'lucide-react'
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import { getScan, saveCorrections } from '@/api'
import type { GrainLabel, Scan } from '@/api/types'
import { PageBody, Topbar } from '@/components/layout/AppShell'
import { GrainCrop, GrainImage, type ImageMode } from '@/components/GrainImage'
import { GradeBadge, GradeLadder, PendingGrade } from '@/components/grade'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardHeader, ErrorState, Skeleton, Tabs } from '@/components/ui/primitives'
import { FACTORS, FACTOR_LABEL, GRADE_LABEL, THRESHOLDS, gradeForFactor, nextBetterGrade, type Factor } from '@/lib/grading'
import { cn, fmtFull, shortId } from '@/lib/utils'
import { chartTooltip } from '@/features/analytics/chartTheme'

const LABELS: GrainLabel[] = ['clear', 'broken', 'chalky', 'brewers', 'discolored', 'red']

export default function ScanDetailPage() {
  const { scanId } = useParams({ from: '/app/scans/$scanId' })
  const { data: scan, isLoading, error, refetch } = useQuery({ queryKey: ['scan', scanId], queryFn: () => getScan(scanId) })

  return (
    <>
      <Topbar title="Scan detail" breadcrumb={[{ label: 'Results', to: '/results' }, { label: 'Scan detail' }]} />
      <PageBody>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-[11px] text-fg-muted">
              Results / <span className="font-mono">{shortId(scanId, 24)}</span>
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl">Scan detail</h2>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/results" search={{ tab: 'all' }}>
              <ArrowLeft /> Back to results
            </Link>
          </Button>
        </div>
        {isLoading ? (
          <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
            <Skeleton className="aspect-square" />
            <Skeleton className="h-96" />
          </div>
        ) : error || !scan ? (
          <ErrorState title="Couldn’t load this scan" body={(error as Error)?.message} onRetry={() => refetch()} />
        ) : (
          <ScanDetail scan={scan} />
        )}
      </PageBody>
    </>
  )
}

function ScanDetail({ scan }: { scan: Scan }) {
  const qc = useQueryClient()
  const [mode, setMode] = useState<ImageMode>('annotated')
  const [batch, setBatch] = useState(0)
  const [pending, setPending] = useState<Record<number, GrainLabel>>({})

  const onSaved = (s: Scan) => {
    qc.setQueryData(['scan', s.id], s)
    qc.invalidateQueries({ queryKey: ['scans'] })
    qc.invalidateQueries({ queryKey: ['results-summary'] })
  }
  const save = useMutation({
    mutationFn: () =>
      saveCorrections(
        scan.id,
        Object.entries(pending).map(([g, to]) => ({ grain: +g, to })),
      ),
    onSuccess: (s) => {
      setPending({})
      onSaved(s)
    },
  })

  const selectGrain = (grain: number) => {
    const det = scan.detections.find((d) => d.grain === grain)
    if (!det || !scan.factors) return
    setPending((p) => (grain in p ? p : { ...p, [grain]: det.label === 'clear' ? 'chalky' : 'clear' }))
  }

  const lowConfidence = useMemo(() => [...scan.detections].sort((a, b) => a.confidence - b.confidence).slice(0, 4), [scan.detections])
  const sizeBins = useMemo(() => {
    const bins = Array.from({ length: 8 }, (_, i) => ({ bin: `${(3 + i * 0.5).toFixed(1)}–${(3.5 + i * 0.5).toFixed(1)}`, count: 0 }))
    for (const d of scan.detections) {
      const i = Math.min(7, Math.max(0, Math.floor((d.lengthMm - 3) / 0.5)))
      bins[i]!.count++
    }
    return bins
  }, [scan.detections])

  const pendingCount = Object.keys(pending).length

  return (
    <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr] lg:items-start">
      {/* Left column */}
      <div className="space-y-4">
        <Card className="p-3">
          <Tabs
            value={mode}
            onChange={setMode}
            className="mb-3 rounded-lg bg-surface-2 p-1"
            items={[
              { value: 'annotated', label: 'Annotated' },
              { value: 'raw', label: 'Raw' },
              { value: 'ir', label: 'IR' },
              { value: 'annotatedIr', label: 'Annotated IR' },
            ]}
          />
          <div className="aspect-square overflow-hidden rounded-lg bg-forest">
            {scan.detections.length ? (
              <GrainImage
                detections={scan.detections}
                seed={scan.seed + batch}
                mode={mode}
                selected={Number(Object.keys(pending).at(-1)) || null}
                onSelect={scan.factors ? selectGrain : undefined}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-forest-fg/70">
                {scan.status === 'failed' ? 'Capture failed — no image available' : 'Image not processed yet'}
              </div>
            )}
          </div>
          {mode.startsWith('annotated') && scan.factors && <p className="mt-2 text-[11px] text-fg-muted">Tip: tap a bounding box to reclassify that grain.</p>}
          <div className="scrollbar-none mt-3 flex gap-2 overflow-x-auto">
            {Array.from({ length: scan.batches }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setBatch(i)}
                className={cn('w-24 shrink-0 overflow-hidden rounded-md border-2 text-left', batch === i ? 'border-gold' : 'border-transparent opacity-80')}
                aria-label={`Batch ${i + 1}`}
              >
                <div className="aspect-[4/3]">
                  <GrainImage detections={scan.detections} seed={scan.seed + i} mode={i === 0 ? 'annotated' : 'raw'} light={i > 0} />
                </div>
                <div className="bg-forest px-1.5 py-0.5 text-[10px] text-forest-fg">Batch {i + 1}</div>
              </button>
            ))}
          </div>
        </Card>

        {lowConfidence.length > 0 && (
          <Card>
            <CardHeader
              title={<span className="font-sans text-sm font-semibold">Low-confidence grains</span>}
              actions={<Badge tone="gold">{lowConfidence.length} grains</Badge>}
              className="pb-2"
            />
            <div className="grid grid-cols-2 gap-3 px-4 pb-4 sm:grid-cols-4">
              {lowConfidence.map((d) => (
                <div key={d.grain}>
                  <div className="relative aspect-[2/1] overflow-hidden rounded-md">
                    <GrainCrop detection={d} seed={scan.seed} />
                    <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] text-white">
                      <span className="text-gold">{d.label}</span> {Math.round(d.confidence * 100)}%
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-fg-muted">
                    Grain #{d.grain}
                    {scan.factors && (
                      <button type="button" className="rounded bg-muted px-1.5 py-0.5 font-medium text-fg" onClick={() => selectGrain(d.grain)}>
                        Review
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {scan.detections.length > 0 && (
          <Card>
            <CardHeader
              title={<span className="font-sans text-sm font-semibold">Grain size distribution</span>}
              actions={<Badge tone="outline">length (mm)</Badge>}
              className="pb-0"
            />
            <div className="h-48 px-2 pb-3">
              <ResponsiveContainer>
                <BarChart data={sizeBins} margin={{ top: 16, right: 8, left: 8, bottom: 0 }}>
                  <XAxis dataKey="bin" tick={{ fontSize: 10, fill: 'var(--fg-muted)' }} axisLine={false} tickLine={false} interval={0} />
                  <Tooltip {...chartTooltip} cursor={{ fill: 'var(--muted)' }} />
                  <Bar dataKey="count" name="Grains" radius={[3, 3, 0, 0]}>
                    {sizeBins.map((b, i) => (
                      <Cell key={b.bin} fill={i === 7 ? 'var(--gold)' : i >= 2 && i <= 4 ? 'var(--primary)' : 'var(--grade-2)'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}
      </div>

      {/* Right column */}
      <div className="space-y-4">
        <Card className="p-4 sm:p-5">
          {/* No manual grade override: grades only change through grain corrections, which become training labels for the model. */}
          <h3 className="font-serif text-4xl">{scan.grade ? GRADE_LABEL[scan.grade] : <PendingGrade status={scan.status} />}</h3>
          <p className="mt-2 text-xs text-fg-muted">
            Limiting factor: <b className="text-fg">{scan.limitingFactor ?? '—'}</b> · Total grains: <b className="text-fg">{scan.totalGrains}</b> · Size:{' '}
            <b className="text-fg">{scan.sizeClass}</b> · Estimate: <b className="text-fg">{scan.estimate}</b>
          </p>
          <div className="eyebrow mt-5 mb-2">PNS grade ladder</div>
          <GradeLadder current={scan.grade} />
          {scan.factors && (
            <>
              <div className="eyebrow mt-5 mb-2">Factor breakdown</div>
              <div className="space-y-2">
                {FACTORS.map((f) => (
                  <FactorRow key={f} factor={f} value={scan.factors![f]} limiting={scan.limitingFactor === f} />
                ))}
              </div>
            </>
          )}
        </Card>

        <ThresholdsTable scan={scan} />

        {scan.grade && (
          <p className="flex items-center gap-2 text-xs text-fg-muted">
            Assigned grade: <GradeBadge grade={scan.grade} />
          </p>
        )}

        {scan.factors && (
          <Card>
            <CardHeader
              title={<span className="font-sans text-sm font-semibold">Grain corrections</span>}
              actions={<Badge tone="green">{pendingCount} pending</Badge>}
              className="pb-3"
            />
            <div className="space-y-2 px-4 pb-4">
              {pendingCount === 0 && (
                <p className="rounded-md bg-surface-2 p-3 text-xs text-fg-muted">
                  No pending corrections. Click a bounding box in the Annotated view, or “Review” on a low-confidence grain.
                </p>
              )}
              {Object.entries(pending).map(([g, to]) => {
                const det = scan.detections.find((d) => d.grain === +g)!
                return (
                  <div key={g} className="flex flex-wrap items-center gap-3 rounded-lg bg-primary p-3 text-primary-fg">
                    <span className="rounded bg-black/20 px-1.5 py-0.5 text-[10px]">#{g}</span>
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="font-semibold">Grain #{g}</div>
                      <div className="opacity-80">current: {det.label}</div>
                    </div>
                    <label className="flex items-center gap-2 rounded-md bg-surface px-2 text-[11px] text-fg">
                      Reclassify to:
                      <select
                        value={to}
                        onChange={(e) => setPending((p) => ({ ...p, [g]: e.target.value as GrainLabel }))}
                        className="h-8 bg-transparent font-semibold outline-none"
                        aria-label={`Reclassify grain ${g}`}
                      >
                        {LABELS.map((l) => (
                          <option key={l} value={l}>
                            {l}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      aria-label="Remove correction"
                      onClick={() =>
                        setPending((p) => {
                          const n = { ...p }
                          delete n[+g]
                          return n
                        })
                      }
                      className="opacity-70 hover:opacity-100"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                )
              })}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button size="sm" disabled={!pendingCount || save.isPending} onClick={() => save.mutate()}>
                  <Save /> {save.isPending ? 'Saving…' : `Save ${pendingCount} correction(s)`}
                </Button>
                <span className="text-[11px] text-fg-muted">Grade is recalculated after saving.</span>
              </div>
            </div>
          </Card>
        )}

        <Card>
          <CardHeader
            title={<span className="font-sans text-sm font-semibold">Correction history</span>}
            actions={<span className="text-xs text-fg-muted">{scan.corrections.length} entries</span>}
            className="pb-3"
          />
          <ol className="space-y-3 px-4 pb-4">
            {scan.corrections.length === 0 && <li className="text-xs text-fg-muted">No corrections yet.</li>}
            {scan.corrections.map((c) => (
              <li key={c.id} className="flex gap-3">
                <span className="mt-1.5 size-2 shrink-0 rounded-full bg-gold" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap justify-between gap-2 text-xs">
                    <span className="font-semibold">Grain reclassification</span>
                    <span className="text-fg-muted">{fmtFull(c.at)}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-fg-muted">
                    Grain #{c.grain}
                    <Badge tone="outline">{c.from}</Badge>→<Badge tone="gold">{c.to}</Badge>
                    <Badge tone="outline">before: {GRADE_LABEL[c.gradeBefore]}</Badge>→<Badge tone="outline">after: {GRADE_LABEL[c.gradeAfter]}</Badge>
                    <span>by {c.by}</span>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  )
}

function FactorRow({ factor, value, limiting }: { factor: Factor; value: number; limiting: boolean }) {
  const g = gradeForFactor(factor, value)
  const better = nextBetterGrade(g)
  const within = g === 'premium'
  const scaleMax = THRESHOLDS.g5[factor] * 1.15
  const premiumMark = (THRESHOLDS.premium[factor] / scaleMax) * 100
  const tone = within ? 'green' : limiting ? 'gold' : 'red'
  const barColor = within ? 'var(--grade-2)' : limiting ? 'var(--grade-3)' : 'var(--grade-5)'
  return (
    <div
      className={cn('rounded-lg border px-3 py-2', within ? 'border-primary/30 bg-primary/5' : limiting ? 'border-gold/50 bg-gold/10' : 'border-danger/30 bg-danger/5')}
      style={{ borderLeftWidth: 3, borderLeftColor: barColor }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-2 font-semibold">
          {FACTOR_LABEL[factor]}
          <Badge tone={tone} className="h-5 text-[10px]">
            {within ? 'within Premium' : limiting ? 'limiting factor' : 'above limit'}
          </Badge>
        </span>
        <span className="text-fg-muted">
          <b className="text-fg tabular-nums">{value.toFixed(2)}%</b>
          {better ? (
            <>
              {' '}
              / {GRADE_LABEL[better]} ≤{THRESHOLDS[better][factor]}% <b className="text-danger">+{(value - THRESHOLDS[better][factor]).toFixed(2)}% above</b>
            </>
          ) : (
            <> / Premium ≤{THRESHOLDS.premium[factor]}%</>
          )}
        </span>
      </div>
      <div className="relative mt-2 h-1.5 rounded-full bg-muted">
        <div className="h-full rounded-full" style={{ width: `${Math.min(100, (value / scaleMax) * 100)}%`, background: barColor }} />
        <span className="absolute top-[-2px] h-2.5 w-px bg-fg/50" style={{ left: `${premiumMark}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-fg-muted">
        <span>Premium ≤{THRESHOLDS.premium[factor]}%</span>
        {g !== 'premium' && g !== 'off' && (
          <span>
            {GRADE_LABEL[g]} ≤{THRESHOLDS[g][factor]}%
          </span>
        )}
      </div>
    </div>
  )
}

function ThresholdsTable({ scan }: { scan: Scan }) {
  const [open, setOpen] = useState(true)
  const cols = ['premium', 'g1', 'g2', 'g3'] as const
  return (
    <Card>
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full flex-wrap items-center justify-between gap-2 p-4 text-left" aria-expanded={open}>
        <span className="font-serif text-base">PNS/BAFS 290:2025 thresholds</span>
        <span className="flex items-center gap-1.5">
          <span className="hidden gap-1.5 sm:flex">
            <GradeBadge grade="premium" />
            {scan.grade && scan.grade !== 'premium' && <GradeBadge grade={scan.grade} />}
          </span>
          <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} />
        </span>
      </button>
      {open && (
        <div className="overflow-x-auto px-4 pb-4">
          <table className="w-full min-w-[460px] text-xs">
            <thead>
              <tr className="eyebrow border-b border-border text-left">
                <th className="py-2 font-semibold">Parameter</th>
                <th className="py-2 text-right font-semibold">Your value</th>
                {cols.map((c) => (
                  <th key={c} className="py-2 text-right font-semibold">
                    {c === 'premium' ? 'Premium' : `Grade ${c.slice(1)}`} ≤
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {FACTORS.map((f) => {
                const v = scan.factors?.[f]
                const lim = scan.limitingFactor === f
                return (
                  <tr key={f} className={cn('border-b border-border last:border-0', lim && 'bg-gold/10')}>
                    <td className="py-2.5">
                      {FACTOR_LABEL[f]} {lim && <span className="text-[10px] text-fg-muted">← limiting</span>}
                    </td>
                    <td className={cn('py-2.5 text-right font-semibold tabular-nums', v != null && v > THRESHOLDS.g1[f] && 'text-danger')}>
                      {v != null ? `${v.toFixed(2)}%` : '—'}
                    </td>
                    {cols.map((c) => (
                      <td key={c} className="py-2.5 text-right text-fg-muted tabular-nums">
                        {THRESHOLDS[c][f]}%
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
