import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { DropdownMenu } from 'radix-ui'
import { ChevronDown, Download, Filter, Pencil, Plus, Save, Trash2 } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { METRICS, getAnalytics, getMetricSeries, listDemoDevices } from '@/api'
import type { AnalyticsFilters } from '@/api/types'
import { PageBody, Topbar } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, Figure, Progress, QueryError, Select, Skeleton, SummaryBand, Tabs } from '@/components/ui/primitives'
import { ChalkPct } from '@/components/grade'
import { CHALKY_THRESHOLD, METHOD, MODEL_CONFIG, SWEEP_MAX, SWEEP_MIN, rChalkColor } from '@/lib/chalkiness'
import { Modal } from '@/components/ui/sheet'
import { Input } from '@/components/ui/primitives'
import { FACTORS, FACTOR_LABEL, THRESHOLDS } from '@/lib/grading'
import { cn, downloadFile, fmtDayMonth, toCsv } from '@/lib/utils'
import { useUi } from '@/store'
import { axisProps, chartTooltip, GRADE_SERIES } from './chartTheme'
import { CustomChartView } from './CustomChartView'
import { ChartEditor } from './ChartEditor'
import { FilterSheet } from './FilterSheet'
import { useAnalytics, type CustomChart } from './store'

const FACTOR_COLORS = ['var(--grade-4)', 'var(--info)', 'var(--grade-3)', 'var(--grade-5)']

type AnalyticsData = Awaited<ReturnType<typeof getAnalytics>>

