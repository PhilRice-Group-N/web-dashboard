/**
 * API layer. Every page talks to the backend ONLY through these functions.
 * Most still read/write in-memory mock data with simulated latency (see `USE_MOCKS` in ./http).
 * As api-server routes land, replace each body with a `request()` call — signatures stay the same.
 */
import { devices, scans, suggestions } from '@/mocks/seed'
import { FACTORS, GRADES, type Factor, type Grade } from '@/lib/grading'
import { chalkiness, estimateGrade, estimatedFactors } from '@/lib/chalkiness'
import { sleep } from '@/lib/utils'
import { API_BASE, ApiError, USE_MOCKS } from './http'
import { getApiScan, listApiScans } from './runs'
import { useSession } from '@/auth/session'
import type { AnalyticsFilters, HealthResponse, ResultsQuery, Scan, Suggestion, TestGradingInput } from './types'

/** Name used to attribute mock writes (suggestions, test sessions) to the signed-in user. */
const currentName = () => {
  const s = useSession.getState().state
  return s.status === 'active' ? s.user.displayName : null
}

export { ApiError, USE_MOCKS } from './http'

const latency = () => sleep(180 + Math.random() * 220)

// ---------- Server health (live endpoint) ----------

/**
 * GET /v1/health. The server answers 503 with the same HealthResponse body when its database is down,
 * so that case is returned as data (status "degraded") rather than thrown.
 */
export async function getHealth(): Promise<HealthResponse> {
  let res: Response
  try {
    res = await fetch(`${API_BASE}/v1/health`, { headers: { Accept: 'application/json' } })
  } catch {
    throw new ApiError('Cannot reach the GrainVision server.', 0, 'network_error')
  }
  const body = (await res.json().catch(() => null)) as HealthResponse | null
  if (body && typeof body.database_reachable === 'boolean') return body
  throw new ApiError(`Health check failed (${res.status}).`, res.status, `http_${res.status}`)
}

// ---------- Results / scans ----------

/** Chalky % at or above this flags a scan for attention. */
export const HIGH_CHALK_PCT = 10

export const chalkBand = (pct: number) => (pct < 5 ? 'low' : pct < HIGH_CHALK_PCT ? 'mid' : 'high')

/** Failed runs, highly chalky samples, and runs whose RGB/NIR registration was poor (> 2 px). */
export function scanNeedsAttention(s: Scan) {
  return s.status === 'failed' || (s.chalk != null && s.chalk.count_chalky_pct >= HIGH_CHALK_PCT) || (s.registrationPx != null && s.registrationPx > 2)
}

export async function listScans(q: ResultsQuery): Promise<Scan[]> {
  if (!USE_MOCKS) return listApiScans(q, chalkBand, scanNeedsAttention)
  await latency()
  const term = q.search.trim().toLowerCase()
  return scans.filter((s) => {
    if (q.tab === 'attention' && !scanNeedsAttention(s)) return false
    if (q.chalk !== 'all' && (!s.chalk || chalkBand(s.chalk.count_chalky_pct) !== q.chalk)) return false
    if (q.deviceId !== 'all' && s.deviceId !== q.deviceId) return false
    if (q.region !== 'all' && s.region !== q.region) return false
    if (q.from && s.capturedAt < q.from) return false
    if (q.to && s.capturedAt > `${q.to}T23:59:59`) return false
    if (term) {
      const hay = [s.id, s.deviceId, s.operator, s.variety ?? '', s.grade ?? '', s.limitingFactor ?? '', s.status, `model ${s.model.config}`].join(' ').toLowerCase()
      if (!hay.includes(term)) return false
    }
    return true
  })
}

