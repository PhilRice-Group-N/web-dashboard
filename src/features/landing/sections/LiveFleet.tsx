import { useQuery } from '@tanstack/react-query'
import { listDevices, listScans } from '@/api'
import { ChalkPct, GradeBadge } from '@/components/grade'
import { Badge, Card } from '@/components/ui/primitives'
import { RegionMap, STATUS_COLOR } from '@/features/devices/RegionMap'
import { timeAgo } from '@/lib/utils'
import { useCountUp, useInView, useReducedMotion } from '../hooks'
import { Section, SectionHead } from '../PublicLayout'

/**
 * Live fleet: Philippine region map with pulsing active devices, count-up stats and the latest graded scans.
 * Privacy note: once the real backend exists this needs a *public* endpoint that exposes only aggregate,
 * non-sensitive numbers (or switch to illustrative data) — decide before launch.
 */
export default function LiveFleet() {
  const reduce = useReducedMotion()
  const [ref, inView] = useInView<HTMLDivElement>(0.3)
  const { data: devices = [] } = useQuery({ queryKey: ['devices'], queryFn: listDevices, refetchInterval: 15_000 })
  const { data: scans = [] } = useQuery({
    queryKey: ['scans', 'landing-feed'],
    queryFn: () => listScans({ tab: 'all', search: '', deviceId: 'all', chalk: 'all', region: 'all' }),
    refetchInterval: 15_000,
  })

  const online = devices.filter((d) => d.status === 'active').length
  const today = new Date().toDateString()
  const scansToday = scans.filter((s) => new Date(s.capturedAt).toDateString() === today).length
  const graded = scans.filter((s) => s.chalk)
  const regionsWithDevices = new Set(devices.map((d) => d.region)).size
  const latest = graded.slice(0, 4)

  const stats = [
    { label: 'Devices online', value: useCountUp(online, inView), suffix: ` / ${devices.length}` },
    { label: 'Scans today', value: useCountUp(scansToday, inView) },
    { label: 'Samples measured', value: useCountUp(graded.length, inView) },
    { label: 'Regions with devices', value: useCountUp(regionsWithDevices, inView) },
  ]

  return (
    <Section>
      <SectionHead
        eyebrow="Real-time fleet status"
        title="Live from every station"
        body="Each device works offline and syncs when it can, reporting its status with a regular heartbeat. Results appear here once a sample is measured."
      />
      <div ref={ref} className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <Card className="relative overflow-hidden p-3">
          <div className="absolute top-4 left-4 z-10 flex items-center gap-3 text-[11px] text-fg-muted">
            <Badge tone="green" dot>
              Live
            </Badge>
            <span className="hidden items-center gap-1 sm:flex">
              <span className="size-2 rounded-full" style={{ background: STATUS_COLOR.active }} /> Active
            </span>
            <span className="hidden items-center gap-1 sm:flex">
              <span className="size-2 rounded-full" style={{ background: STATUS_COLOR.offline }} /> Offline
            </span>
          </div>
          <div className="h-[300px] rounded-lg bg-surface-2 sm:h-[380px]">
            <RegionMap devices={devices} selectedRegion="all" interactive={false} pulse={!reduce} />
          </div>
        </Card>

        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            {stats.map((st) => (
              <Card key={st.label} className="p-4">
                <div className="eyebrow">{st.label}</div>
                <div className="mt-2 font-geist text-3xl font-semibold tracking-tight tabular-nums">
                  {st.value}
                  {st.suffix && <span className="text-lg text-fg-muted">{st.suffix}</span>}
                </div>
              </Card>
            ))}
          </div>
          <Card className="flex-1 p-4">
            <div className="eyebrow mb-3">Latest samples</div>
            <ul className="space-y-2.5">
              {latest.map((s, i) => (
                <li key={s.id} className="anim-rise flex items-center justify-between gap-3 text-xs" style={{ animationDelay: `${i * 80}ms` }}>
                  <span className="flex min-w-0 items-center gap-2">
                    <ChalkPct pct={s.chalk!.count_chalky_pct} className="w-12" />
                    <span className="text-fg-muted">chalky</span>
                    {s.grade && <GradeBadge grade={s.grade} est short />}
                    <span className="truncate text-fg-muted">{s.region}</span>
                  </span>
                  <span className="shrink-0 text-fg-muted">{timeAgo(s.capturedAt)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </Section>
  )
}
