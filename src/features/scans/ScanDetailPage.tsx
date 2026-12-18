import { useMemo, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, ArrowUpRight, ChevronDown, Download, Info } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { getScan, USE_MOCKS } from '@/api'
import { getRunExport, getRunSweep, getSampleSummary, mapModelArm, runFailureMessage, type ExportFormat } from '@/api/runs'
import type { Kernel, Scan } from '@/api/types'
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
  hasMeasuredLength,
  isBorderline,
  isBroken,
  isRice,
  kernelLabel,
  rChalkColor,
  registrationQuality,
  sweep,
  wholeKernelLength,
} from '@/lib/chalkiness'
import { describeError } from '@/lib/errors'
import { cn, downloadFile, fmtDateTime, shortId, toCsv } from '@/lib/utils'
import { cultivarLabel } from '@/lib/cultivar'
import { chartTooltip } from '@/features/analytics/chartTheme'
import { RealKernelCrop, RealScanImage, useAuthImageUrl } from './RealScanImage'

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
        ) : (
          <ScanDetail scan={scan} />
        )}
      </PageBody>
    </>
  )
}

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

/** Per-kernel export for the weight-estimation work and offline analysis (concept proposal: JSON/CSV per kernel). */
function ExportKernels({ scan }: { scan: Scan }) {
  const [busy, setBusy] = useState<ExportFormat | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const base = `kernels-${scan.id.slice(0, 8)}`

  if (scan.live) {
    const save = async (format: ExportFormat) => {
      setBusy(format)
      setErr(null)
      try {
        const blob = await getRunExport(scan.id, format)
        downloadBlob(`${base}.${format}`, blob)
      } catch (e) {
        setErr(describeError(e, `the ${format.toUpperCase()} export`).body)
      } finally {
        setBusy(null)
      }
    }
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => save('csv')}>
          <Download /> {busy === 'csv' ? 'Downloading…' : 'Kernels CSV'}
        </Button>
        <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => save('json')}>
          <Download /> {busy === 'json' ? 'Downloading…' : 'JSON'}
        </Button>
        {err && <span className="text-xs text-danger">{err}</span>}
      </div>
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

const isUnverifiedQc = (scan: Scan) => scan.live?.qcReport?.genuine === false

