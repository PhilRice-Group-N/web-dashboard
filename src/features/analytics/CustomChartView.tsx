import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { METRICS, type MetricKey } from '@/api'
import type { ChartType } from './store'
import { axisProps, chartTooltip, SERIES_COLORS } from './chartTheme'

type Row = { date: string } & Partial<Record<MetricKey, number>>

const fmtX = (d: string) => (d.length > 10 ? d.slice(11, 16) : d.length === 7 ? d : new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }))

export function CustomChartView({
  data,
  type,
  primary,
  secondary,
  height = 240,
}: {
  data: Row[]
  type: ChartType
  primary: MetricKey
  secondary: MetricKey | null
  height?: number
}) {
  const keys = [primary, ...(secondary ? [secondary] : [])]
  const colors = ['var(--grade-premium)', 'var(--grade-3)']
  const common = { data, margin: { top: 8, right: 8, left: -18, bottom: 0 } }
  const grid = <CartesianGrid stroke="var(--border)" vertical={false} />
  const x = <XAxis dataKey="date" tickFormatter={fmtX} {...axisProps} minTickGap={16} />
  const y = <YAxis {...axisProps} width={44} />
  const tip = <Tooltip {...chartTooltip} labelFormatter={(l) => fmtX(String(l))} />
  const legend = <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />

  if (!data.length)
    return (
      <div className="flex items-center justify-center text-xs text-fg-muted" style={{ height }}>
        No data in this range
      </div>
    )

  return (
    <div style={{ height }}>
      <ResponsiveContainer>
        {type === 'line' ? (
          <LineChart {...common}>
            {grid}
            {x}
            {y}
            {tip}
            {legend}
            {keys.map((k, i) => (
              <Line key={k} dataKey={k} name={METRICS[k].label} stroke={colors[i]} strokeWidth={2} dot={false} type="monotone" />
            ))}
          </LineChart>
        ) : type === 'bar' ? (
          <BarChart {...common}>
            {grid}
            {x}
            {y}
            {tip}
            {legend}
            {keys.map((k, i) => (
              <Bar key={k} dataKey={k} name={METRICS[k].label} fill={colors[i]} radius={[4, 4, 0, 0]} />
            ))}
          </BarChart>
        ) : type === 'area' ? (
          <AreaChart {...common}>
            {grid}
            {x}
            {y}
            {tip}
            {legend}
            {keys.map((k, i) => (
              <Area key={k} dataKey={k} name={METRICS[k].label} stroke={colors[i]} fill={colors[i]} fillOpacity={0.18} strokeWidth={2} type="monotone" />
            ))}
          </AreaChart>
        ) : type === 'composed' ? (
          <ComposedChart {...common}>
            {grid}
            {x}
            {y}
            {tip}
            {legend}
            <Bar dataKey={primary} name={METRICS[primary].label} fill={colors[0]} radius={[4, 4, 0, 0]} />
            {secondary && <Line dataKey={secondary} name={METRICS[secondary].label} stroke={colors[1]} strokeWidth={2} dot={false} type="monotone" />}
          </ComposedChart>
        ) : (
          <PieChart>
            {tip}
            {legend}
            <Pie data={data.map((d) => ({ name: fmtX(d.date), value: d[primary] ?? 0 }))} dataKey="value" innerRadius="50%" outerRadius="80%" paddingAngle={2} stroke="none">
              {data.map((d, i) => (
                <Cell key={d.date} fill={SERIES_COLORS[i % SERIES_COLORS.length]} />
              ))}
            </Pie>
          </PieChart>
        )}
      </ResponsiveContainer>
    </div>
  )
}