export default function AnalyticsPage() {
  const region = useUi((s) => s.region)
  const { filters, charts, presets, applyPreset, savePreset, deletePreset } = useAnalytics()
  const f: AnalyticsFilters = { ...filters, region }
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['analytics', f], queryFn: () => getAnalytics(f), placeholderData: (p) => p })
  const { data: devices } = useQuery({ queryKey: ['devices', 'demo'], queryFn: listDemoDevices })

  const [filterOpen, setFilterOpen] = useState(false)
  const [editing, setEditing] = useState<CustomChart | 'new' | null>(null)
  const [presetSel, setPresetSel] = useState('')
  const [saveOpen, setSaveOpen] = useState(false)
  const [presetName, setPresetName] = useState('')

  const exportReport = () => {
    if (!data) return
    downloadFile(
      `analytics-${filters.from}-to-${filters.to}.csv`,
      toCsv(
        data.series.map((p) => ({
          date: p.date,
          samples: p.samples,
          avg_chalky_pct: p.avgChalkyPct,
          mean_r_chalk: p.meanRChalk,
          est_avg_broken_pct: p.avgBroken,
          est_avg_discolored_pct: p.avgDiscolored,
          est_avg_red_pct: p.avgRed,
          foreign_matter: p.foreignMatter,
          paddy: p.paddy,
          ...Object.fromEntries(Object.entries(p.grades).map(([g, n]) => [`est_grade_${g}`, n])),
        })),
      ),
    )
  }

  const gradeData = data?.series.map((p) => ({ date: p.date, ...p.grades })) ?? []
  const maxLimiting = Math.max(1, ...Object.values(data?.limiting ?? { a: 0 }))

  return (
    <>
      <Topbar title="Analytics" subtitle="Chalkiness trends, model comparison and estimated PNS grades." />
      <PageBody>
        <SummaryBand
          label={`Chalky kernels, ${fmtDayMonth(filters.from)} to ${fmtDayMonth(filters.to)}`}
          value={data ? <ChalkPct pct={data.avgChalkyPct} className="font-normal" /> : <span className="text-fg-muted">–</span>}
          note={`Share of kernels with R_chalk ${CHALKY_THRESHOLD.toFixed(2)} or more, by count.`}
        >
          <Figure label="Samples in range" value={data?.total ?? '–'} note={data && `${data.kernels.toLocaleString()} rice kernels measured`} />
          <Figure label="Mean R_chalk" value={data ? data.meanRChalk.toFixed(3) : '–'} note="Average chalky area ÷ kernel area" />
          <Figure
            label="Most common limiting factor"
            value={data?.topLimiting ? FACTOR_LABEL[data.topLimiting].replace(' grains', '').replace(' kernels', '') : '–'}
            note="Of the estimated PNS grade"
          />
        </SummaryBand>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={presetSel} onChange={(e) => setPresetSel(e.target.value)} className="w-40 [&_select]:h-9 [&_select]:text-xs" aria-label="Select preset">
            <option value="">Select preset</option>
            {presets.map((p) => (
              <option key={p.name}>{p.name}</option>
            ))}
          </Select>
          <Button size="sm" variant="outline" disabled={!presetSel} onClick={() => applyPreset(presetSel)}>
            Apply preset
          </Button>
          <Button size="sm" variant="outline" onClick={() => setFilterOpen(true)}>
            <Filter /> Filters
          </Button>
          <Button size="sm" onClick={exportReport} disabled={!data?.series.length}>
            <Download /> Export report
          </Button>
          <div className="flex w-full gap-2 sm:ml-auto sm:w-auto">
            <Button size="sm" variant="outline" onClick={() => setEditing('new')} className="flex-1 sm:flex-none">
              <Plus /> Add chart
            </Button>
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <Button size="sm" variant="outline" className="flex-1 sm:flex-none">
                  Current presets <ChevronDown />
                </Button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content align="end" sideOffset={6} className="anim-pop z-50 w-60 rounded-lg border border-border bg-surface p-1 text-xs text-fg shadow-xl">
                  <DropdownMenu.Item
                    onSelect={() => setSaveOpen(true)}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-2 outline-none data-[highlighted]:bg-muted"
                  >
                    <Save className="size-3.5" /> Save current view as preset…
                  </DropdownMenu.Item>
                  {presets.length > 0 && <DropdownMenu.Separator className="my-1 h-px bg-border" />}
                  {presets.map((p) => (
                    <div key={p.name} className="flex items-center gap-1 px-2 py-1.5">
                      <span className="flex-1 truncate">{p.name}</span>
                      <span className="text-fg-muted">{p.charts.length} charts</span>
                      <button type="button" onClick={() => deletePreset(p.name)} className="rounded p-1 text-danger hover:bg-muted" aria-label={`Delete preset ${p.name}`}>
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        </div>

        {isLoading && !data ? (
          <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-80" />
            ))}
          </div>
        ) : error && !data ? (
          <QueryError error={error} what="analytics" onRetry={() => refetch()} />
        ) : (
          data && (
            <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
              <SectionLabel first>Chalkiness</SectionLabel>
              <ChartCard title="Chalkiness over time" subtitle="Daily average chalky % and mean R_chalk">
                <ChartBox>
                  <LineChart data={data.series} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
                    <CartesianGrid stroke="var(--border)" />
                    <XAxis dataKey="date" tickFormatter={fmtDayMonth} {...axisProps} minTickGap={16} />
                    <YAxis yAxisId="pct" unit="%" {...axisProps} />
                    <YAxis yAxisId="r" orientation="right" domain={[0, 'auto']} {...axisProps} />
                    <Tooltip {...chartTooltip} labelFormatter={(l) => fmtDayMonth(String(l))} />
                    <Legend iconType="plainline" iconSize={14} wrapperStyle={{ fontSize: 12 }} />
                    <Line yAxisId="pct" type="monotone" dataKey="avgChalkyPct" name="Chalky %" stroke="var(--grade-4)" strokeWidth={2} dot={false} />
                    <Line yAxisId="r" type="monotone" dataKey="meanRChalk" name="Mean R_chalk" stroke="var(--primary)" strokeWidth={2} dot={false} strokeDasharray="5 3" />
                  </LineChart>
                </ChartBox>
              </ChartCard>

              <ChartCard
                title="R_chalk distribution"
                subtitle={`Every rice kernel in range. Chalky at ${CHALKY_THRESHOLD.toFixed(2)} or more; borderline from ${SWEEP_MIN.toFixed(2)} to ${SWEEP_MAX.toFixed(2)}.`}
              >
                <ChartBox>
                  <BarChart data={data.rHist} margin={{ top: 8, right: 8, left: -10, bottom: 0 }} barCategoryGap={1}>
                    <CartesianGrid stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="from" {...axisProps} tickFormatter={(v) => Number(v).toFixed(1)} interval={3} />
                    <YAxis scale="sqrt" allowDecimals={false} {...axisProps} />
                    <Tooltip {...chartTooltip} cursor={{ fill: 'var(--muted)' }} labelFormatter={(l) => `R_chalk ${Number(l).toFixed(2)} to ${(Number(l) + 0.05).toFixed(2)}`} />
                    <Bar dataKey="kernels" name="Kernels" radius={[2, 2, 0, 0]}>
                      {data.rHist.map((b) => (
                        <Cell key={b.from} fill={rChalkColor(b.from + 0.025)} />
                      ))}
                    </Bar>
                  </BarChart>
                </ChartBox>
              </ChartCard>

              <BreakdownCard data={data} />

              <ModelComparison models={data.models} />

              <SectionLabel>Estimated PNS grade</SectionLabel>
              <ChartCard title="Estimated grade distribution" subtitle="Samples per estimated PNS grade each day. By kernel count, not an official grade.">
                <ChartBox>
                  <BarChart data={gradeData} margin={{ top: 8, right: 8, left: -22, bottom: 0 }} barCategoryGap="30%">
                    <CartesianGrid stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={fmtDayMonth} {...axisProps} minTickGap={16} />
                    <YAxis allowDecimals={false} {...axisProps} />
                    <Tooltip {...chartTooltip} labelFormatter={(l) => fmtDayMonth(String(l))} cursor={{ fill: 'var(--muted)' }} />
                    <Legend iconType="square" iconSize={9} wrapperStyle={{ fontSize: 12 }} />
                    {GRADE_SERIES.map((g, i) => (
                      <Bar key={g.key} dataKey={g.key} name={g.name} stackId="g" fill={g.color} radius={i === GRADE_SERIES.length - 1 ? [4, 4, 0, 0] : 0} />
                    ))}
                  </BarChart>
                </ChartBox>
              </ChartCard>

              <ChartCard title="Defect trends" subtitle="Daily average estimated broken, discolored and red kernels. The grey line is the Premium limit for broken.">
                <ChartBox>
                  <LineChart data={data.series} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid stroke="var(--border)" />
                    <XAxis dataKey="date" tickFormatter={fmtDayMonth} {...axisProps} minTickGap={16} />
                    <YAxis unit="%" {...axisProps} />
                    <Tooltip {...chartTooltip} labelFormatter={(l) => fmtDayMonth(String(l))} />
                    <Legend iconType="plainline" iconSize={14} wrapperStyle={{ fontSize: 12 }} />
                    <ReferenceLine
                      y={THRESHOLDS.premium.broken}
                      stroke="var(--fg-muted)"
                      strokeOpacity={0.6}
                      label={{ value: 'Premium limit', position: 'insideTopLeft', fontSize: 11, fill: 'var(--fg-muted)' }}
                    />
                    <Line type="monotone" dataKey="avgBroken" name="Est. broken" stroke="var(--info)" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="avgDiscolored" name="Discolored" stroke="var(--grade-3)" strokeWidth={2} strokeDasharray="6 3" dot={false} />
                    <Line type="monotone" dataKey="avgRed" name="Red" stroke="var(--grade-5)" strokeWidth={2} strokeDasharray="2 3" dot={false} />
                  </LineChart>
                </ChartBox>
              </ChartCard>

              <ChartCard title="Limiting factor frequency" subtitle="Which factor set each sample's estimated grade">
                <div className="space-y-4 px-4 pb-5 sm:px-5">
                  {FACTORS.map((fa, i) => (
                    <div key={fa}>
                      <div className="mb-1.5 flex justify-between text-sm">
                        <span>{FACTOR_LABEL[fa].replace(' grains', '').replace(' kernels', '')}</span>
                        <span className="tabular-nums">
                          <b className="font-semibold">{data.limiting[fa]}</b>
                          <span className="ml-2 text-fg-muted">{data.total ? Math.round((data.limiting[fa] / data.total) * 100) : 0}%</span>
                        </span>
                      </div>
                      <Progress value={(data.limiting[fa] / maxLimiting) * 100} color={FACTOR_COLORS[i]} className="h-2" />
                    </div>
                  ))}
                </div>
              </ChartCard>

              <ChartCard title="Foreign matter & paddy" subtitle="Daily average count per sample">
                <ChartBox>
                  <AreaChart data={data.series} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="fm" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="var(--grade-3)" stopOpacity={0.4} />
                        <stop offset="1" stopColor="var(--grade-3)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="var(--border)" />
                    <XAxis dataKey="date" tickFormatter={fmtDayMonth} {...axisProps} minTickGap={16} />
                    <YAxis {...axisProps} />
                    <Tooltip {...chartTooltip} labelFormatter={(l) => fmtDayMonth(String(l))} />
                    <Legend iconType="plainline" iconSize={14} wrapperStyle={{ fontSize: 12 }} />
                    <Area type="monotone" dataKey="paddy" name="Paddy" stroke="var(--grade-premium)" fill="var(--muted)" strokeWidth={1.5} />
                    <Area type="monotone" dataKey="foreignMatter" name="Foreign matter" stroke="var(--grade-3)" fill="url(#fm)" strokeWidth={2} />
                  </AreaChart>
                </ChartBox>
              </ChartCard>

              {charts.map((c) => (
                <CustomChartCard key={c.id} chart={c} filters={f} onEdit={() => setEditing(c)} />
              ))}
            </div>
          )
        )}
      </PageBody>

      <FilterSheet open={filterOpen} onOpenChange={setFilterOpen} devices={devices ?? []} />
      <ChartEditor chart={editing} onClose={() => setEditing(null)} filters={f} />
      <Modal open={saveOpen} onOpenChange={setSaveOpen} title="Save preset" description="Saves the current date range, filters and custom charts.">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!presetName.trim()) return
            savePreset(presetName.trim())
            setPresetSel(presetName.trim())
            setPresetName('')
            setSaveOpen(false)
          }}
          className="space-y-3"
        >
          <Input autoFocus value={presetName} onChange={(e) => setPresetName(e.target.value)} placeholder="e.g. Weekly QA review" aria-label="Preset name" />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setSaveOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!presetName.trim()}>
              Save preset
            </Button>
          </div>
        </form>
      </Modal>
    </>
  )
}