function ScanDetail({ scan }: { scan: Scan }) {
  const [mode, setMode] = useState<ImageMode>('chalky')
  const [pair, setPair] = useState(0)
  const [threshold, setThreshold] = useState(CHALKY_THRESHOLD)
  const [selected, setSelected] = useState<number | null>(null)
  const liveRgb = useAuthImageUrl(scan.live?.assets.rgb)

  const whole = useMemo(() => wholeKernelLength(scan.kernels), [scan.kernels])
  const hasLength = useMemo(() => hasMeasuredLength(scan.kernels), [scan.kernels])
  const riceCount = useMemo(() => scan.kernels.filter(isRice).length, [scan.kernels])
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
      <div className="space-y-4">
        <Card className="flex aspect-[16/7] flex-col items-center justify-center gap-1.5 bg-forest p-6 text-center text-sm text-forest-fg/85">
          {scan.status === 'failed' ? (
            <>
              <p className="max-w-md font-medium">{runFailureMessage(scan.failureCode)}</p>
              {scan.failureCode && <p className="font-mono text-xs text-forest-fg/65">Error code: {scan.failureCode}</p>}
            </>
          ) : scan.status === 'cancelled' ? (
            <p className="max-w-md font-medium">This run was cancelled — no images or results are available.</p>
          ) : (
            <PendingGrade status={scan.status} />
          )}
        </Card>
        {!USE_MOCKS && scan.sampleId && <SampleRunsCard sampleId={scan.sampleId} currentRunId={scan.id} />}
      </div>
    )
  }

  const unverifiedQc = isUnverifiedQc(scan)

  return (
    <div className="space-y-4">
      {unverifiedQc && (
        <div role="status" className="flex items-start gap-2.5 rounded-lg border border-gold/50 bg-gold/10 px-3.5 py-2.5 text-xs text-fg">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-gold" />
          <div>
            <span className="font-semibold">Unverified QC</span> — Image quality checks for this pair came from a fixture engine (<span className="font-mono">genuine: false</span>)
            and have not been verified against real optical QC.
          </div>
        </div>
      )}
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
              {scan.live ? (
                <RealScanImage
                  live={scan.live}
                  kernels={pairKernels}
                  rgb={liveRgb}
                  mode={mode}
                  threshold={threshold}
                  wholeLength={whole}
                  selected={selected}
                  onSelect={setSelected}
                />
              ) : (
                <GrainImage kernels={pairKernels} seed={scan.seed + pair} mode={mode} threshold={threshold} wholeLength={whole} selected={selected} onSelect={setSelected} />
              )}
            </div>
            <ImageLegend mode={mode} live={Boolean(scan.live)} />
            {!scan.live && (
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
            )}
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
                      {scan.live ? (
                        <RealKernelCrop kernel={k} rgbUrl={liveRgb.url} imageSize={scan.live.imageSize} />
                      ) : (
                        <GrainCrop kernel={k} seed={scan.seed} mode="chalky" wholeLength={whole} />
                      )}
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

          <SizeDistribution kernels={scan.kernels} whole={whole} hasLength={hasLength} />
        </div>

        {/* Right column */}
        <div className="min-w-0 space-y-4">
          <ChalkinessCard scan={scan} />
          {selectedKernel && <KernelCard kernel={selectedKernel} whole={whole} onClose={() => setSelected(null)} />}
          <RunCard scan={scan} />
          {!USE_MOCKS && scan.sampleId && <SampleRunsCard sampleId={scan.sampleId} currentRunId={scan.id} />}
          <EstimatedGradeCard scan={scan} hasLength={hasLength} riceCount={riceCount} />
          <ThresholdsTable scan={scan} />
        </div>
      </div>
    </div>
  )
}

function ImageLegend({ mode, live }: { mode: ImageMode; live?: boolean }) {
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
      <span className="ml-auto">{live && mode === 'nir' ? 'Switch to an RGB view to inspect kernels.' : 'Tap a kernel to inspect it.'}</span>
    </div>
  )
}

