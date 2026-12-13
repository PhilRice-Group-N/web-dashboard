import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, ChevronDown, Download, Info } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { getScan } from '@/api'
import { fetchRunAssetObjectUrl } from '@/api/runs'
import type { ApiKernelRecord, Kernel, Scan } from '@/api/types'
import { PageBody, Topbar } from '@/components/layout/AppShell'
import { GrainCrop, GrainImage, type ImageMode } from '@/components/GrainImage'
import { ChalkPct, GradeBadge, GradeLadder, LABEL_COLOR, PendingGrade } from '@/components/grade'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardHeader, QueryError, Skeleton, Tabs } from '@/components/ui/primitives'
import { FACTORS, FACTOR_LABEL, GRADE_LABEL, THRESHOLDS, gradeForFactor, nextBetterGrade, type Factor } from '@/lib/grading'
import {
  BROKEN_LENGTH_RATIO,
  brokenCutoff,
  CHALKY_THRESHOLD,
  METHOD,
  MODEL_CONFIG,
  SWEEP_MAX,
  SWEEP_MIN,
  SWEEP_STEP,
  chalkiness,
  isBorderline,
  isBroken,
  kernelLabel,
  rChalkColor,
  registrationQuality,
  sweep,
  wholeKernelLength,
} from '@/lib/chalkiness'
import { cn, downloadFile, shortId, toCsv } from '@/lib/utils'
import { chartTooltip } from '@/features/analytics/chartTheme'

export default function ScanDetailPage() {
  const { scanId } = useParams({ from: '/app/scans/$scanId' })
  const {
    data: scan,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['scan', scanId],
    queryFn: () => getScan(scanId),
    // Queued or processing runs finish on the server; check again every few seconds until they do.
    refetchInterval: (q) => (q.state.data && (q.state.data.status === 'pending' || q.state.data.status === 'processing') ? 5_000 : false),
  })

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
          <div className="flex flex-wrap gap-2">
            {scan?.chalk && <ExportKernels scan={scan} />}
            <Button asChild variant="outline" size="sm">
              <Link to="/results" search={{ tab: 'all' }}>
                <ArrowLeft /> Back to results
              </Link>
            </Button>
          </div>
        </div>
        {isLoading ? (
          <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
            <Skeleton className="aspect-square" />
            <Skeleton className="h-96" />
          </div>
        ) : error || !scan ? (
          <QueryError error={error ?? new Error('This scan returned no data.')} what="this scan" onRetry={() => refetch()} />
        ) : scan.apiProvenance ? (
          <ApiScanDetail scan={scan} />
        ) : (
          <ScanDetail scan={scan} />
        )}
      </PageBody>
    </>
  )
}

/** Per-kernel export for the weight-estimation work and offline analysis (concept proposal: JSON/CSV per kernel). */
function ExportKernels({ scan }: { scan: Scan }) {
  if (scan.apiKernels && scan.apiProvenance) {
    const base = `kernels-${scan.id.slice(0, 8)}`
    return (
      <>
        <Button variant="outline" size="sm" onClick={() => downloadFile(`${base}.csv`, toCsv(scan.apiKernels!.map((k) => ({
          run_id: scan.id,
          kernel_index: k.kernel_index,
          grain_class: k.grain_class,
          measurement_validity: k.measurement_validity,
          invalid_reason: k.invalid_reason ?? '',
          grain_pixels: k.grain_pixels ?? '',
          chalky_pixels: k.chalky_pixels ?? '',
          r_chalk: k.r_chalk ?? '',
          is_chalky_at_050: k.is_chalky_at_050 ?? '',
          severity_band: k.exploratory_severity_band ?? '',
          confidence_grain: k.confidence_grain ?? '',
        }))))}>
          <Download /> Kernels CSV
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            downloadFile(
              `${base}.json`,
              JSON.stringify({ run_id: scan.id, provenance: scan.apiProvenance, summary: scan.apiSummary, kernels: scan.apiKernels }, null, 2),
              'application/json',
            )
          }
        >
          <Download /> JSON
        </Button>
      </>
    )
  }
  const whole = wholeKernelLength(scan.kernels)
  const rows = scan.kernels.map((k) => ({
    run_id: scan.id,
    kernel: k.kernel,
    pair: k.pair,
    class: k.cls,
    label: kernelLabel(k, whole),
    confidence: k.confidence,
    r_chalk: k.r_chalk ?? '',
    chalky: k.r_chalk != null && k.r_chalk >= CHALKY_THRESHOLD,
    length_mm: k.length_mm,
    width_mm: k.width_mm,
    est_broken: isBroken(k, whole),
    bbox_x: k.x,
    bbox_y: k.y,
    bbox_w: k.w,
    bbox_h: k.h,
  }))
  const base = `kernels-${scan.id.slice(0, 8)}`
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => downloadFile(`${base}.csv`, toCsv(rows))}>
        <Download /> Kernels CSV
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() =>
          downloadFile(
            `${base}.json`,
            JSON.stringify({ run_id: scan.id, model: scan.model, threshold: CHALKY_THRESHOLD, summary: scan.chalk, kernels: rows }, null, 2),
            'application/json',
          )
        }
      >
        <Download /> JSON
      </Button>
    </>
  )
}

