import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Dialog } from 'radix-ui'
import { ArrowLeft, Maximize2, Search, X } from 'lucide-react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { USE_MOCKS, listDeviceScans, listDevices, listScans } from '@/api'
import { HAL_MODE_LABEL, ONLINE_WINDOW_MS, type HalMode } from '@/api/devices'
import type { Device, DeviceStatus } from '@/api/types'
import { useCurrentUser } from '@/auth/session'
import { REGIONS } from '@/mocks/seed'
import { PageBody, Topbar } from '@/components/layout/AppShell'
import { ChalkPct, GradeBadge } from '@/components/grade'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardHeader, Chip, EmptyState, Input, Kpi, QueryError, Select, Skeleton } from '@/components/ui/primitives'
import { GRADES, GRADE_COLOR, GRADE_LABEL } from '@/lib/grading'
import { cn, fmtDate, fmtFull, timeAgo } from '@/lib/utils'
import { chartTooltip } from '@/features/analytics/chartTheme'
import { cultivarLabel } from '@/lib/cultivar'
import { RegionMap, STATUS_COLOR } from './RegionMap'
import { DeviceCredentials, RegisterDeviceButton, RetireDeviceButton } from './DeviceAdmin'

/** Geist for KPI figures — tabular digits so counts don't shift width as they update. */
/** CPU temperature at which the device is flagged (the Pi 5 throttles at 85 °C). */
const TEMP_WARN = 70
const GEIST = 'font-geist font-semibold tracking-tight tabular-nums'

const STATUS_TONE: Record<DeviceStatus, 'green' | 'red' | 'neutral'> = { active: 'green', offline: 'red', retired: 'neutral' }
const STATUS_LABEL: Record<DeviceStatus, string> = { active: 'Online', offline: 'Offline', retired: 'Retired' }
const STATUSES: DeviceStatus[] = ['active', 'offline', 'retired']

/**
 * Live mode reads /v1/devices, which has no region or telemetry (api-server#70): the region map, region filter
 * and CPU/temperature are demo only.
 */
const LIVE = !USE_MOCKS
const ONLINE_MINUTES = ONLINE_WINDOW_MS / 60_000

const halLabel = (m: string | null) => (m ? (HAL_MODE_LABEL[m as HalMode] ?? m) : '—')
const lastSeenLabel = (iso: string | null) => (iso ? timeAgo(iso) : 'Never')