function ChalkinessCard({ scan }: { scan: Scan }) {
  const c = scan.chalk
  if (!c) return null
  return (
    <Card className="p-4 sm:p-5">
      <div className="eyebrow mb-1">Chalkiness · threshold {CHALKY_THRESHOLD.toFixed(2)}</div>
      <p className="mb-3 text-xs text-fg-muted">Experimental model output — not a validated chalkiness measurement.</p>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <div>
          <ChalkPct pct={c.count_chalky_pct} className="font-serif text-5xl font-normal" />
          <div className="text-xs text-fg-muted tabular-nums">chalky · of {c.kernel_count} measurable rice kernels</div>
        </div>
        <div>
          <div className="font-serif text-3xl tabular-nums">{c.mean_r_chalk.toFixed(3)}</div>
          <div className="text-xs text-fg-muted">mean R_chalk</div>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
        {[
          ['Chalky', `${c.chalky_count}`],
          ['Measurable', `${c.kernel_count}`],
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
  const isLive = Boolean(scan.live)
  const liveSweep = useQuery({
    queryKey: ['scan-sweep', scan.id],
    queryFn: () => getRunSweep(scan.id),
    enabled: isLive && scan.status === 'graded',
  })

  const localData = useMemo(() => (isLive ? [] : sweep(scan.kernels)), [isLive, scan.kernels])
  const localAt = useMemo(() => (isLive ? null : chalkiness(scan.kernels, threshold)), [isLive, scan.kernels, threshold])

  const livePoints = useMemo(
    () => (liveSweep.data?.points ?? []).map((p) => ({ threshold: p.threshold, count_chalky_pct: p.count_chalky_pct ?? 0, chalky_count: p.chalky_count ?? 0 })),
    [liveSweep.data],
  )
  const data = isLive ? livePoints : localData
  const livePoint = isLive ? livePoints.find((p) => Math.abs(p.threshold - threshold) < 1e-6) : undefined
  const liveReported = isLive ? livePoints.find((p) => Math.abs(p.threshold - CHALKY_THRESHOLD) < 1e-6)?.count_chalky_pct : undefined

  const atPct = isLive ? (livePoint?.count_chalky_pct ?? 0) : localAt!.count_chalky_pct
  const atCount = isLive ? (livePoint?.chalky_count ?? 0) : localAt!.chalky_count
  const reported = liveReported ?? scan.chalk?.count_chalky_pct ?? 0

  return (
    <Card>
      <CardHeader
        title={<span className="font-sans text-sm font-semibold">Threshold sensitivity</span>}
        subtitle="How the chalky share changes as the R_chalk cut-off moves. Reported results always use 0.50."
        className="pb-2"
      />
      <div className="px-4 pb-4">
        {isLive && liveSweep.isLoading ? (
          <Skeleton className="h-44" />
        ) : isLive && liveSweep.error ? (
          <QueryError error={liveSweep.error} what="the threshold sweep" onRetry={() => liveSweep.refetch()} />
        ) : (
          <>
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
              At {threshold.toFixed(2)}: <ChalkPct pct={atPct} /> chalky ({atCount} kernels)
              {threshold !== CHALKY_THRESHOLD && (
                <>
                  {' '}
                  ·{' '}
                  <b className="text-fg tabular-nums">
                    {atPct - reported >= 0 ? '+' : ''}
                    {(atPct - reported).toFixed(1)} pts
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
          </>
        )}
      </div>
    </Card>
  )
}

function SizeDistribution({ kernels, whole, hasLength }: { kernels: Kernel[]; whole: number; hasLength: boolean }) {
  const cutoff = brokenCutoff(whole)
  const bins = useMemo(() => {
    const out = Array.from({ length: 10 }, (_, i) => ({ from: 1.4 + i * 0.6, bin: `${(1.4 + i * 0.6).toFixed(1)}`, count: 0 }))
    for (const k of kernels) {
      if (k.cls === 'paddy' || k.cls === 'foreign' || k.length_mm == null) continue
      const i = Math.min(9, Math.max(0, Math.floor((k.length_mm - 1.4) / 0.6)))
      out[i]!.count++
    }
    return out
  }, [kernels])
  if (!hasLength) {
    return (
      <Card>
        <CardHeader title={<span className="font-sans text-sm font-semibold">Kernel length</span>} className="pb-2" />
        <p className="px-4 pb-4 text-xs leading-relaxed text-fg-muted">Kernel length isn’t measured for this run: the capture has no mm-per-pixel calibration yet.</p>
      </Card>
    )
  }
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
          ['Length', k.length_mm != null ? `${k.length_mm.toFixed(2)} mm` : '—'],
          ['Width', k.width_mm != null ? `${k.width_mm.toFixed(2)} mm` : '—'],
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
  const unverifiedQc = isUnverifiedQc(scan)
  const qcBadge = scan.live ? (
    unverifiedQc ? (
      <Badge tone="gold">Unverified QC</Badge>
    ) : (
      <Badge tone={scan.live.qcStatus === 'passed' ? 'green' : scan.live.qcStatus === 'failed' ? 'red' : 'gold'} className="capitalize">
        {scan.live.qcStatus}
      </Badge>
    )
  ) : null

  return (
    <Card>
      <CardHeader title={<span className="font-sans text-sm font-semibold">Run</span>} className="pb-2" />
      <dl className="divide-y divide-border px-4 pb-3 text-xs">
        {[
          [
            'Model',
            scan.model.config != null ? (
              <span key="m">
                <b>{scan.model.config}</b> · {MODEL_CONFIG[scan.model.config]}
              </span>
            ) : (
              '—'
            ),
          ],
          ['Method', METHOD[scan.model.method]],
          [
            'Model version',
            <span key="v" className="font-mono">
              {scan.model.version}
            </span>,
          ],
          ...(qcBadge ? [['Image QC', qcBadge]] : []),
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
          ['Cultivar', scan.cultivar ? cultivarLabel(scan.cultivar) : scan.sampleId ? 'Pilot sample' : '—'],
          ['Operator', scan.operator || '—'],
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

function SampleRunsCard({ sampleId, currentRunId }: { sampleId: string; currentRunId: string }) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['sample-summary', sampleId],
    queryFn: () => getSampleSummary(sampleId, { limit: 25 }),
  })

  return (
    <Card>
      <CardHeader
        title={<span className="font-sans text-sm font-semibold">Runs of this sample</span>}
        subtitle="Per-run summaries — not pooled across runs."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/results" search={{ sample: sampleId }}>
              Results <ArrowUpRight />
            </Link>
          </Button>
        }
        className="pb-2"
      />
      <div className="px-4 pb-4">
        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        ) : error ? (
          <QueryError error={error} what="runs of this sample" onRetry={() => refetch()} />
        ) : !data?.items.length ? (
          <p className="text-xs text-fg-muted">No sealed runs recorded for this sample yet.</p>
        ) : (
          <>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {data.items.map((item) => {
                const isCurrent = item.run_id === currentRunId
                const arm = mapModelArm(item.model_arm)
                return (
                  <li key={item.run_id}>
                    <Link
                      to="/scans/$scanId"
                      params={{ scanId: item.run_id }}
                      className={cn('flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs transition-colors hover:bg-surface-2', isCurrent && 'bg-surface-2/70')}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.count_chalky_pct != null ? <ChalkPct pct={item.count_chalky_pct} className="text-sm" /> : <span className="text-sm text-fg-muted">—</span>}
                          <span className="text-fg-muted tabular-nums">R {item.mean_r_chalk != null ? item.mean_r_chalk.toFixed(3) : '—'}</span>
                          {isCurrent && <Badge tone="green">Current</Badge>}
                        </div>
                        <div className="text-[11px] text-fg-muted">
                          {arm ? `Model ${arm}` : item.model_arm} · {item.eligible_valid_kernel_count} valid kernels
                        </div>
                      </div>
                      <span className="text-[11px] text-fg-muted whitespace-nowrap tabular-nums">{fmtDateTime(item.created_at)}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
            {data.next_after && (
              <p className="mt-2 text-[11px] text-fg-muted">
                Showing newest {data.items.length} sealed runs.{' '}
                <Link to="/results" search={{ sample: sampleId }} className="text-primary underline-offset-2 hover:underline">
                  View all in Results
                </Link>
              </p>
            )}
          </>
        )}
      </div>
    </Card>
  )
}

function EstimatedGradeCard({ scan, hasLength, riceCount }: { scan: Scan; hasLength: boolean; riceCount: number }) {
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
              <FactorRow
                key={f}
                factor={f}
                value={scan.factors![f]}
                limiting={scan.limitingFactor === f}
                notMeasured={f === 'broken' && !hasLength}
                note={f === 'chalky' ? `of all ${riceCount} rice kernels (estimate input)` : undefined}
              />
            ))}
          </div>
        </>
      )}
    </Card>
  )
}

function FactorRow({ factor, value, limiting, notMeasured, note }: { factor: Factor; value: number; limiting: boolean; notMeasured?: boolean; note?: string }) {
  if (notMeasured) {
    return (
      <div className="rounded-lg border border-border bg-surface-2/60 px-3 py-2" style={{ borderLeftWidth: 3, borderLeftColor: 'var(--border)' }}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-2 font-semibold text-fg-muted">
            {FACTOR_LABEL[factor]}
            {factor === 'broken' && <span className="text-[10px] font-normal text-fg-muted">(from length)</span>}
          </span>
          <span className="text-fg-muted">Not measured</span>
        </div>
      </div>
    )
  }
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
      {note && <div className="mt-1.5 text-[11px] text-fg-muted tabular-nums">{note}</div>}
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
