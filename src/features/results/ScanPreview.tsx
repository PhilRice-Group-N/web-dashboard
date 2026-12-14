import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import type { Scan } from '@/api/types'
import { getScan, REPLAY_DEVICE_ID } from '@/api'
import { isRunSummaryEligible, mapModelArm, mapRunStatus, runFailureMessage, type RunStatus, type RunSummary } from '@/api/runs'
import { devices } from '@/mocks/seed'
import { GrainImage } from '@/components/GrainImage'
import { RealScanImage, useAuthImageUrl } from '@/features/scans/RealScanImage'
import { ChalkPct, GradeBadge, PendingGrade, StatusBadge } from '@/components/grade'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Progress, Skeleton } from '@/components/ui/primitives'
import { FACTORS, FACTOR_LABEL, THRESHOLDS } from '@/lib/grading'
import { CHALKY_THRESHOLD, MODEL_CONFIG, wholeKernelLength } from '@/lib/chalkiness'
import { cultivarLabel } from '@/lib/cultivar'
import { describeError } from '@/lib/errors'
import { fmtDateTime, shortId } from '@/lib/utils'

export function ScanPreview({ scan, onClose }: { scan: Scan | null; onClose: () => void }) {
  const device = scan && devices.find((d) => d.id === scan.deviceId)
  const rgb = useAuthImageUrl(scan?.live?.assets.rgb)
  const whole = scan ? wholeKernelLength(scan.kernels) : 0
  return (
    <Sheet
      open={!!scan}
      onOpenChange={(o) => !o && onClose()}
      title="Scan preview"
      width="sm:max-w-sm"
      footer={
        scan && (
          <Button asChild className="w-full">
            <Link to="/scans/$scanId" params={{ scanId: scan.id }}>
              Open scan <ArrowRight />
            </Link>
          </Button>
        )
      }
    >
      {scan && (
        <div className="space-y-5">
          {scan.live ? (
            <div
              key={scan.id}
              className="rounded-lg bg-forest"
              style={{ aspectRatio: `${scan.live.imageSize.width} / ${scan.live.imageSize.height}` }}
            >
              <RealScanImage live={scan.live} kernels={scan.kernels} rgb={rgb} mode="chalky" wholeLength={whole} />
            </div>
          ) : (
            <div>
              <div className="aspect-[4/3] overflow-hidden rounded-lg bg-forest">
                <GrainImage kernels={scan.kernels.filter((k) => k.pair === 0)} seed={scan.seed} mode="chalky" />
              </div>
              <p className="mt-1.5 text-[11px] text-fg-muted">Simulated illustration — not a captured image</p>
            </div>
          )}
          {scan.chalk ? (
            <div>
              <div className="mb-1 text-xs text-fg-muted">Chalkiness at the {CHALKY_THRESHOLD.toFixed(2)} threshold</div>
              <div className="flex items-end gap-5">
                <div>
                  <ChalkPct pct={scan.chalk.count_chalky_pct} className="font-serif text-4xl font-normal" />
                  <div className="text-[11px] text-fg-muted">
                    {scan.chalk.chalky_count} of {scan.chalk.kernel_count} kernels
                  </div>
                </div>
                <div>
                  <div className="font-serif text-2xl tabular-nums">{scan.chalk.mean_r_chalk.toFixed(3)}</div>
                  <div className="text-[11px] text-fg-muted">mean R_chalk</div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs">
              <PendingGrade status={scan.status} />
              <StatusBadge status={scan.status} />
            </div>
          )}
          {scan.factors && scan.grade && (
            <div>
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="eyebrow">Estimated PNS grade</span>
                <GradeBadge grade={scan.grade} />
              </div>
              <div className="space-y-2.5">
                {FACTORS.map((f) => {
                  const v = scan.factors![f]
                  const over = v > THRESHOLDS.premium[f]
                  return (
                    <div key={f} className="grid grid-cols-[96px_1fr_56px] items-center gap-3 text-xs">
                      <span className={scan.limitingFactor === f ? 'font-semibold' : ''}>{FACTOR_LABEL[f].replace(' grains', '').replace(' kernels', '')}</span>
                      <Progress value={(v / THRESHOLDS.g5[f]) * 100} color={over ? 'var(--grade-4)' : 'var(--grade-2)'} />
                      <span className={`text-right tabular-nums ${over ? 'text-danger' : ''}`}>{v.toFixed(2)}%</span>
                    </div>
                  )
                })}
              </div>
              <p className="mt-2 text-[11px] text-fg-muted">By kernel count from images. It is not an official grade.</p>
            </div>
          )}
          <div>
            <div className="eyebrow mb-2">Details</div>
            <dl className="divide-y divide-border text-xs">
              {[
                ['Device', device?.name ?? (scan.deviceId === REPLAY_DEVICE_ID ? 'Dataset replay (no device)' : shortId(scan.deviceId))],
                ['Operator', scan.operator],
                ['Captured', fmtDateTime(scan.capturedAt)],
                ['Cultivar', cultivarLabel(scan.cultivar)],
                ['Model', scan.model.config != null ? `${scan.model.config}, ${MODEL_CONFIG[scan.model.config]}` : '—'],
                ['Image pairs', scan.pairs || '—'],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between py-2">
                  <dt className="text-fg-muted">{k}</dt>
                  <dd className="font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </Sheet>
  )
}

export function LiveRunPreview({
  run,
  summary,
  summaryLoading,
  onClose,
  onFilterSample,
  onFilterSession,
}: {
  run: RunStatus | null
  summary?: RunSummary
  summaryLoading?: boolean
  onClose: () => void
  onFilterSample?: (sampleId: string) => void
  onFilterSession?: (sessionId: string) => void
}) {
  const status = run ? mapRunStatus(run) : 'pending'
  const eligible = run ? isRunSummaryEligible(run) : false
  const config = run ? mapModelArm(run.model_arm) : null
  const {
    data: scan,
    isLoading: scanLoading,
    error: scanError,
  } = useQuery({
    queryKey: ['scan', run?.run_id],
    queryFn: () => getScan(run!.run_id),
    enabled: !!run && eligible,
  })
  const rgb = useAuthImageUrl(scan?.live?.assets.rgb)
  const whole = scan ? wholeKernelLength(scan.kernels) : 0

  return (
    <Sheet
      open={!!run}
      onOpenChange={(o) => !o && onClose()}
      title="Run preview"
      width="sm:max-w-sm"
      footer={
        run && (
          <Button asChild className="w-full">
            <Link to="/scans/$scanId" params={{ scanId: run.run_id }}>
              Open scan <ArrowRight />
            </Link>
          </Button>
        )
      }
    >
      {run && (
        <div className="space-y-5">
          {eligible && (
            scanLoading ? (
              <Skeleton className="aspect-[4/3] w-full rounded-lg" />
            ) : scanError ? (
              <p className="rounded-lg bg-surface-2 p-3 text-xs text-fg-muted">{describeError(scanError, 'this scan').body}</p>
            ) : scan?.live ? (
              <div
                key={run.run_id}
                className="rounded-lg bg-forest"
                style={{ aspectRatio: `${scan.live.imageSize.width} / ${scan.live.imageSize.height}` }}
              >
                <RealScanImage live={scan.live} kernels={scan.kernels} rgb={rgb} mode="chalky" wholeLength={whole} />
              </div>
            ) : scan ? (
              <p className="rounded-lg bg-surface-2 p-3 text-xs text-fg-muted">No captured image available for this run.</p>
            ) : null
          )}
          {eligible ? (
            summaryLoading && !summary ? (
              <Skeleton className="h-16" />
            ) : summary && summary.count_chalky_pct != null ? (
              <div>
                <div className="mb-1 text-xs text-fg-muted">Chalkiness at the {CHALKY_THRESHOLD.toFixed(2)} threshold</div>
                <div className="flex flex-wrap items-end gap-5">
                  <div>
                    <ChalkPct pct={summary.count_chalky_pct} className="font-serif text-4xl font-normal" />
                    <div className="text-[11px] text-fg-muted">
                      {summary.chalky_kernel_count ?? 0} of {summary.eligible_valid_kernel_count} valid kernels
                    </div>
                  </div>
                  <div>
                    <div className="font-serif text-2xl tabular-nums">{summary.mean_r_chalk != null ? summary.mean_r_chalk.toFixed(3) : '—'}</div>
                    <div className="text-[11px] text-fg-muted">mean R_chalk</div>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-fg-muted">
                {summary ? 'No valid rice kernels were measured in this run.' : 'Run summary unavailable. Open the scan for full kernel details.'}
              </p>
            )
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs">
                <PendingGrade status={status} />
                <StatusBadge status={status} />
              </div>
              {status === 'failed' && <p className="text-xs text-fg-muted">{runFailureMessage(run.failure_code)}</p>}
            </div>
          )}

          <div>
            <div className="eyebrow mb-2">Details</div>
            <dl className="divide-y divide-border text-xs">
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-fg-muted">Run</dt>
                <dd className="font-mono font-medium">{shortId(run.run_id, 14)}</dd>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-fg-muted">Status</dt>
                <dd className="font-medium">
                  <StatusBadge status={status} />
                </dd>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-fg-muted">Captured</dt>
                <dd className="font-medium">{fmtDateTime(run.created_at)}</dd>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-fg-muted">Cultivar</dt>
                <dd className="text-right font-medium">{run.cultivar ? cultivarLabel(run.cultivar) : 'Pilot sample'}</dd>
              </div>
              <div className="flex justify-between gap-3 py-2">
                <dt className="text-fg-muted">Model</dt>
                <dd className="text-right font-medium">{config ? `${config} · ${MODEL_CONFIG[config]}` : (run.model_arm ?? '—')}</dd>
              </div>
              {summary && (
                <div className="flex justify-between gap-3 py-2">
                  <dt className="text-fg-muted">Kernels detected</dt>
                  <dd className="font-medium tabular-nums">{summary.detected_count}</dd>
                </div>
              )}
              {run.sample_id && (
                <div className="flex items-center justify-between gap-3 py-2">
                  <dt className="text-fg-muted">Sample</dt>
                  <dd className="font-mono font-medium">
                    {onFilterSample ? (
                      <button
                        type="button"
                        onClick={() => {
                          onFilterSample(run.sample_id!)
                          onClose()
                        }}
                        className="text-primary underline-offset-2 hover:underline"
                      >
                        {shortId(run.sample_id, 12)}
                      </button>
                    ) : (
                      shortId(run.sample_id, 12)
                    )}
                  </dd>
                </div>
              )}
              {run.session_id && (
                <div className="flex items-center justify-between gap-3 py-2">
                  <dt className="text-fg-muted">Session</dt>
                  <dd className="font-mono font-medium">
                    {onFilterSession ? (
                      <button
                        type="button"
                        onClick={() => {
                          onFilterSession(run.session_id!)
                          onClose()
                        }}
                        className="text-primary underline-offset-2 hover:underline"
                      >
                        {shortId(run.session_id, 12)}
                      </button>
                    ) : (
                      shortId(run.session_id, 12)
                    )}
                  </dd>
                </div>
              )}
            </dl>
          </div>
          <p className="text-[11px] text-fg-muted">Estimated PNS grade and per-kernel masks are computed on the scan detail view.</p>
        </div>
      )}
    </Sheet>
  )
}