export async function getResultsSummary(region: string | 'all') {
  if (!USE_MOCKS) {
    const all = await listApiScans({ tab: 'all', chalk: 'all', search: '', deviceId: 'all', region }, chalkBand, scanNeedsAttention)
    const today = new Date().toDateString()
    const yesterday = new Date(Date.now() - 86_400_000).toDateString()
    const scansToday = all.filter((s) => new Date(s.capturedAt).toDateString() === today).length
    const scansYesterday = all.filter((s) => new Date(s.capturedAt).toDateString() === yesterday).length
    const graded = all.filter((s) => s.chalk != null)
    const latest = graded[0] ?? null
    return {
      scansToday,
      scansDelta: scansToday - scansYesterday,
      online: 1,
      totalDevices: 1,
      avgChalkyPct: latest?.chalk?.count_chalky_pct ?? null,
      meanRChalk: latest?.chalk?.mean_r_chalk ?? null,
      recentRuns: graded.length,
      attentionCount: all.filter(scanNeedsAttention).length,
    }
  }
  await latency()
  const inRegion = scans.filter((s) => region === 'all' || s.region === region)
  const today = new Date().toDateString()
  const yesterday = new Date(Date.now() - 86_400_000).toDateString()
  const scansToday = inRegion.filter((s) => new Date(s.capturedAt).toDateString() === today).length
  const scansYesterday = inRegion.filter((s) => new Date(s.capturedAt).toDateString() === yesterday).length
  // Chalkiness KPIs over the last 7 days of completed runs.
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString()
  const recent = inRegion.filter((s) => s.chalk && s.capturedAt >= weekAgo)
  const mean = (fn: (s: Scan) => number) => (recent.length ? recent.reduce((a, s) => a + fn(s), 0) / recent.length : null)
  const online = devices.filter((d) => d.status === 'active').length
  return {
    scansToday,
    scansDelta: scansToday - scansYesterday,
    online,
    totalDevices: devices.length,
    avgChalkyPct: mean((s) => s.chalk!.count_chalky_pct),
    meanRChalk: mean((s) => s.chalk!.mean_r_chalk),
    recentRuns: recent.length,
    attentionCount: inRegion.filter(scanNeedsAttention).length,
  }
}

export async function getScan(id: string): Promise<Scan> {
  if (!USE_MOCKS) return getApiScan(id)
  await latency()
  const s = scans.find((x) => x.id === id)
  if (!s) throw new ApiError('Scan not found.', 404, 'not_found')
  return structuredClone(s)
}

// ---------- Devices ----------

export async function listDevices() {
  await latency()
  return structuredClone(devices)
}

export async function listDeviceScans(deviceId: string) {
  await latency()
  return scans.filter((s) => s.deviceId === deviceId).slice(0, 8)
}

// ---------- Analytics ----------

export interface AnalyticsPoint {
  date: string
  samples: number
  avgChalkyPct: number
  meanRChalk: number
  avgBroken: number
  avgChalky: number
  avgDiscolored: number
  avgRed: number
  foreignMatter: number
  paddy: number
  grades: Record<Grade, number>
}

