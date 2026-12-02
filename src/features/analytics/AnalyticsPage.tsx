import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { DropdownMenu } from 'radix-ui'
import { ChevronDown, Download, Filter, Pencil, Plus, Save, Trash2 } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { METRICS, getAnalytics, getMetricSeries, listDevices } from '@/api'
import type { AnalyticsFilters } from '@/api/types'
import { PageBody, Topbar } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardHeader, Kpi, Progress, Select, Skeleton } from '@/components/ui/primitives'
import { Modal } from '@/components/ui/sheet'
import { Input } from '@/components/ui/primitives'
import { FACTORS, FACTOR_LABEL, THRESHOLDS } from '@/lib/grading'
import { downloadFile, fmtDayMonth, toCsv } from '@/lib/utils'
import { useUi } from '@/store'
import { axisProps, chartTooltip, GRADE_SERIES, SERIES_COLORS } from './chartTheme'
import { CustomChartView } from './CustomChartView'
import { ChartEditor } from './ChartEditor'
import { FilterSheet } from './FilterSheet'
import { useAnalytics, type CustomChart } from './store'

const FACTOR_COLORS = ['var(--grade-premium)', 'var(--grade-3)', 'var(--grade-2)', 'var(--grade-4)', 'var(--info)']
const REGION_COLORS = ['var(--grade-premium)', 'var(--grade-2)', 'var(--grade-3)', 'var(--grade-4)', 'var(--info)', 'var(--grade-5)']