function ChartCard({ title, subtitle, children, actions }: { title: string; subtitle: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} subtitle={subtitle} actions={actions} />
      {children}
    </Card>
  )
}

function ChartBox({ children }: { children: React.ReactElement }) {
  return (
    <div className="h-64 px-2 pb-4 sm:h-72 sm:px-3">
      <ResponsiveContainer>{children}</ResponsiveContainer>
    </div>
  )
}

function CustomChartCard({ chart, filters, onEdit }: { chart: CustomChart; filters: AnalyticsFilters; onEdit: () => void }) {
  const metrics = [chart.primary, ...(chart.secondary ? [chart.secondary] : [])]
  const { data, error, refetch } = useQuery({
    queryKey: ['metric-series', filters, metrics, chart.granularity, chart.aggregation],
    queryFn: () => getMetricSeries(filters, metrics, chart.granularity, chart.aggregation),
  })
  const title = `${METRICS[chart.primary].label}${chart.secondary ? ` vs ${METRICS[chart.secondary].label.toLowerCase()}` : ''}`
  return (
    <ChartCard
      title={title}
      subtitle={`Custom ${chart.type} chart, ${chart.aggregation} by ${chart.granularity}`}
      actions={
        <Button size="icon" variant="outline" onClick={onEdit} aria-label="Edit chart">
          <Pencil />
        </Button>
      }
    >
      <div className="px-2 pb-4 sm:px-3">
        {data ? (
          <CustomChartView data={data} type={chart.type} primary={chart.primary} secondary={chart.secondary} height={260} />
        ) : error ? (
          <QueryError error={error} what="this chart" onRetry={() => refetch()} />
        ) : (
          <Skeleton className="h-64" />
        )}
      </div>
    </ChartCard>
  )
}