export async function getAnalytics(f: AnalyticsFilters) {
  await latency()
  const rows = scans.filter((s) => {
    if (!s.factors || !s.grade) return false
    if (f.region !== 'all' && s.region !== f.region) return false
    if (f.station !== 'all' && s.deviceId !== f.station) return false
    if (f.grades !== 'all' && !f.grades.includes(s.grade)) return false
    const d = s.capturedAt.slice(0, 10)
    return d >= f.from && d <= f.to
  })

  const byDay = new Map<string, Scan[]>()
  for (const s of rows) {
    const d = s.capturedAt.slice(0, 10)
    byDay.set(d, [...(byDay.get(d) ?? []), s])
  }
  const avg = (xs: Scan[], fn: (s: Scan) => number) => (xs.length ? +(xs.reduce((a, s) => a + fn(s), 0) / xs.length).toFixed(2) : 0)
  const series: AnalyticsPoint[] = [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, xs]) => ({
      date,
      samples: xs.length,
      avgChalkyPct: avg(xs, (s) => s.chalk!.count_chalky_pct),
      meanRChalk: +(xs.reduce((a, s) => a + s.chalk!.mean_r_chalk, 0) / xs.length).toFixed(3),
      avgBroken: avg(xs, (s) => s.factors!.broken),
      avgChalky: avg(xs, (s) => s.factors!.chalky),
      avgDiscolored: avg(xs, (s) => s.factors!.discolored),
      avgRed: avg(xs, (s) => s.factors!.red),
      foreignMatter: avg(xs, (s) => s.foreignCount),
      paddy: avg(xs, (s) => s.paddyCount),
      grades: Object.fromEntries(GRADES.map((g) => [g, xs.filter((s) => s.grade === g).length])) as Record<Grade, number>,
    }))

  const limiting = Object.fromEntries(FACTORS.map((fa) => [fa, rows.filter((s) => s.limitingFactor === fa).length])) as Record<Factor, number>
  const topLimiting = (Object.entries(limiting) as [Factor, number][]).sort((a, b) => b[1] - a[1])[0]

  // Chalkiness grouped by a key, sorted most chalky first.
  const groupChalk = (key: (s: Scan) => string) =>
    [...new Set(rows.map(key))]
      .map((name) => {
        const xs = rows.filter((s) => key(s) === name)
        return { name, runs: xs.length, chalky: avg(xs, (s) => s.chalk!.count_chalky_pct), meanR: +(xs.reduce((a, s) => a + s.chalk!.mean_r_chalk, 0) / xs.length).toFixed(3) }
      })
      .sort((a, b) => b.chalky - a.chalky)
  const deviceName = Object.fromEntries(devices.map((d) => [d.id, d.name]))

  // Per-kernel R_chalk histogram (0.05 bins) over every rice kernel in range.
  const rHist = Array.from({ length: 20 }, (_, i) => ({ from: +(i * 0.05).toFixed(2), kernels: 0 }))
  for (const s of rows) for (const k of s.kernels) if (k.r_chalk != null) rHist[Math.min(19, Math.floor(k.r_chalk / 0.05))]!.kernels++

  // Four-way model comparison: configuration × quantification method.
  const models = (['A', 'B', 'C', 'D'] as const).flatMap((config) =>
    (['end_to_end', 'two_stage'] as const).map((method) => {
      const xs = rows.filter((s) => s.model.config === config && s.model.method === method)
      return {
        config,
        method,
        runs: xs.length,
        chalky: xs.length ? avg(xs, (s) => s.chalk!.count_chalky_pct) : null,
        meanR: xs.length ? +(xs.reduce((a, s) => a + s.chalk!.mean_r_chalk, 0) / xs.length).toFixed(3) : null,
        msPerPair: xs.length ? Math.round(xs.reduce((a, s) => a + (s.processingMs ?? 0) / Math.max(1, s.pairs), 0) / xs.length) : null,
      }
    }),
  )

  return {
    total: rows.length,
    avgChalkyPct: avg(rows, (s) => s.chalk!.count_chalky_pct),
    meanRChalk: rows.length ? +(rows.reduce((a, s) => a + s.chalk!.mean_r_chalk, 0) / rows.length).toFixed(3) : 0,
    kernels: rows.reduce((a, s) => a + s.chalk!.kernel_count, 0),
    topLimiting: topLimiting && topLimiting[1] > 0 ? topLimiting[0] : null,
    series,
    limiting,
    rHist,
    models,
    byVariety: groupChalk((s) => s.variety ?? 'Unspecified'),
    byDevice: groupChalk((s) => deviceName[s.deviceId] ?? s.deviceId),
    byRegion: groupChalk((s) => s.region),
  }
}

export const METRICS = {
  chalky: { label: 'Chalky kernels', unit: '%', get: (s: Scan) => s.chalk!.count_chalky_pct },
  meanRChalk: { label: 'Mean R_chalk', unit: '', get: (s: Scan) => s.chalk!.mean_r_chalk },
  broken: { label: 'Est. broken kernels', unit: '%', get: (s: Scan) => s.factors!.broken },
  discolored: { label: 'Discolored kernels', unit: '%', get: (s: Scan) => s.factors!.discolored },
  red: { label: 'Red kernels', unit: '%', get: (s: Scan) => s.factors!.red },
  foreignMatter: { label: 'Foreign matter', unit: '', get: (s: Scan) => s.foreignCount },
  paddy: { label: 'Paddy count', unit: '', get: (s: Scan) => s.paddyCount },
  totalGrains: { label: 'Kernels', unit: '', get: (s: Scan) => s.chalk!.kernel_count },
  samples: { label: 'Samples', unit: '', get: () => 1 },
} as const
export type MetricKey = keyof typeof METRICS
export type Granularity = 'hourly' | 'daily' | 'weekly' | 'monthly'
export type Aggregation = 'avg' | 'sum' | 'min' | 'max'