function ScanDetail({ scan }: { scan: Scan }) {
  const [mode, setMode] = useState<ImageMode>('chalky')
  const [pair, setPair] = useState(0)
  const [threshold, setThreshold] = useState(CHALKY_THRESHOLD)
  const [selected, setSelected] = useState<number | null>(null)

  const whole = useMemo(() => wholeKernelLength(scan.kernels), [scan.kernels])
  const pairKernels = useMemo(() => scan.kernels.filter((k) => k.pair === pair), [scan.kernels, pair])
  const borderline = useMemo(
    () =>
      scan.kernels
        .filter((k) => isBorderline(k.r_chalk))
        .sort((a, b) => Math.abs(a.r_chalk! - CHALKY_THRESHOLD) - Math.abs(b.r_chalk! - CHALKY_THRESHOLD))
        .slice(0, 8),
    [scan.kernels],
  )
  const selectedKernel = selected != null ? scan.kernels.find((k) => k.kernel === selected) : undefined
  const select = (k: Kernel) => {
    setPair(k.pair)
    setSelected(k.kernel)
  }

  if (!scan.chalk) {
    return (
      <Card className="flex aspect-[16/7] items-center justify-center bg-forest p-6 text-center text-sm text-forest-fg/80">
        {scan.status === 'failed' ? 'This run failed — no images or results are available.' : <PendingGrade status={scan.status} />}
      </Card>
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr] lg:items-start">
      {/* Left column (min-w-0 so the pair strip scrolls instead of widening the grid) */}
      <div className="min-w-0 space-y-4">
        <Card className="p-3">
          <Tabs
            value={mode}
            onChange={setMode}
            className="mb-3 rounded-lg bg-surface-2 p-1"
            items={[
              { value: 'chalky', label: 'Chalky regions' },
              { value: 'outlines', label: 'Grain outlines' },
              { value: 'rgb', label: 'RGB' },
              { value: 'nir', label: 'NIR' },
            ]}
          />
          <div className="aspect-square overflow-hidden rounded-lg bg-forest">
            <GrainImage kernels={pairKernels} seed={scan.seed + pair} mode={mode} threshold={threshold} wholeLength={whole} selected={selected} onSelect={setSelected} />
          </div>
          <ImageLegend mode={mode} />
          <div className="scrollbar-none mt-3 flex gap-2 overflow-x-auto">
            {Array.from({ length: scan.pairs }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setPair(i)}
                className={cn('w-24 shrink-0 overflow-hidden rounded-md border-2 text-left', pair === i ? 'border-gold' : 'border-transparent opacity-80')}
                aria-label={`Image pair ${i + 1}`}
                aria-pressed={pair === i}
              >
                <div className="aspect-[4/3]">
                  <GrainImage kernels={scan.kernels.filter((k) => k.pair === i)} seed={scan.seed + i} mode="rgb" />
                </div>
                <div className="bg-forest px-1.5 py-0.5 text-[10px] text-forest-fg">Pair {i + 1}</div>
              </button>
            ))}
          </div>
        </Card>

        <ThresholdSweep scan={scan} threshold={threshold} onChange={setThreshold} />

        {borderline.length > 0 && (
          <Card>
            <CardHeader
              title={<span className="font-sans text-sm font-semibold">Borderline kernels</span>}
              subtitle={`R_chalk between ${SWEEP_MIN.toFixed(2)} and ${SWEEP_MAX.toFixed(2)} — closest to the cut-off first`}
              actions={<Badge tone="gold">{scan.chalk.borderline_count} kernels</Badge>}
              className="pb-2"
            />
            <div className="grid grid-cols-2 gap-3 px-4 pb-4 sm:grid-cols-4">
              {borderline.map((k) => (
                <button key={k.kernel} type="button" onClick={() => select(k)} className="text-left" aria-label={`Show kernel ${k.kernel}`}>
                  <div className={cn('relative aspect-[2/1] overflow-hidden rounded-md ring-2', selected === k.kernel ? 'ring-gold' : 'ring-transparent')}>
                    <GrainCrop kernel={k} seed={scan.seed} mode="chalky" wholeLength={whole} />
                    <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 font-geist text-[10px] text-white tabular-nums">R {k.r_chalk!.toFixed(2)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-fg-muted">
                    Kernel #{k.kernel}
                    <span className={k.r_chalk! >= CHALKY_THRESHOLD ? 'font-medium text-fg' : ''}>{k.r_chalk! >= CHALKY_THRESHOLD ? 'chalky' : 'not chalky'}</span>
                  </div>
                </button>
              ))}
            </div>
          </Card>
        )}

        <SizeDistribution kernels={scan.kernels} whole={whole} />
      </div>

      {/* Right column */}
      <div className="min-w-0 space-y-4">
        <ChalkinessCard scan={scan} />
        {selectedKernel && <KernelCard kernel={selectedKernel} whole={whole} onClose={() => setSelected(null)} />}
        <RunCard scan={scan} />
        <EstimatedGradeCard scan={scan} />
        <ThresholdsTable scan={scan} />
      </div>
    </div>
  )
}