/** Ruled section break across both chart columns, in the serif used for headings elsewhere. */
function SectionLabel({ children, first }: { children: ReactNode; first?: boolean }) {
  return <h2 className={cn('-mb-1 font-serif text-2xl lg:col-span-2', !first && 'mt-4 border-t border-border pt-6')}>{children}</h2>
}

function BreakdownCard({ data }: { data: AnalyticsData }) {
  const [by, setBy] = useState<'cultivar' | 'device' | 'region'>('cultivar')
  const rows = by === 'cultivar' ? data.byCultivar : by === 'device' ? data.byDevice : data.byRegion
  const max = Math.max(1, ...rows.map((r) => r.chalky))
  return (
    <ChartCard title="Chalkiness breakdown" subtitle="Average chalky % per group, most chalky first">
      <div className="px-4 pb-5 sm:px-5">
        <Tabs
          value={by}
          onChange={setBy}
          className="mb-4 rounded-lg bg-surface-2 p-1"
          items={[
            { value: 'cultivar', label: 'Cultivar' },
            { value: 'device', label: 'Device' },
            { value: 'region', label: 'Region' },
          ]}
        />
        <div className="space-y-3.5">
          {rows.map((r) => (
            <div key={r.name} className="grid grid-cols-[110px_minmax(0,1fr)_100px] items-center gap-3 text-sm sm:grid-cols-[160px_minmax(0,1fr)_120px]">
              <span className="truncate font-semibold" title={r.name}>
                {r.name}
              </span>
              <Progress value={(r.chalky / max) * 100} color={r.chalky >= 10 ? 'var(--grade-5)' : r.chalky >= 5 ? 'var(--grade-3)' : 'var(--grade-2)'} className="h-2" />
              <span className="text-right">
                <ChalkPct pct={r.chalky} /> <span className="text-fg-muted">{r.runs} runs</span>
              </span>
            </div>
          ))}
          {!rows.length && <p className="text-xs text-fg-muted">No samples in range.</p>}
        </div>
      </div>
    </ChartCard>
  )
}

