import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import type { Scan } from '@/api/types'
import { REPLAY_DEVICE_ID } from '@/api'
import { devices } from '@/mocks/seed'
import { GrainImage } from '@/components/GrainImage'
import { ChalkPct, GradeBadge, PendingGrade, StatusBadge } from '@/components/grade'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/primitives'
import { FACTORS, FACTOR_LABEL, THRESHOLDS } from '@/lib/grading'
import { CHALKY_THRESHOLD, MODEL_CONFIG } from '@/lib/chalkiness'
import { cultivarLabel } from '@/lib/cultivar'
import { fmtDateTime, shortId } from '@/lib/utils'

export function ScanPreview({ scan, onClose }: { scan: Scan | null; onClose: () => void }) {
  const device = scan && devices.find((d) => d.id === scan.deviceId)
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
          <div className="aspect-[4/3] overflow-hidden rounded-lg bg-forest">
            <GrainImage kernels={scan.kernels.filter((k) => k.pair === 0)} seed={scan.seed} mode="chalky" />
          </div>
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