function ImageLegend({ mode }: { mode: ImageMode }) {
  const items: [string, string][] =
    mode === 'chalky'
      ? [
          [rChalkColor(0.1), `R_chalk < ${SWEEP_MIN.toFixed(2)}`],
          [rChalkColor(0.5), `borderline ${SWEEP_MIN.toFixed(2)}–${SWEEP_MAX.toFixed(2)} (dashed)`],
          [rChalkColor(0.8), `> ${SWEEP_MAX.toFixed(2)}`],
        ]
      : mode === 'outlines'
        ? (['clear', 'chalky', 'broken', 'discolored', 'red', 'paddy', 'foreign'] as const).map((l) => [LABEL_COLOR[l], l])
        : []
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-fg-muted">
      {items.map(([c, l]) => (
        <span key={l} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: c }} />
          {l}
        </span>
      ))}
      <span className="ml-auto">Tap a kernel to inspect it.</span>
    </div>
  )
}

function ChalkinessCard({ scan }: { scan: Scan }) {
  const c = scan.chalk
  if (!c) return null
  return (
    <Card className="p-4 sm:p-5">
      <div className="eyebrow mb-1">Chalkiness · threshold {CHALKY_THRESHOLD.toFixed(2)}</div>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <div>
          <ChalkPct pct={c.count_chalky_pct} className="font-serif text-5xl font-normal" />
          <div className="text-xs text-fg-muted">chalky kernels (by count)</div>
        </div>
        <div>
          <div className="font-serif text-3xl tabular-nums">{c.mean_r_chalk.toFixed(3)}</div>
          <div className="text-xs text-fg-muted">mean R_chalk</div>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
        {[
          ['Chalky', `${c.chalky_count}`],
          ['Rice kernels', `${c.kernel_count}`],
          ['Borderline', `${c.borderline_count}`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-surface-2 px-2 py-2">
            <dd className="font-geist text-lg font-semibold tabular-nums">{v}</dd>
            <dt className="text-[11px] text-fg-muted">{k}</dt>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-[11px] leading-relaxed text-fg-muted">
        R_chalk = chalky area ÷ kernel area. A kernel counts as chalky at R_chalk ≥ {CHALKY_THRESHOLD.toFixed(2)}. Paddy and foreign matter are excluded.
      </p>
    </Card>
  )
}

function ThresholdSweep({ scan, threshold, onChange }: { scan: Scan; threshold: number; onChange: (t: number) => void }) {
  const data = useMemo(() => sweep(scan.kernels), [scan.kernels])
  const at = useMemo(() => chalkiness(scan.kernels, threshold), [scan.kernels, threshold])
  const reported = scan.chalk?.count_chalky_pct ?? 0
  return (
    <Card>
      <CardHeader
        title={<span className="font-sans text-sm font-semibold">Threshold sensitivity</span>}
        subtitle="How the chalky share changes as the R_chalk cut-off moves. Reported results always use 0.50."
        className="pb-2"
      />
      <div className="px-4 pb-4">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="range"
            min={SWEEP_MIN}
            max={SWEEP_MAX}
            step={SWEEP_STEP}
            value={threshold}
            onChange={(e) => onChange(+e.target.value)}
            className="min-w-40 flex-1 accent-[var(--primary)]"
            aria-label="Chalky threshold"
          />
          <span className="font-geist text-sm font-semibold tabular-nums">{threshold.toFixed(2)}</span>
          {threshold !== CHALKY_THRESHOLD && (
            <Button size="sm" variant="ghost" onClick={() => onChange(CHALKY_THRESHOLD)}>
              Reset
            </Button>
          )}
        </div>
        <p className="mt-1 text-xs text-fg-muted">
          At {threshold.toFixed(2)}: <ChalkPct pct={at.count_chalky_pct} /> chalky ({at.chalky_count} kernels)
          {threshold !== CHALKY_THRESHOLD && (
            <>
              {' '}
              ·{' '}
              <b className="text-fg tabular-nums">
                {at.count_chalky_pct - reported >= 0 ? '+' : ''}
                {(at.count_chalky_pct - reported).toFixed(1)} pts
              </b>{' '}
              vs reported
            </>
          )}
        </p>
        <div className="mt-2 h-40">
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis
                dataKey="threshold"
                type="number"
                domain={[SWEEP_MIN, SWEEP_MAX]}
                tick={{ fontSize: 10, fill: 'var(--fg-muted)' }}
                tickCount={5}
                axisLine={false}
                tickLine={false}
              />
              <YAxis tick={{ fontSize: 10, fill: 'var(--fg-muted)' }} axisLine={false} tickLine={false} unit="%" />
              <Tooltip {...chartTooltip} formatter={(v) => [`${Number(v).toFixed(1)}%`, 'Chalky']} labelFormatter={(l) => `Threshold ${Number(l).toFixed(2)}`} />
              <ReferenceLine x={CHALKY_THRESHOLD} stroke="var(--fg-muted)" strokeDasharray="4 4" />
              <ReferenceLine x={threshold} stroke="var(--gold)" />
              <Line type="stepAfter" dataKey="count_chalky_pct" stroke="var(--primary)" strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </Card>
  )
}

function SizeDistribution({ kernels, whole }: { kernels: Kernel[]; whole: number }) {
  const cutoff = brokenCutoff(whole)
  const bins = useMemo(() => {
    const out = Array.from({ length: 10 }, (_, i) => ({ from: 1.4 + i * 0.6, bin: `${(1.4 + i * 0.6).toFixed(1)}`, count: 0 }))
    for (const k of kernels) {
      if (k.cls === 'paddy' || k.cls === 'foreign') continue
      const i = Math.min(9, Math.max(0, Math.floor((k.length_mm - 1.4) / 0.6)))
      out[i]!.count++
    }
    return out
  }, [kernels])
  return (
    <Card>
      <CardHeader
        title={<span className="font-sans text-sm font-semibold">Kernel length</span>}
        subtitle={`Kernels shorter than ${cutoff.toFixed(1)} mm (${Math.round(BROKEN_LENGTH_RATIO * 100)}% of whole-kernel length) are estimated as broken`}
        actions={<Badge tone="outline">mm</Badge>}
        className="pb-0"
      />
      <div className="h-48 px-2 pb-3">
        <ResponsiveContainer>
          <BarChart data={bins} margin={{ top: 16, right: 8, left: 8, bottom: 0 }}>
            <XAxis dataKey="bin" tick={{ fontSize: 10, fill: 'var(--fg-muted)' }} axisLine={false} tickLine={false} interval={0} />
            <Tooltip {...chartTooltip} cursor={{ fill: 'var(--muted)' }} labelFormatter={(l) => `${l}–${(Number(l) + 0.6).toFixed(1)} mm`} />
            <Bar dataKey="count" name="Kernels" radius={[3, 3, 0, 0]}>
              {bins.map((b) => (
                <Cell key={b.bin} fill={b.from + 0.6 <= cutoff ? LABEL_COLOR.broken : 'var(--primary)'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}

function KernelCard({ kernel: k, whole, onClose }: { kernel: Kernel; whole: number; onClose: () => void }) {
  const label = kernelLabel(k, whole)
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold">Kernel #{k.kernel}</span>
        <Button size="sm" variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
        {[
          [
            'Shown as',
            <span className="flex items-center gap-1.5 font-medium capitalize" key="l">
              <span className="size-2 rounded-full" style={{ background: LABEL_COLOR[label] }} />
              {label}
            </span>,
          ],
          ['Model class', k.cls === 'rice' ? 'rice (clear/chalky)' : k.cls],
          ['R_chalk', k.r_chalk != null ? k.r_chalk.toFixed(3) : '—'],
          ['Confidence', `${Math.round(k.confidence * 100)}%`],
          ['Length', `${k.length_mm.toFixed(2)} mm`],
          ['Width', `${k.width_mm.toFixed(2)} mm`],
          ['Image pair', `${k.pair + 1}`],
          ['Est. broken', isBroken(k, whole) ? 'yes' : 'no'],
        ].map(([dt, dd]) => (
          <div key={String(dt)} className="flex justify-between gap-2 border-b border-border py-1">
            <dt className="text-fg-muted">{dt}</dt>
            <dd className="tabular-nums">{dd}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

function RunCard({ scan }: { scan: Scan }) {
  const quality = scan.registrationPx != null ? registrationQuality(scan.registrationPx) : null
  return (
    <Card>
      <CardHeader title={<span className="font-sans text-sm font-semibold">Run</span>} className="pb-2" />
      <dl className="divide-y divide-border px-4 pb-3 text-xs">
        {[
          [
            'Model',
            <span key="m">
              <b>{scan.model.config}</b> · {MODEL_CONFIG[scan.model.config]}
            </span>,
          ],
          ['Method', METHOD[scan.model.method]],
          [
            'Model version',
            <span key="v" className="font-mono">
              {scan.model.version}
            </span>,
          ],
          [
            'RGB–NIR registration',
            scan.registrationPx != null ? (
              <span key="r" className="flex items-center gap-2">
                <span className="tabular-nums">{scan.registrationPx.toFixed(2)} px</span>
                <Badge tone={quality === 'good' ? 'green' : quality === 'fair' ? 'gold' : 'red'}>{quality}</Badge>
              </span>
            ) : (
              '—'
            ),
          ],
          ['Processing time', scan.processingMs != null ? `${(scan.processingMs / 1000).toFixed(1)} s (${Math.round(scan.processingMs / Math.max(1, scan.pairs))} ms/pair)` : '—'],
          ['Image pairs', scan.pairs],
          ['Paddy · foreign matter', `${scan.paddyCount} · ${scan.foreignCount}`],
          ['Rice variety', scan.variety ?? '—'],
          ['Operator', scan.operator],
        ].map(([k, v]) => (
          <div key={String(k)} className="flex items-center justify-between gap-3 py-2">
            <dt className="text-fg-muted">{k}</dt>
            <dd className="text-right font-medium">{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

function EstimatedGradeCard({ scan }: { scan: Scan }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="eyebrow mb-1">Estimated PNS grade</div>
      <h3 className="font-serif text-3xl">{scan.grade ? GRADE_LABEL[scan.grade] : '—'}</h3>
      <p className="mt-1 text-xs text-fg-muted">
        Limiting factor: <b className="text-fg">{scan.limitingFactor ? FACTOR_LABEL[scan.limitingFactor].toLowerCase() : 'none'}</b>
      </p>
      <p className="mt-3 flex gap-2 rounded-md bg-surface-2 p-2.5 text-[11px] leading-relaxed text-fg-muted">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        Image-based estimate by kernel count. PNS/BAFS 290:2025 grades by weight, so this is not an official grade. Brewers are not measured; broken kernels are estimated from
        length.
      </p>
      <div className="eyebrow mt-4 mb-2">Grade ladder</div>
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
          {factor === 'broken' && <span className="text-[10px] font-normal text-fg-muted">(from length)</span>}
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
    </div>
  )
}

function ThresholdsTable({ scan }: { scan: Scan }) {
  const [open, setOpen] = useState(false)
  const cols = ['premium', 'g1', 'g2', 'g3', 'g4', 'g5'] as const
  return (
    <Card>
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full flex-wrap items-center justify-between gap-2 p-4 text-left" aria-expanded={open}>
        <span className="font-serif text-base">PNS/BAFS 290:2025 limits</span>
        <span className="flex items-center gap-1.5">
          {scan.grade && <GradeBadge grade={scan.grade} est className="hidden sm:inline-flex" />}
          <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} />
        </span>
      </button>
      {open && (
        <div className="overflow-x-auto px-4 pb-4">
          <table className="w-full min-w-[520px] text-xs">
            <thead>
              <tr className="eyebrow border-b border-border text-left">
                <th className="py-2 font-semibold">Factor</th>
                <th className="py-2 text-right font-semibold">This scan</th>
                {cols.map((c) => (
                  <th key={c} className="py-2 text-right font-semibold">
                    {c === 'premium' ? 'Prem.' : `G${c.slice(1)}`} ≤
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
          <p className="mt-2 text-[11px] text-fg-muted">Limits are by weight in the standard; this scan’s values are by kernel count.</p>
        </div>
      )}
    </Card>
  )
}

function useAssetUrl(path: string | null) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!path) {
      setUrl(null)
      return
    }
    let revoked = false
    let objectUrl: string | null = null
    fetchRunAssetObjectUrl(path)
      .then((u) => {
        if (revoked) URL.revokeObjectURL(u)
        else {
          objectUrl = u
          setUrl(u)
        }
      })
      .catch(() => {
        if (!revoked) setUrl(null)
      })
    return () => {
      revoked = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [path])
  return url
}

function ApiScanDetail({ scan }: { scan: Scan }) {
  const p = scan.apiProvenance!
  const s = scan.apiSummary ?? null
  const kernels = scan.apiKernels ?? []
  const points = scan.apiSweepPoints ?? []
  const [channel, setChannel] = useState<'boxes' | 'rgb' | 'nir'>('boxes')
  const [threshold, setThreshold] = useState(CHALKY_THRESHOLD)
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)

  const rgbUrl = useAssetUrl(p.rgbAssetPath)
  const nirUrl = useAssetUrl(p.nirAssetPath)
  const activeUrl = channel === 'nir' ? nirUrl : rgbUrl
  const [imgH, imgW] = kernels[0]?.image_size_hw ?? [2592, 4608]

  const sweepPoint = useMemo(
    () => points.find((pt) => Math.abs(pt.threshold - threshold) < 1e-4) ?? null,
    [points, threshold],
  )
  const selectedKernel = selectedIdx != null ? kernels.find((k) => k.kernel_index === selectedIdx) ?? null : null

  return (
    <div className="space-y-4">
      <Card className="border-gold/50 bg-gold/10 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-2 font-semibold text-fg">
            <AlertTriangle className="size-4 shrink-0 text-gold" />
            EXPERIMENTAL DEMO MODEL — not scientifically validated
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={p.rawStatus === 'succeeded' ? 'green' : p.rawStatus === 'failed' ? 'red' : 'gold'}>
              status: {p.rawStatus}
              {p.sealed ? ' · sealed' : ''}
            </Badge>
            {p.inferenceLocation && <Badge tone="outline">{p.inferenceLocation}</Badge>}
            {p.isPreferredDemoModel && <Badge tone="green">target model D</Badge>}
          </div>
        </div>
      </Card>

      {!p.sealed || !s ? (
        <Card className="flex aspect-[16/6] flex-col items-center justify-center gap-2 bg-forest p-6 text-center text-sm text-forest-fg/90">
          {p.rawStatus === 'failed' ? (
            <>
              <div className="font-semibold">Run failed ({p.failureCode ?? 'unknown'})</div>
              <div className="font-mono text-xs opacity-80">run_id={scan.id} · pair_id={p.imagePairId}</div>
            </>
          ) : (
            <PendingGrade status={scan.status} />
          )}
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr] lg:items-start">
          <div className="min-w-0 space-y-4">
            <Card className="p-3">
              <Tabs
                value={channel}
                onChange={setChannel}
                className="mb-3 rounded-lg bg-surface-2 p-1"
                items={[
                  { value: 'boxes', label: 'RGB + kernel detections' },
                  { value: 'rgb', label: 'RGB frame' },
                  { value: 'nir', label: 'NIR frame' },
                ]}
              />
              <div className="relative aspect-[16/9] overflow-hidden rounded-lg bg-forest">
                {activeUrl ? (
                  <>
                    <img
                      src={activeUrl}
                      alt={channel === 'nir' ? 'Captured NIR frame' : 'Captured RGB frame'}
                      className="size-full object-contain"
                    />
                    {channel === 'boxes' && (
                      <svg
                        viewBox={`0 0 ${imgW} ${imgH}`}
                        className="absolute inset-0 size-full"
                        preserveAspectRatio="xMidYMid meet"
                      >
                        {kernels.map((k) => {
                          if (!k.bbox_xyxy_px) return null
                          const [x1, y1, x2, y2] = k.bbox_xyxy_px
                          const stroke =
                            k.measurement_validity !== 'valid'
                              ? '#8a8f86'
                              : k.is_chalky_at_050
                                ? '#e0703f'
                                : k.is_borderline_040_060
                                  ? '#e6b54a'
                                  : '#9ccf6a'
                          const isSel = selectedIdx === k.kernel_index
                          return (
                            <g
                              key={k.kernel_id}
                              onClick={() => setSelectedIdx(k.kernel_index)}
                              className="cursor-pointer"
                            >
                              <rect
                                x={x1}
                                y={y1}
                                width={Math.max(4, x2 - x1)}
                                height={Math.max(4, y2 - y1)}
                                fill={isSel ? 'rgba(230,181,74,0.22)' : 'transparent'}
                                stroke={isSel ? '#ffffff' : stroke}
                                strokeWidth={isSel ? 12 : 7}
                                rx={8}
                              />
                            </g>
                          )
                        })}
                      </svg>
                    )}
                  </>
                ) : (
                  <div className="flex size-full items-center justify-center text-xs text-forest-fg/70">
                    Loading captured image from api-server…
                  </div>
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-fg-muted">
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full" style={{ background: '#9ccf6a' }} /> valid clear (&lt;0.50)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full" style={{ background: '#e0703f' }} /> chalky (R_chalk ≥ 0.50)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full" style={{ background: '#8a8f86' }} /> excluded / invalid
                </span>
                <span className="ml-auto font-mono">pair {shortId(p.imagePairId, 12)}</span>
              </div>
            </Card>

            {points.length > 0 && (
              <Card>
                <CardHeader
                  title={<span className="font-sans text-sm font-semibold">Threshold sensitivity (API /sweep)</span>}
                  subtitle="Read-only threshold sweep returned by grainvision_core via GET /v1/runs/{id}/sweep. Operational cut-off = 0.50."
                  className="pb-2"
                />
                <div className="px-4 pb-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      type="range"
                      min={SWEEP_MIN}
                      max={SWEEP_MAX}
                      step={SWEEP_STEP}
                      value={threshold}
                      onChange={(e) => setThreshold(+e.target.value)}
                      className="min-w-40 flex-1 accent-[var(--primary)]"
                      aria-label="Chalky threshold"
                    />
                    <span className="font-geist text-sm font-semibold tabular-nums">{threshold.toFixed(2)}</span>
                  </div>
                  {sweepPoint && sweepPoint.count_chalky_pct != null && (
                    <p className="mt-1 text-xs text-fg-muted">
                      At {sweepPoint.threshold.toFixed(2)}:{' '}
                      <ChalkPct pct={sweepPoint.count_chalky_pct} /> chalky
                      {sweepPoint.chalky_count != null ? ` (${sweepPoint.chalky_count} kernels)` : ''}
                    </p>
                  )}
                  <div className="mt-2 h-36">
                    <ResponsiveContainer>
                      <LineChart data={points} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                        <CartesianGrid stroke="var(--border)" vertical={false} />
                        <XAxis
                          dataKey="threshold"
                          type="number"
                          domain={[SWEEP_MIN, SWEEP_MAX]}
                          tick={{ fontSize: 10, fill: 'var(--fg-muted)' }}
                          tickCount={5}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis tick={{ fontSize: 10, fill: 'var(--fg-muted)' }} axisLine={false} tickLine={false} unit="%" />
                        <Tooltip {...chartTooltip} formatter={(v) => [`${Number(v).toFixed(2)}%`, 'Chalky']} labelFormatter={(l) => `Threshold ${Number(l).toFixed(2)}`} />
                        <ReferenceLine x={CHALKY_THRESHOLD} stroke="var(--fg-muted)" strokeDasharray="4 4" />
                        <ReferenceLine x={threshold} stroke="var(--gold)" />
                        <Line type="stepAfter" dataKey="count_chalky_pct" stroke="var(--primary)" strokeWidth={2} dot={false} isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </Card>
            )}

            <ApiKernelsTable kernels={kernels} selectedIdx={selectedIdx} onSelect={setSelectedIdx} />
          </div>

          <div className="min-w-0 space-y-4">
            <Card className="p-4 sm:p-5">
              <div className="eyebrow mb-1">Chalkiness · grainvision_core summary (threshold 0.50)</div>
              <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
                <div>
                  {s.count_chalky_pct != null ? (
                    <ChalkPct pct={s.count_chalky_pct} className="font-serif text-5xl font-normal" />
                  ) : (
                    <div className="font-serif text-4xl">—</div>
                  )}
                  <div className="text-xs text-fg-muted">chalky % by count</div>
                </div>
                <div>
                  <div className="font-serif text-3xl tabular-nums">
                    {s.mean_r_chalk != null ? s.mean_r_chalk.toFixed(6) : '—'}
                  </div>
                  <div className="text-xs text-fg-muted">mean R_chalk</div>
                </div>
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-center sm:grid-cols-5">
                {[
                  ['Valid', `${s.eligible_valid_kernel_count}`],
                  ['Excluded', `${s.excluded_kernel_count}`],
                  ['Invalid', `${s.invalid_kernel_count}`],
                  ['Chalky', `${s.chalky_kernel_count ?? 0}`],
                  ['Detected', `${s.detected_count}`],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-lg bg-surface-2 px-2 py-2">
                    <dd className="font-geist text-base font-semibold tabular-nums">{v}</dd>
                    <dt className="text-[10px] text-fg-muted">{k}</dt>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-[11px] leading-relaxed text-fg-muted">
                All summary and kernel values come directly from api-server / grainvision_core ({p.grainvisionCoreVersion ?? '0.1.0'}) with zero frontend calculation.
              </p>
            </Card>

            {selectedKernel && (
              <Card className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">Kernel #{selectedKernel.kernel_index}</span>
                  <Button size="sm" variant="ghost" onClick={() => setSelectedIdx(null)}>
                    Close
                  </Button>
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                  {[
                    ['Class', selectedKernel.grain_class],
                    ['Validity', selectedKernel.measurement_validity],
                    ['R_chalk', selectedKernel.r_chalk != null ? selectedKernel.r_chalk.toFixed(6) : '—'],
                    ['Chalky @ 0.50', selectedKernel.is_chalky_at_050 == null ? '—' : selectedKernel.is_chalky_at_050 ? 'yes' : 'no'],
                    ['Grain px', `${selectedKernel.grain_pixels ?? '—'}`],
                    ['Chalky px', `${selectedKernel.chalky_pixels ?? '—'}`],
                    ['Severity band', selectedKernel.exploratory_severity_band ?? '—'],
                    ['Confidence', selectedKernel.confidence_grain != null ? `${(selectedKernel.confidence_grain * 100).toFixed(1)}%` : '—'],
                  ].map(([dt, dd]) => (
                    <div key={dt} className="flex justify-between gap-2 border-b border-border py-1">
                      <dt className="text-fg-muted">{dt}</dt>
                      <dd className="font-mono tabular-nums">{dd}</dd>
                    </div>
                  ))}
                </dl>
              </Card>
            )}

            <Card>
              <CardHeader title={<span className="font-sans text-sm font-semibold">Provenance & runtime</span>} className="pb-2" />
              <dl className="divide-y divide-border px-4 pb-3 text-xs">
                {[
                  ['Run ID', <span key="run" className="font-mono text-[11px]">{scan.id}</span>],
                  ['Image pair ID', <span key="pair" className="font-mono text-[11px]">{p.imagePairId}</span>],
                  ['Status', `${p.rawStatus}${p.sealed ? ' (sealed)' : ''}`],
                  ['Inference location', <span key="loc" className="font-mono">{p.inferenceLocation ?? '—'}</span>],
                  [
                    'Model',
                    <span key="mod" className="font-mono text-[11px]">
                      {p.modelFamily ?? 'yolo26n-seg'} · {p.modelArm ?? 'D_4ch_early_fusion'} · {p.modelVersion ?? '0.2.0-demo'}
                    </span>,
                  ],
                  ['Model validation', 'EXPERIMENTAL DEMO MODEL'],
                  ['Model artifact ID', <span key="mid" className="font-mono text-[11px]">{p.modelArtifactId ?? '—'}</span>],
                  ['Paradigm', <span key="par" className="font-mono text-[11px]">{p.quantificationParadigm ?? '—'}</span>],
                  ['AI Core / ORT', <span key="ort" className="font-mono">{p.grainvisionCoreVersion ?? '—'} / {p.onnxruntimeVersion ?? '—'}</span>],
                  [
                    'RGB–NIR registration',
                    p.registrationStatus ? `${p.registrationStatus}${p.eccCorrelation != null ? ` (ECC ${p.eccCorrelation.toFixed(4)})` : ''}` : '—',
                  ],
                  ['Processing duration', scan.processingMs != null ? `${(scan.processingMs / 1000).toFixed(2)} s` : '—'],
                  ['Artifact SHA-256', <span key="asha" className="font-mono text-[11px]">{p.artifactSha256 ? `${p.artifactSha256.slice(0, 16)}…` : '—'}</span>],
                  ['RGB / NIR SHA-256', <span key="isha" className="font-mono text-[11px]">{p.rgbSha256 ? `${p.rgbSha256.slice(0, 10)}… / ${p.nirSha256?.slice(0, 10) ?? '—'}…` : '—'}</span>],
                ].map(([k, v]) => (
                  <div key={String(k)} className="flex items-center justify-between gap-3 py-1.5">
                    <dt className="shrink-0 text-fg-muted">{k}</dt>
                    <dd className="truncate text-right font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}

function ApiKernelsTable({
  kernels,
  selectedIdx,
  onSelect,
}: {
  kernels: ApiKernelRecord[]
  selectedIdx: number | null
  onSelect: (idx: number) => void
}) {
  return (
    <Card>
      <CardHeader
        title={<span className="font-sans text-sm font-semibold">Kernel measurements ({kernels.length})</span>}
        subtitle="Persisted records from GET /v1/runs/{id}/kernels"
        className="pb-2"
      />
      <div className="max-h-72 overflow-auto px-4 pb-3">
        <table className="w-full text-xs">
          <thead>
            <tr className="eyebrow sticky top-0 border-b border-border bg-surface text-left">
              <th className="py-1.5 font-semibold">#</th>
              <th className="py-1.5 font-semibold">Class</th>
              <th className="py-1.5 font-semibold">Validity</th>
              <th className="py-1.5 text-right font-semibold">Grain px</th>
              <th className="py-1.5 text-right font-semibold">Chalky px</th>
              <th className="py-1.5 text-right font-semibold">R_chalk</th>
              <th className="py-1.5 text-right font-semibold">@0.50</th>
            </tr>
          </thead>
          <tbody>
            {kernels.map((k) => (
              <tr
                key={k.kernel_id}
                onClick={() => onSelect(k.kernel_index)}
                className={cn(
                  'cursor-pointer border-b border-border/70 last:border-0 hover:bg-surface-2',
                  selectedIdx === k.kernel_index && 'bg-gold/15',
                )}
              >
                <td className="py-1.5 font-mono tabular-nums">{k.kernel_index}</td>
                <td className="py-1.5 font-mono">{k.grain_class}</td>
                <td className="py-1.5">
                  <Badge tone={k.measurement_validity === 'valid' ? 'green' : 'gold'}>{k.measurement_validity}</Badge>
                </td>
                <td className="py-1.5 text-right font-mono tabular-nums">{k.grain_pixels ?? '—'}</td>
                <td className="py-1.5 text-right font-mono tabular-nums">{k.chalky_pixels ?? '—'}</td>
                <td className="py-1.5 text-right font-mono font-semibold tabular-nums">
                  {k.r_chalk != null ? k.r_chalk.toFixed(4) : '—'}
                </td>
                <td className="py-1.5 text-right">
                  {k.is_chalky_at_050 == null ? '—' : k.is_chalky_at_050 ? <Badge tone="red">chalky</Badge> : 'clear'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