export default function DevicesPage() {
  const { device: selectedId } = useSearch({ from: '/app/devices' })
  const navigate = useNavigate({ from: '/devices' })
  const [status, setStatus] = useState<DeviceStatus | 'all'>('all')
  const [region, setRegion] = useState<string | 'all'>('all')
  const [q, setQ] = useState('')
  const [mapOpen, setMapOpen] = useState(false)
  const isAdmin = useCurrentUser()?.role === 'admin'

  const { data: devices, isLoading, error, refetch } = useQuery({ queryKey: ['devices'], queryFn: listDevices, refetchInterval: 30_000 })
  const { data: allScans } = useQuery({ queryKey: ['scans', 'devices-page'], queryFn: () => listScans({ tab: 'all', search: '', deviceId: 'all', chalk: 'all', region: 'all' }) })

  const today = new Date().toDateString()
  const scansToday = allScans?.filter((s) => new Date(s.capturedAt).toDateString() === today).length ?? 0
  const filtered = useMemo(
    () =>
      (devices ?? []).filter(
        (d) => (status === 'all' || d.status === status) && (region === 'all' || d.region === region) && `${d.name} ${d.id}`.toLowerCase().includes(q.toLowerCase()),
      ),
    [devices, status, region, q],
  )
  const selected = devices?.find((d) => d.id === selectedId)
  const select = (id?: string) => navigate({ search: { device: id }, resetScroll: false })

  const count = (st: DeviceStatus) => devices?.filter((d) => d.status === st).length ?? 0
  const active = count('active')
  const retired = count('retired')
  /** Devices that can still sign in. */
  const fleet = devices && devices.length - retired
  const reporting = devices?.filter((d) => d.telemetry) ?? []
  const hottest = reporting.length ? Math.max(...reporting.map((d) => d.telemetry!.temp)) : null
  const regions = [...new Set(devices?.flatMap((d) => (d.region ? [d.region] : [])))]

  return (
    <>
      <Topbar
        title="Devices"
        subtitle={LIVE ? 'Capture devices registered on the server and when each was last seen.' : 'Where each device is, how it is running and what it scanned.'}
      />
      <PageBody>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <Kpi
            label="Total devices"
            valueClassName={GEIST}
            value={fleet ?? '–'}
            hint={devices && (LIVE ? (retired ? `Plus ${retired} retired` : 'None retired') : `Across ${regions.length} regions`)}
          />
          <Kpi label="Online devices" valueClassName={GEIST} value={active} hint={fleet != null && (fleet === active ? 'All online' : `${fleet - active} offline`)} />
          {LIVE ? (
            <>
              <Kpi label="Offline devices" valueClassName={GEIST} value={count('offline')} hint={`Not seen in the last ${ONLINE_MINUTES} minutes`} />
              <Kpi label="Retired devices" valueClassName={GEIST} value={retired} hint="Can no longer sign in" />
            </>
          ) : (
            <>
              <Kpi label="Scans today" valueClassName={GEIST} value={scansToday} hint="Across every device" />
              <Kpi
                label="Hottest device"
                valueClassName={GEIST}
                value={hottest != null ? `${hottest}°C` : '—'}
                hint={
                  hottest == null
                    ? 'No device is reporting health'
                    : hottest >= TEMP_WARN
                      ? `At or above ${TEMP_WARN}°C. Check the cooling.`
                      : `Below ${TEMP_WARN}°C. The Pi 5 throttles at 85°C.`
                }
              />
            </>
          )}
        </div>

        <div className={cn('grid gap-4 [&>*]:min-w-0', !LIVE && 'xl:grid-cols-[1fr_1.05fr]')}>
          {!LIVE && (
            <Card>
              <CardHeader title="Region map" subtitle="Devices by region with status pins. Click the map to expand it." actions={<MapLegend />} />
              <button
                type="button"
                onClick={() => setMapOpen(true)}
                className="group relative mx-4 mb-3 block w-[calc(100%-2rem)] cursor-zoom-in overflow-hidden rounded-lg bg-surface-2 text-left ring-primary/30 transition-shadow hover:ring-2"
                aria-label="Expand region map"
              >
                <div className="h-[280px] p-3 transition-transform duration-300 ease-out group-hover:scale-[1.02] sm:h-[340px]">
                  {devices && <RegionMap devices={devices} selectedRegion={region} interactive={false} />}
                </div>
                <span className="absolute right-3 bottom-3 flex items-center gap-1.5 rounded-full border border-border bg-surface/95 px-3 py-1.5 text-[11px] font-medium shadow-sm">
                  <Maximize2 className="size-3.5" /> Expand map
                </span>
              </button>
              <div className="flex flex-wrap gap-1.5 px-4 pb-4">
                {[
                  `${fleet ?? 0} devices`,
                  `${regions.length} regions`,
                  `${active} online`,
                  `${count('offline')} offline`,
                  ...(retired ? [`${retired} retired`] : []),
                  `${scansToday} scans today`,
                ].map((t) => (
                  <Badge key={t} tone="outline">
                    {t}
                  </Badge>
                ))}
              </div>
            </Card>
          )}

          <div className="space-y-4">
            <Card>
              <CardHeader
                title="Filters"
                subtitle={LIVE ? 'Narrow the fleet by name or status.' : 'Narrow the fleet by region, name or status.'}
                actions={
                  <>
                    <Chip active={status === 'all'} onClick={() => setStatus('all')}>
                      All
                    </Chip>
                    {STATUSES.map((s) => (
                      <Chip key={s} active={status === s} onClick={() => setStatus(s)}>
                        {STATUS_LABEL[s]}
                      </Chip>
                    ))}
                  </>
                }
              />
              <div className="space-y-3 px-4 pb-4 sm:px-5">
                <div className={cn('grid gap-2', !LIVE && 'sm:grid-cols-[1fr_180px]')}>
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-muted" />
                    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search devices…" className="h-9 pl-9 text-xs" aria-label="Search devices" />
                  </div>
                  {!LIVE && (
                    <Select value={region} onChange={(e) => setRegion(e.target.value)} className="[&_select]:h-9 [&_select]:text-xs" aria-label="Region">
                      <option value="all">All regions</option>
                      {REGIONS.map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                    </Select>
                  )}
                </div>
                <div className="scrollbar-none flex gap-1.5 overflow-x-auto">
                  {regions.map((r) => (
                    <Chip key={r} active={region === r} onClick={() => setRegion(region === r ? 'all' : r)}>
                      {r}
                    </Chip>
                  ))}
                  {devices?.map((d) => (
                    <Chip key={d.id} active={selectedId === d.id} onClick={() => select(d.id)}>
                      {d.name}
                    </Chip>
                  ))}
                </div>
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Device cards"
                subtitle={LIVE ? `Online means the server saw the device in the last ${ONLINE_MINUTES} minutes.` : 'Status, last sync and health reported by each device'}
                actions={
                  <>
                    <Badge tone="outline">{filtered.length} devices</Badge>
                    {isAdmin && <RegisterDeviceButton />}
                  </>
                }
              />
              <div className={cn('grid gap-3 px-4 pb-4 sm:grid-cols-2 sm:px-5', LIVE && 'xl:grid-cols-3')}>
                {isLoading && Array.from({ length: 2 }, (_, i) => <Skeleton key={i} className="h-40" />)}
                {error && !devices && <QueryError className="sm:col-span-2 xl:col-span-full" error={error} what="devices" onRetry={() => refetch()} />}
                {!isLoading && !error && !filtered.length && (
                  <EmptyState
                    className="sm:col-span-2 xl:col-span-full"
                    title={devices?.length ? 'No devices match' : 'No devices registered'}
                    body={
                      devices?.length ? 'Clear the filters to see the whole fleet.' : isAdmin ? 'Register a device to add it to the fleet.' : 'An admin registers capture devices.'
                    }
                  />
                )}
                {filtered.map((d) => (
                  <DeviceCard key={d.id} device={d} selected={d.id === selectedId} onClick={() => select(d.id)} />
                ))}
              </div>
            </Card>
          </div>
        </div>

        {selected ? (
          <DeviceDetail device={selected} isAdmin={isAdmin} onBack={() => select(undefined)} />
        ) : (
          <EmptyState title="Select a device" body="Choose a device card or chip above to see its health and recent results." />
        )}
      </PageBody>
      {!LIVE && (
        <MapExpanded open={mapOpen} onOpenChange={setMapOpen} devices={devices ?? []} region={region} onRegion={setRegion} onDevice={(id) => (select(id), setMapOpen(false))} />
      )}
    </>
  )
}

function MapLegend() {
  return (
    <div className="flex gap-3 text-[11px] text-fg-muted">
      {(['active', 'offline'] as const).map((s) => (
        <span key={s} className="flex items-center gap-1">
          <span className="size-2 rounded-full" style={{ background: STATUS_COLOR[s] }} />
          {STATUS_LABEL[s]}
        </span>
      ))}
    </div>
  )
}

/** Full-size map: click a region to filter the fleet, or a device to open its details. */
function MapExpanded({
  open,
  onOpenChange,
  devices,
  region,
  onRegion,
  onDevice,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  devices: Device[]
  region: string | 'all'
  onRegion: (r: string | 'all') => void
  onDevice: (id: string) => void
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="anim-overlay fixed inset-0 z-50 bg-forest/50 backdrop-blur-[2px]" />
        <Dialog.Content className="anim-modal fixed top-1/2 left-1/2 z-50 flex h-[min(88dvh,820px)] w-[calc(100%-1.5rem)] max-w-6xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl focus:outline-none">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div>
              <Dialog.Title className="font-serif text-xl">Region map</Dialog.Title>
              <Dialog.Description className="text-xs text-fg-muted">Click a region to filter the fleet. Click it again to clear.</Dialog.Description>
            </div>
            <div className="flex items-center gap-4">
              <span className="hidden sm:block">
                <MapLegend />
              </span>
              <Dialog.Close className="flex size-8 items-center justify-center rounded-md border border-border text-fg-muted hover:bg-muted" aria-label="Close map">
                <X className="size-4" />
              </Dialog.Close>
            </div>
          </div>
          <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto] md:grid-cols-[1fr_260px] md:grid-rows-1">
            <div className="min-h-0 bg-surface-2 p-4">
              <RegionMap devices={devices} selectedRegion={region} onSelectRegion={onRegion} />
            </div>
            <div className="max-h-44 overflow-y-auto border-t border-border p-4 md:max-h-none md:border-t-0 md:border-l">
              <div className="eyebrow mb-2">Regions</div>
              <ul className="space-y-1.5">
                <li>
                  <button
                    type="button"
                    onClick={() => onRegion('all')}
                    className={cn('w-full rounded-md px-3 py-2 text-left text-xs', region === 'all' ? 'bg-primary text-primary-fg' : 'hover:bg-muted')}
                  >
                    All regions <span className="float-right opacity-70">{devices.length}</span>
                  </button>
                </li>
                {REGIONS.map((r) => {
                  const ds = devices.filter((d) => d.region === r)
                  return (
                    <li key={r}>
                      <button
                        type="button"
                        onClick={() => onRegion(region === r ? 'all' : r)}
                        className={cn('w-full rounded-md px-3 py-2 text-left text-xs', region === r ? 'bg-primary text-primary-fg' : 'hover:bg-muted')}
                      >
                        {r} <span className="float-right opacity-70">{ds.length}</span>
                      </button>
                      {ds.length > 0 && (
                        <ul className="mt-1 ml-3 space-y-1 border-l border-border pl-2">
                          {ds.map((d) => (
                            <li key={d.id}>
                              <button
                                type="button"
                                onClick={() => onDevice(d.id)}
                                className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-fg-muted hover:bg-muted hover:text-fg"
                              >
                                <span className="size-1.5 rounded-full" style={{ background: STATUS_COLOR[d.status] }} />
                                {d.name}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function DeviceCard({ device, selected, onClick }: { device: Device; selected: boolean; onClick: () => void }) {
  const t = device.telemetry
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-lg border bg-surface p-3.5 text-left transition-colors hover:bg-surface-2',
        selected ? 'border-primary ring-2 ring-primary/20' : 'border-border',
        device.status === 'retired' && !selected && 'opacity-70',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{device.name}</div>
          <div className="font-mono text-[10px] text-fg-muted">shortID {device.id.slice(0, 8)}</div>
        </div>
        <Badge tone={STATUS_TONE[device.status]}>{STATUS_LABEL[device.status]}</Badge>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {device.region && <Badge tone="neutral">{device.region}</Badge>}
        {LIVE && <Badge tone="neutral">{halLabel(device.halMode)}</Badge>}
      </div>
      <div className={cn('mt-3 grid gap-1.5', LIVE ? 'grid-cols-2' : 'grid-cols-3')}>
        {(LIVE
          ? [['Profile', device.hardwareProfile ?? '—'], device.retiredAt ? ['Retired', timeAgo(device.retiredAt)] : ['Last seen', lastSeenLabel(device.lastSeen)]]
          : [
              ['CPU', t ? `${t.cpu}%` : '—'],
              ['Temp', t ? `${t.temp}°C` : '—'],
              ['Last sync', lastSeenLabel(device.lastSeen)],
            ]
        ).map(([k, v]) => (
          <div key={k} className="rounded-md bg-surface-2 px-2 py-1.5">
            <div className="truncate text-[9px] text-fg-muted">{k}</div>
            <div className={cn('truncate text-xs font-semibold', k === 'Temp' && t && t.temp >= TEMP_WARN && 'text-danger')}>{v}</div>
          </div>
        ))}
      </div>
    </button>
  )
}

function Ring({ label, value, unit = '%', max = 100 }: { label: string; value: number | null; unit?: string; max?: number }) {
  const r = 34
  const c = 2 * Math.PI * r
  const pct = value == null ? 0 : Math.min(1, value / max)
  const color = pct > 0.85 ? 'var(--danger)' : pct > 0.65 ? 'var(--gold)' : 'var(--primary)'
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative size-20 sm:size-24">
        <svg viewBox="0 0 80 80" className="size-full -rotate-90">
          <circle cx="40" cy="40" r={r} fill="none" stroke="var(--muted)" strokeWidth="7" />
          <circle cx="40" cy="40" r={r} fill="none" stroke={color} strokeWidth="7" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} strokeLinecap="round" />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[10px] text-fg-muted">{label}</span>
          <span className="text-sm font-semibold">{value == null ? '—' : `${value}${unit}`}</span>
        </div>
      </div>
    </div>
  )
}

function DeviceDetail({ device, isAdmin, onBack }: { device: Device; isAdmin: boolean; onBack: () => void }) {
  const {
    data: scans,
    isLoading: scansLoading,
    error: scansError,
    refetch: refetchScans,
  } = useQuery({ queryKey: ['device-scans', device.id], queryFn: () => listDeviceScans(device.id) })
  const t = device.telemetry

  const dist = GRADES.map((g) => ({ grade: g, name: GRADE_LABEL[g], value: scans?.filter((s) => s.grade === g).length ?? 0 }))
  const total = dist.reduce((a, d) => a + d.value, 0)
  const graded = scans?.filter((s) => s.chalk) ?? []
  const avgChalky = graded.length ? graded.reduce((a, s) => a + s.chalk!.count_chalky_pct, 0) / graded.length : null

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl">{device.name}</h2>
          <p className="text-xs text-fg-muted">Device details</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onBack}>
            <ArrowLeft /> Back to fleet
          </Button>
          {isAdmin && device.status !== 'retired' && <RetireDeviceButton device={device} />}
          <Badge tone={STATUS_TONE[device.status]}>{STATUS_LABEL[device.status]}</Badge>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Device ID', device.id],
          LIVE ? ['Hardware', `${halLabel(device.halMode)} · ${device.hardwareProfile ?? '—'}`] : ['Region', device.region ?? '—'],
          [LIVE ? 'Last seen' : 'Last sync', device.lastSeen ? `${timeAgo(device.lastSeen)}, ${fmtFull(device.lastSeen)}` : 'Never'],
          device.retiredAt ? ['Retired', fmtFull(device.retiredAt)] : ['Registered', device.registeredAt ? fmtDate(device.registeredAt) : '—'],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-surface-2 p-3">
            <div className="eyebrow">{k}</div>
            <div className="mt-1 text-xs font-semibold break-all">{v}</div>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_300px]">
        {LIVE ? (
          <div className="rounded-lg bg-surface-2 p-4">
            <div className="text-sm font-semibold">Health</div>
            <p className="mt-2 text-xs text-fg-muted">
              The server does not report CPU load or temperature yet, only when it last saw the device. A device is online when it was seen in the last {ONLINE_MINUTES} minutes.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              {[
                ['CPU', '—'],
                ['Temp', '—'],
              ].map(([k, v]) => (
                <div key={k} className="rounded-md bg-surface px-3 py-2">
                  <div className="text-[10px] text-fg-muted">{k}</div>
                  <div className="font-semibold">{v}</div>
                </div>
              ))}
            </div>
            <div className="mt-2 rounded-md bg-surface p-3 text-xs">
              <div className="flex items-center gap-2 text-fg-muted">
                Avg chalky (recent {graded.length} runs) <DemoBadge />
              </div>
              <div className="mt-0.5 text-lg">{avgChalky != null ? <ChalkPct pct={avgChalky} /> : '—'}</div>
            </div>
          </div>
        ) : (
          <div className="rounded-lg bg-surface-2 p-4">
            <div className="text-sm font-semibold">Health{!t && <span className="ml-2 font-normal text-fg-muted">Not reported since the device went offline.</span>}</div>
            <div className="mt-4 flex flex-wrap items-center gap-6">
              <Ring label="CPU" value={t?.cpu ?? null} />
              <Ring label="Temp" value={t?.temp ?? null} unit="°C" max={85} />
              <div className="min-w-40 flex-1 space-y-2 text-xs">
                <div className="rounded-md bg-surface p-3">
                  <div className="text-fg-muted">Avg chalky (recent {graded.length} runs)</div>
                  <div className="mt-0.5 text-lg">{avgChalky != null ? <ChalkPct pct={avgChalky} /> : '—'}</div>
                </div>
                <p className="text-[11px] text-fg-muted">Health is sent with the device heartbeat. The ring turns gold at 65% and red at 85% of its range.</p>
              </div>
            </div>
          </div>
        )}
        <div className="rounded-lg bg-surface-2 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold">Estimated grade distribution {LIVE && <DemoBadge />}</div>
          <div className="relative mx-auto h-40 w-40">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={total ? dist : [{ name: 'None', value: 1 }]} dataKey="value" innerRadius={48} outerRadius={70} paddingAngle={total ? 2 : 0} stroke="none">
                  {(total ? dist : [{ grade: 'none' }]).map((d) => (
                    <Cell key={d.grade} fill={d.grade === 'none' ? 'var(--muted)' : GRADE_COLOR[d.grade as keyof typeof GRADE_COLOR]} />
                  ))}
                </Pie>
                {total > 0 && <Tooltip {...chartTooltip} />}
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[10px] text-fg-muted">Scans</span>
              <span className="font-serif text-2xl">{total}</span>
            </div>
          </div>
          <dl className="mt-2 space-y-1 text-[11px]">
            {dist.map((d) => (
              <div key={d.grade} className="flex items-center justify-between">
                <dt className="flex items-center gap-1.5 text-fg-muted">
                  <span className="size-2 rounded-full" style={{ background: GRADE_COLOR[d.grade] }} />
                  {d.name}
                </dt>
                <dd className="font-semibold">{d.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="mt-4">
        <div className="rounded-lg bg-surface-2 p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2 text-sm font-semibold">Recent scans {LIVE && <DemoBadge />}</div>
          {LIVE && <p className="-mt-2 mb-3 text-[11px] text-fg-muted">Demo data: runs can’t be filtered by device on the server yet.</p>}
          {scansLoading ? (
            <Skeleton className="h-32" />
          ) : scansError && !scans ? (
            <QueryError error={scansError} what="this device’s scans" onRetry={() => refetchScans()} />
          ) : !scans?.length ? (
            <EmptyState title="No scans yet" body="Scans from this device will appear here." className="bg-surface" />
          ) : (
            <div className="overflow-x-auto rounded-md bg-surface">
              <table className="w-full min-w-[440px] text-xs">
                <thead>
                  <tr className="eyebrow border-b border-border text-left">
                    {['Date', 'Cultivar', 'Operator', 'Chalky', 'Est. grade', 'Status', ''].map((h) => (
                      <th key={h} className="px-3 py-2 font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {scans.map((s) => (
                    <tr key={s.id} className="border-b border-border last:border-0">
                      <td className="px-3 py-2.5 whitespace-nowrap">{fmtFull(s.capturedAt)}</td>
                      <td className="px-3 py-2.5 text-fg-muted">{cultivarLabel(s.cultivar)}</td>
                      <td className="px-3 py-2.5">{s.operator}</td>
                      <td className="px-3 py-2.5">{s.chalk ? <ChalkPct pct={s.chalk.count_chalky_pct} /> : '—'}</td>
                      <td className="px-3 py-2.5">{s.grade ? <GradeBadge grade={s.grade} est short /> : '—'}</td>
                      <td className="px-3 py-2.5 text-fg-muted">{s.status}</td>
                      <td className="px-3 py-2.5">
                        <Link to="/scans/$scanId" params={{ scanId: s.id }} className="font-semibold hover:underline">
                          View
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {isAdmin && (
        <div className="mt-4">
          <DeviceCredentials deviceId={device.id} />
        </div>
      )}
    </Card>
  )
}

/** Marks per-device scan figures that are still demo data in live mode (api-server#77). */
function DemoBadge() {
  return (
    <Badge tone="gold" title="Runs can’t be filtered by device on the server yet, so this is demo data.">
      Demo data
    </Badge>
  )
}
