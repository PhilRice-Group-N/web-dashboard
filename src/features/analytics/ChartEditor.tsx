import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { METRICS, getMetricSeries, type Aggregation, type Granularity, type MetricKey } from '@/api'
import type { AnalyticsFilters } from '@/api/types'
import { Button } from '@/components/ui/button'
import { Chip, Label, QueryError, Select, Skeleton } from '@/components/ui/primitives'
import { Sheet } from '@/components/ui/sheet'
import { CustomChartView } from './CustomChartView'
import { useAnalytics, type ChartType, type CustomChart } from './store'

const TYPES: ChartType[] = ['line', 'bar', 'area', 'donut', 'composed']
const GRANS: Granularity[] = ['hourly', 'daily', 'weekly', 'monthly']
const AGGS: Aggregation[] = ['avg', 'sum', 'min', 'max']

const blank = (): CustomChart => ({ id: crypto.randomUUID(), primary: 'broken', secondary: 'chalky', type: 'line', granularity: 'daily', aggregation: 'avg' })

export function ChartEditor({ chart, onClose, filters }: { chart: CustomChart | 'new' | null; onClose: () => void; filters: AnalyticsFilters }) {
  const { upsertChart, removeChart } = useAnalytics()
  const [c, setC] = useState<CustomChart>(blank)
  const isNew = chart === 'new'
  useEffect(() => {
    if (chart) setC(chart === 'new' ? blank() : chart)
  }, [chart])

  const metrics = [c.primary, ...(c.secondary ? [c.secondary] : [])]
  const { data, error, refetch } = useQuery({
    queryKey: ['metric-series', filters, metrics, c.granularity, c.aggregation],
    queryFn: () => getMetricSeries(filters, metrics, c.granularity, c.aggregation),
    enabled: !!chart,
  })

  return (
    <Sheet
      open={!!chart}
      onOpenChange={(o) => !o && onClose()}
      title={isNew ? 'Add Chart' : 'Edit Chart'}
      description="Configure metric, chart type and granularity."
      footer={
        <div className="flex items-center justify-between gap-2">
          <p className="hidden text-[11px] text-fg-muted sm:block">Changes are reflected in the workspace preview.</p>
          <div className="flex gap-2">
            {!isNew && (
              <Button
                size="sm"
                variant="danger"
                caps
                onClick={() => {
                  removeChart(c.id)
                  onClose()
                }}
              >
                Remove chart
              </Button>
            )}
            <Button
              size="sm"
              caps
              onClick={() => {
                upsertChart(c)
                onClose()
              }}
            >
              Save chart
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <div>
          <Label htmlFor="primary" className="eyebrow">
            Primary metric
          </Label>
          <Select id="primary" value={c.primary} onChange={(e) => setC({ ...c, primary: e.target.value as MetricKey })}>
            {(Object.keys(METRICS) as MetricKey[]).map((m) => (
              <option key={m} value={m}>
                {METRICS[m].label}
              </option>
            ))}
          </Select>
          <p className="mt-1 text-[11px] text-fg-muted">The main field used for the chart axis.</p>
        </div>
        <div>
          <Label htmlFor="secondary" className="eyebrow">
            Optional secondary metric
          </Label>
          <Select id="secondary" value={c.secondary ?? ''} onChange={(e) => setC({ ...c, secondary: (e.target.value || null) as MetricKey | null })} disabled={c.type === 'donut'}>
            <option value="">None</option>
            {(Object.keys(METRICS) as MetricKey[])
              .filter((m) => m !== c.primary)
              .map((m) => (
                <option key={m} value={m}>
                  {METRICS[m].label}
                </option>
              ))}
          </Select>
          <p className="mt-1 text-[11px] text-fg-muted">Add a second series for comparison or overlay.</p>
        </div>
        <Choice label="Chart type" hint="Choose the visualization style for this chart card." options={TYPES} value={c.type} onChange={(type) => setC({ ...c, type })} />
        <Choice
          label="Time granularity"
          hint="Set the time bucket used for grouping and rendering."
          options={GRANS}
          value={c.granularity}
          onChange={(granularity) => setC({ ...c, granularity })}
        />
        <Choice
          label="Aggregation"
          hint="Define how values are rolled up before plotting."
          options={AGGS}
          value={c.aggregation}
          onChange={(aggregation) => setC({ ...c, aggregation })}
        />
        <div>
          <div className="eyebrow mb-2">Live preview</div>
          <div className="rounded-lg border border-border bg-surface-2/50 p-2">
            {data ? (
              <CustomChartView data={data} type={c.type} primary={c.primary} secondary={c.type === 'donut' ? null : c.secondary} height={200} />
            ) : error ? (
              <QueryError error={error} what="the preview" onRetry={() => refetch()} />
            ) : (
              <Skeleton className="h-48" />
            )}
          </div>
        </div>
      </div>
    </Sheet>
  )
}

function Choice<T extends string>({ label, hint, options, value, onChange }: { label: string; hint: string; options: T[]; value: T; onChange: (v: T) => void }) {
  return (
    <div>
      <div className="eyebrow mb-2">{label}</div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <Chip key={o} active={o === value} onClick={() => onChange(o)} className="capitalize">
            {o}
          </Chip>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-fg-muted">{hint}</p>
    </div>
  )
}