/** Four-way model comparison (A RGB, B NIR, C dual-branch, D early fusion) × quantification method. */
function ModelComparison({ models }: { models: AnalyticsData['models'] }) {
  return (
    <ChartCard title="Model comparison" subtitle="Runs per model configuration and method in range">
      <div className="overflow-x-auto px-4 pb-4 sm:px-5">
        <table className="w-full min-w-[460px] text-xs">
          <thead>
            <tr className="border-b border-border text-left text-fg-muted">
              <th className="py-2 font-medium">Model</th>
              <th className="py-2 font-medium">Method</th>
              <th className="py-2 pl-4 text-right font-medium whitespace-nowrap">Runs</th>
              <th className="py-2 pl-4 text-right font-medium whitespace-nowrap">Chalky %</th>
              <th className="py-2 pl-4 text-right font-medium whitespace-nowrap">Mean R</th>
              <th className="py-2 pl-4 text-right font-medium whitespace-nowrap">ms / pair</th>
            </tr>
          </thead>
          <tbody>
            {models.map((m) => (
              <tr key={m.config + m.method} className={cn('border-b border-border last:border-0', !m.runs && 'text-fg-muted')}>
                <td className="py-2">
                  <b>{m.config}</b> <span className="text-fg-muted">{MODEL_CONFIG[m.config]}</span>
                </td>
                <td className="py-2">{METHOD[m.method].split(' (')[0]}</td>
                <td className="py-2 pl-4 text-right tabular-nums">{m.runs}</td>
                <td className="py-2 pl-4 text-right">{m.chalky != null ? <ChalkPct pct={m.chalky} /> : '—'}</td>
                <td className="py-2 pl-4 text-right tabular-nums">{m.meanR?.toFixed(3) ?? '—'}</td>
                <td className="py-2 pl-4 text-right tabular-nums">{m.msPerPair ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-[11px] leading-relaxed text-fg-muted">
          Agreement with human evaluators (accuracy, sensitivity, specificity, F1, Cohen's κ) will appear here once blind evaluation is done. Until then, these columns compare what
          each model measured, not which is correct.
        </p>
      </div>
    </ChartCard>
  )
}
