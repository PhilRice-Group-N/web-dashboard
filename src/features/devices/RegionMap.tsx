import type { Device, DeviceStatus } from '@/api/types'
import { REGIONS } from '@/mocks/seed'
import { cn } from '@/lib/utils'
import { PH_REGIONS } from './phRegions'

export const STATUS_COLOR: Record<DeviceStatus, string> = {
  active: 'var(--primary)',
  offline: 'var(--danger)',
  retired: 'var(--fg-muted)',
}

/** Bounding box (in the generated map's coordinate space) of the regions we deploy to. */
const FOCUS = (() => {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const r of PH_REGIONS.filter((r) => REGIONS.includes(r.name))) {
    for (const m of r.d.matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)) {
      const x = +m[1]!
      const y = +m[2]!
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  const pad = 10
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 }
})()

export function RegionMap({
  devices,
  selectedRegion,
  onSelectRegion,
  interactive = true,
  pulse = false,
  className,
}: {
  /** Animated "radar" ring around pins of regions with an active device. */
  pulse?: boolean
  devices: Device[]
  selectedRegion: string | 'all'
  onSelectRegion?: (r: string | 'all') => void
  /** When false the map is a static preview (e.g. a click target that opens the expanded map). */
  interactive?: boolean
  className?: string
}) {
  const byRegion = new Map<string, Device[]>()
  for (const d of devices) if (d.region) byRegion.set(d.region, [...(byRegion.get(d.region) ?? []), d])
  // Labels/pins are authored for a 400-unit-wide map; scale them to the viewBox. The whole-country view is
  // shown small, so labels get an extra boost to stay readable.
  const k = (FOCUS.w / 400) * 1.9

  return (
    <svg
      viewBox={`${FOCUS.x} ${FOCUS.y} ${FOCUS.w} ${FOCUS.h}`}
      className={cn('h-full w-full', !interactive && 'pointer-events-none', className)}
      role="img"
      aria-label="Map of the Philippine regions with device locations"
    >
      {PH_REGIONS.map((r) => {
        const inScope = REGIONS.includes(r.name)
        const has = byRegion.has(r.name)
        const sel = selectedRegion === r.name
        return (
          <path
            key={r.name}
            d={r.d}
            onClick={inScope && interactive && onSelectRegion ? () => onSelectRegion(sel ? 'all' : r.name) : undefined}
            className={cn('transition-[fill] duration-200', inScope && interactive && 'cursor-pointer hover:opacity-85')}
            fill={
              !inScope
                ? 'color-mix(in oklab, var(--fg) 7%, var(--surface))'
                : sel
                  ? 'var(--gold)'
                  : has
                    ? 'color-mix(in oklab, var(--gold) 70%, var(--surface))'
                    : 'color-mix(in oklab, var(--gold) 38%, var(--surface))'
            }
            stroke={inScope ? 'color-mix(in oklab, var(--gold) 55%, var(--fg))' : 'color-mix(in oklab, var(--fg) 15%, transparent)'}
            strokeWidth={0.3 * k}
          >
            <title>{r.name}</title>
          </path>
        )
      })}
      {PH_REGIONS.filter((r) => byRegion.has(r.name)).map((r) => {
        const ds = byRegion.get(r.name)!
        const status: DeviceStatus = ds.some((d) => d.status === 'active') ? 'active' : ds.some((d) => d.status === 'offline') ? 'offline' : 'retired'
        const label = `${r.name} (${ds.length})`
        const right = r.cx < FOCUS.x + FOCUS.w / 2
        const w = (label.length * 5.4 + 22) * k
        const h = 20 * k
        return (
          <g key={r.name} pointerEvents="none">
            {pulse && status === 'active' && (
              <circle cx={r.cx} cy={r.cy} r={4.5 * k} fill="none" stroke={STATUS_COLOR[status]} strokeWidth={1.5 * k}>
                <animate attributeName="r" values={`${4.5 * k};${16 * k}`} dur="2s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.8;0" dur="2s" repeatCount="indefinite" />
              </circle>
            )}
            <circle cx={r.cx} cy={r.cy} r={4.5 * k} fill={STATUS_COLOR[status]} stroke="white" strokeWidth={1.5 * k} />
            <g transform={`translate(${right ? r.cx + 10 * k : r.cx - 10 * k - w} ${r.cy - h / 2})`}>
              <rect width={w} height={h} rx={h / 2} fill="var(--surface)" stroke="var(--border)" strokeWidth={k} />
              <circle cx={10 * k} cy={h / 2} r={3 * k} fill={STATUS_COLOR[status]} />
              <text x={17 * k} y={13.5 * k} fontSize={9.5 * k} fontWeight={600} fill="var(--fg)" fontFamily="Inter, sans-serif">
                {label}
              </text>
            </g>
          </g>
        )
      })}
    </svg>
  )
}
