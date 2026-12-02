import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import type { Scan } from '@/api/types'
import { devices } from '@/mocks/seed'
import { GrainImage } from '@/components/GrainImage'
import { GradeBadge, PendingGrade, StatusBadge } from '@/components/grade'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/primitives'
import { FACTORS, THRESHOLDS, type Factor } from '@/lib/grading'
import { fmtDateTime, shortId } from '@/lib/utils'

const SHORT: Record<Factor, string> = { broken: 'Broken', chalky: 'Chalky', discolored: 'Discolored', brewers: 'Brewers', red: 'Red' }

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
          <div className="aspect-[4/3] overflow-hidden rounded-lg">
            <GrainImage detections={scan.detections} seed={scan.seed} light />
          </div>
          <div>
            {scan.grade ? <GradeBadge grade={scan.grade} size="lg" /> : <PendingGrade status={scan.status} />}
            <div className="mt-2 flex items-center gap-2 text-xs text-fg-muted">
              <StatusBadge status={scan.status} />
              {scan.limitingFactor && <span>Limited by {scan.limitingFactor}</span>}
            </div>
          </div>
          {scan.factors && (
            <div>
              <div className="eyebrow mb-3">Quality factors</div>
              <div className="space-y-2.5">
                {FACTORS.map((f) => {
                  const v = scan.factors![f]
                  const over = v > THRESHOLDS.premium[f]
                  return (
                    <div key={f} className="grid grid-cols-[80px_1fr_56px] items-center gap-3 text-xs">
                      <span>{SHORT[f]}</span>
                      <Progress value={(v / THRESHOLDS.g5[f]) * 100} color={over ? 'var(--grade-4)' : 'var(--grade-2)'} />
                      <span className={`text-right tabular-nums ${over ? 'text-danger' : ''}`}>{v.toFixed(2)}%</span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
          <div>
            <div className="eyebrow mb-2">Details</div>
            <dl className="divide-y divide-border text-xs">
              {[
                ['Device', device?.name ?? shortId(scan.deviceId)],
                ['Operator', scan.operator],
                ['Captured', fmtDateTime(scan.capturedAt)],
                ['Rice variety', scan.variety ?? '—'],
                ['Total grains', scan.totalGrains || '—'],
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