export default function AnalyticsPage() {
  const region = useUi((s) => s.region)
  const { filters, charts, presets, applyPreset, savePreset, deletePreset } = useAnalytics()
  const f: AnalyticsFilters = { ...filters, region }
  const { data, isLoading } = useQuery({ queryKey: ['analytics', f], queryFn: () => getAnalytics(f), placeholderData: (p) => p })
  const { data: devices } = useQuery({ queryKey: ['devices'], queryFn: listDevices })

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
          avg_broken: p.avgBroken,
          avg_chalky: p.avgChalky,
          avg_brewers: p.avgBrewers,
          avg_discolored: p.avgDiscolored,
          avg_red: p.avgRed,
          foreign_matter: p.foreignMatter,
          paddy: p.paddy,
          ...Object.fromEntries(Object.entries(p.grades).map(([g, n]) => [`grade_${g}`, n])),
        })),
      ),
    )
  }

  const gradeData = data?.series.map((p) => ({ date: p.date, ...p.grades })) ?? []
  const maxLimiting = Math.max(1, ...Object.values(data?.limiting ?? { a: 0 }))

  return (
    <>
      <Topbar title="Analytics" subtitle="Track grade distribution, limiting factors, and regional performance." />
      <PageBody>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <Kpi label="Samples in range" value={data?.total ?? '–'} hint={`${data?.total ?? 0} samples within the current filter range`} />
          <Kpi label="Average broken grains" value={data ? `${data.avgBroken.toFixed(2)}%` : '–'} hint={`PNS Premium ≤ ${THRESHOLDS.premium.broken}%`} />
          <Kpi label="Premium / Grade 1 share" value={data ? `${data.premiumShare.toFixed(1)}%` : '–'} hint="Premium + Grade 1 share" />
          <Kpi
            label="Most common limiting factor"
            value={data?.topLimiting ? FACTOR_LABEL[data.topLimiting].replace(' grains', '') : '—'}
            hint={`Across ${data?.total ?? 0} samples`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={presetSel} onChange={(e) => setPresetSel(e.target.value)} className="w-40 [&_select]:h-9 [&_select]:text-xs" aria-label="Select preset">
            <option value="">Select preset</option>
            {presets.map((p) => (
              <option key={p.name}>{p.name}</option>
            ))}
          </Select>
          <Button size="sm" variant="outline" caps disabled={!presetSel} onClick={() => applyPreset(presetSel)}>
            Apply preset
          </Button>
          <Button size="sm" variant="outline" caps onClick={() => setFilterOpen(true)}>
            <Filter /> Filter range
          </Button>
          <Button size="sm" caps onClick={exportReport} disabled={!data?.series.length}>
            <Download /> Export report
          </Button>
          <div className="flex w-full gap-2 sm:ml-auto sm:w-auto">
            <Button size="sm" variant="outline" caps onClick={() => setEditing('new')} className="flex-1 sm:flex-none">
              <Plus /> Add chart
            </Button>
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <Button size="sm" variant="outline" caps className="flex-1 sm:flex-none">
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
          <div className="grid gap-4 lg:grid-cols-2">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-80" />
            ))}
          </div>
        ) : (
          data && (
            <div className="grid gap-4 lg:grid-cols-2">
              <ChartCard title="Grade distribution over time" subtitle="7-PNS grade distribution over time" tags={['7-PNS', 'Samples']}>
                <ChartBox>
                  <BarChart data={gradeData} margin={{ top: 8, right: 8, left: -22, bottom: 0 }} barCategoryGap="30%">
                    <CartesianGrid stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={fmtDayMonth} {...axisProps} minTickGap={16} />
                    <YAxis allowDecimals={false} {...axisProps} />
                    <Tooltip {...chartTooltip} labelFormatter={(l) => fmtDayMonth(String(l))} cursor={{ fill: 'var(--muted)' }} />
                    <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
                    {GRADE_SERIES.map((g, i) => (
                      <Bar key={g.key} dataKey={g.key} name={g.name} stackId="g" fill={g.color} radius={i === GRADE_SERIES.length - 1 ? [4, 4, 0, 0] : 0} />
                    ))}
                  </BarChart>
                </ChartBox>
              </ChartCard>

              <ChartCard
                title="Factor trends"
                subtitle="Average broken grains, chalkiness, and brewers — dashed lines show Premium limits"
                tags={['Avg Broken', 'Avg Chalky', 'Avg Brewers']}
              >
                <ChartBox>
                  <LineChart data={data.series} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid stroke="var(--border)" />
                    <XAxis dataKey="date" tickFormatter={fmtDayMonth} {...axisProps} minTickGap={16} />
                    <YAxis {...axisProps} />
                    <Tooltip {...chartTooltip} labelFormatter={(l) => fmtDayMonth(String(l))} />
                    <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
                    <ReferenceLine y={THRESHOLDS.premium.broken} stroke="var(--grade-premium)" strokeDasharray="4 4" />
                    <ReferenceLine y={THRESHOLDS.premium.chalky} stroke="var(--grade-3)" strokeDasharray="4 4" />
                    <Line type="monotone" dataKey="avgBroken" name="Avg Broken Grains" stroke="var(--grade-premium)" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="avgChalky" name="Avg Chalkiness" stroke="var(--grade-3)" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="avgBrewers" name="Avg Brewers" stroke="var(--grade-2)" strokeWidth={2} dot={false} />
                  </LineChart>
                </ChartBox>
              </ChartCard>

              <ChartCard title="Limiting factor frequency" subtitle="Counts per limiting factor" tags={['Broken', 'Brewers', 'Chalky', 'Discolored', 'Red']}>
                <div className="space-y-4 px-4 pb-5 sm:px-5">
                  {FACTORS.map((fa, i) => (
                    <div key={fa}>
                      <div className="mb-1.5 flex justify-between text-xs">
                        <span>{FACTOR_LABEL[fa].replace(' grains', '').replace(' kernels', '')}</span>
                        <span className="font-semibold">{data.limiting[fa]}</span>
                      </div>
                      <Progress value={(data.limiting[fa] / maxLimiting) * 100} color={FACTOR_COLORS[i]} className="h-2" />
                    </div>
                  ))}
                </div>
              </ChartCard>

              <ChartCard title="By operator / rice variety" subtitle="Samples grouped by operator and variety" tags={['Operator · Variety']}>
                <ChartBox>
                  <BarChart data={data.byOperator} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                    <CartesianGrid stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="operator" {...axisProps} />
                    <YAxis allowDecimals={false} {...axisProps} />
                    <Tooltip {...chartTooltip} cursor={{ fill: 'var(--muted)' }} />
                    <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
                    {data.varieties.map((v, i) => (
                      <Bar key={v} dataKey={v} fill={SERIES_COLORS[i % SERIES_COLORS.length]} radius={[3, 3, 0, 0]} />
                    ))}
                  </BarChart>
                </ChartBox>
              </ChartCard>

              <ChartCard title="Region comparison" subtitle="Premium + Grade 1 share by region" tags={['Superadmin']}>
                <div className="space-y-3.5 px-4 pb-5 sm:px-5">
                  {data.regionShare.map((r, i) => (
                    <div key={r.region} className="grid grid-cols-[110px_1fr_40px] items-center gap-3 text-xs sm:grid-cols-[150px_1fr_40px]">
                      <span className="truncate font-semibold">{r.region}</span>
                      <Progress value={r.share} color={REGION_COLORS[i % REGION_COLORS.length]} className="h-2" />
                      <span className="text-right font-semibold">{r.share}%</span>
                    </div>
                  ))}
                </div>
              </ChartCard>

              <ChartCard title="Foreign matter & paddy counts" subtitle="Daily average foreign matter (%) and paddy count" tags={['Foreign matter', 'Paddy']}>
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
                    <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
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

function ChartCard({ title, subtitle, tags, children, actions }: { title: string; subtitle: string; tags?: string[]; children: ReactNode; actions?: ReactNode }) {
  return (
    <Card>
      <CardHeader
        title={title}
        subtitle={subtitle}
        actions={
          <>
            {tags?.map((t) => (
              <Badge key={t} tone="neutral" className="hidden sm:inline-flex">
                {t}
              </Badge>
            ))}
            {actions}
          </>
        }
      />
      {children}
    </Card>
  )
}

function ChartBox({ children }: { children: React.ReactElement }) {
  return (
    <div className="mx-3 mb-4 h-64 rounded-lg border border-border bg-surface-2/50 p-2 sm:mx-5 sm:h-72">
      <ResponsiveContainer>{children}</ResponsiveContainer>
    </div>
  )
}

function CustomChartCard({ chart, filters, onEdit }: { chart: CustomChart; filters: AnalyticsFilters; onEdit: () => void }) {
  const metrics = [chart.primary, ...(chart.secondary ? [chart.secondary] : [])]
  const { data } = useQuery({
    queryKey: ['metric-series', filters, metrics, chart.granularity, chart.aggregation],
    queryFn: () => getMetricSeries(filters, metrics, chart.granularity, chart.aggregation),
  })
  const title = `${METRICS[chart.primary].label}${chart.secondary ? ` vs ${METRICS[chart.secondary].label.toLowerCase()}` : ''}`
  return (
    <ChartCard
      title={title}
      subtitle={`Custom · ${chart.type} · ${chart.granularity} · ${chart.aggregation}`}
      actions={
        <Button size="icon" variant="outline" onClick={onEdit} aria-label="Edit chart">
          <Pencil />
        </Button>
      }
    >
      <div className="mx-3 mb-4 rounded-lg border border-border bg-surface-2/50 p-2 sm:mx-5">
        {data ? <CustomChartView data={data} type={chart.type} primary={chart.primary} secondary={chart.secondary} height={260} /> : <Skeleton className="h-64" />}
      </div>
    </ChartCard>
  )
}