function bucket(iso: string, g: Granularity) {
  const d = new Date(iso)
  if (g === 'hourly') return iso.slice(0, 13) + ':00'
  if (g === 'daily') return iso.slice(0, 10)
  if (g === 'monthly') return iso.slice(0, 7)
  const day = (d.getUTCDay() + 6) % 7
  d.setUTCDate(d.getUTCDate() - day)
  return d.toISOString().slice(0, 10)
}

function aggregate(xs: number[], a: Aggregation) {
  if (!xs.length) return 0
  const v = a === 'sum' ? xs.reduce((p, x) => p + x, 0) : a === 'min' ? Math.min(...xs) : a === 'max' ? Math.max(...xs) : xs.reduce((p, x) => p + x, 0) / xs.length
  return +v.toFixed(2)
}

export async function getMetricSeries(f: AnalyticsFilters, metrics: MetricKey[], granularity: Granularity, aggregation: Aggregation) {
  await latency()
  const rows = scans.filter((s) => {
    if (!s.factors || !s.grade) return false
    if (f.region !== 'all' && s.region !== f.region) return false
    if (f.station !== 'all' && s.deviceId !== f.station) return false
    if (f.grades !== 'all' && !f.grades.includes(s.grade)) return false
    const d = s.capturedAt.slice(0, 10)
    return d >= f.from && d <= f.to
  })
  const groups = new Map<string, Scan[]>()
  for (const s of rows) {
    const k = bucket(s.capturedAt, granularity)
    groups.set(k, [...(groups.get(k) ?? []), s])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, xs]) => ({
      date,
      ...Object.fromEntries(metrics.map((m) => [m, m === 'samples' ? xs.length : aggregate(xs.map(METRICS[m].get), aggregation)])),
    })) as ({ date: string } & Record<MetricKey, number>)[]
}

// ---------- Suggestions ----------

export async function listSuggestions(): Promise<Suggestion[]> {
  await latency()
  return [...suggestions].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function createSuggestion(input: { title: string; details: string }): Promise<Suggestion> {
  await latency()
  const s: Suggestion = {
    id: crypto.randomUUID(),
    ...input,
    author: currentName() ?? 'Anonymous',
    createdAt: new Date().toISOString(),
  }
  suggestions.unshift(s)
  return s
}

// ---------- Test grading ----------

export async function submitTestGrading(input: TestGradingInput): Promise<Scan> {
  await sleep(1400)
  const usable = input.pairs.filter((p) => p.white && p.ir)
  if (!usable.length) throw new ApiError('Add at least one complete RGB + NIR image pair.', 422, 'validation_error')
  const template = scans.find((s) => s.grade === 'g3') ?? scans.find((s) => s.grade)!
  const kernels = template.kernels.filter((k) => k.pair < usable.length)
  const estimate = estimateGrade(kernels)
  const s: Scan = {
    ...structuredClone(template),
    id: crypto.randomUUID(),
    deviceId: input.deviceId,
    operator: input.operator || 'web-tester',
    variety: input.variety || null,
    status: 'graded',
    capturedAt: new Date().toISOString(),
    pairs: usable.length,
    kernels,
    chalk: chalkiness(kernels),
    factors: estimatedFactors(kernels),
    grade: estimate.grade,
    limitingFactor: estimate.limitingFactor,
    paddyCount: kernels.filter((k) => k.cls === 'paddy').length,
    foreignCount: kernels.filter((k) => k.cls === 'foreign').length,
  }
  scans.unshift(s)
  return s
}
