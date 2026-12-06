/**
 * API layer. Every page talks to the backend ONLY through these functions.
 * Most still read/write in-memory mock data with simulated latency (see `USE_MOCKS` in ./http).
 * As api-server routes land, replace each body with a `request()` call — signatures stay the same.
 */
import { deviceEvents, devices, scans, suggestions } from '@/mocks/seed'
import { FACTORS, GRADES, gradeSample, type Factor, type Grade } from '@/lib/grading'
import { sleep } from '@/lib/utils'
import { API_BASE, ApiError } from './http'
import type { AnalyticsFilters, Correction, GrainLabel, HealthResponse, ResultsQuery, Scan, Suggestion, TestGradingInput, User } from './types'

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

export function scanNeedsAttention(s: Scan) {
  return s.status === 'failed' || s.status === 'pending' || s.status === 'processing' || s.grade === 'off' || s.grade === 'g5'
}

export async function listScans(q: ResultsQuery): Promise<Scan[]> {
  await latency()
  const term = q.search.trim().toLowerCase()
  return scans.filter((s) => {
    if (q.tab === 'attention' && !scanNeedsAttention(s)) return false
    if (q.tab === 'corrected' && s.status !== 'corrected') return false
    if (q.deviceId !== 'all' && s.deviceId !== q.deviceId) return false
    if (q.region !== 'all' && s.region !== q.region) return false
    if (q.from && s.capturedAt < q.from) return false
    if (q.to && s.capturedAt > `${q.to}T23:59:59`) return false
    if (term) {
      const hay = [s.id, s.deviceId, s.operator, s.variety ?? '', s.grade ?? '', s.limitingFactor ?? '', s.status].join(' ').toLowerCase()
      if (!hay.includes(term)) return false
    }
    return true
  })
}

export async function getResultsSummary(region: string | 'all') {
  await latency()
  const inRegion = scans.filter((s) => region === 'all' || s.region === region)
  const today = new Date().toDateString()
  const yesterday = new Date(Date.now() - 86_400_000).toDateString()
  const scansToday = inRegion.filter((s) => new Date(s.capturedAt).toDateString() === today).length
  const scansYesterday = inRegion.filter((s) => new Date(s.capturedAt).toDateString() === yesterday).length
  const graded = inRegion.filter((s) => s.grade)
  const best = graded.reduce<Grade | null>((b, s) => (b === null || GRADES.indexOf(s.grade!) < GRADES.indexOf(b) ? s.grade : b), null)
  const premium = graded.filter((s) => s.grade === 'premium').length
  const online = devices.filter((d) => d.status === 'active').length
  return {
    scansToday,
    scansDelta: scansToday - scansYesterday,
    online,
    totalDevices: devices.length,
    topGrade: best,
    premiumShare: graded.length ? (premium / graded.length) * 100 : 0,
    attentionCount: inRegion.filter(scanNeedsAttention).length,
  }
}

export async function getScan(id: string): Promise<Scan> {
  await latency()
  const s = scans.find((x) => x.id === id)
  if (!s) throw new ApiError('Scan not found')
  return structuredClone(s)
}

function applyFactorDelta(s: Scan, label: GrainLabel, delta: number) {
  if (label === 'clear' || !s.factors) return
  s.factors[label as Factor] = Math.max(0, +(s.factors[label as Factor] + delta).toFixed(2))
}

export async function saveCorrections(scanId: string, changes: { grain: number; to: GrainLabel }[]): Promise<Scan> {
  await latency()
  const s = scans.find((x) => x.id === scanId)
  if (!s || !s.factors) throw new ApiError('Scan cannot be corrected')
  const share = 100 / Math.max(1, s.totalGrains)
  for (const c of changes) {
    const det = s.detections.find((d) => d.grain === c.grain)
    if (!det || det.label === c.to) continue
    const before = s.grade!
    applyFactorDelta(s, det.label, -share)
    applyFactorDelta(s, c.to, share)
    const result = gradeSample(s.factors)
    const correction: Correction = {
      id: crypto.randomUUID(),
      grain: c.grain,
      from: det.label,
      to: c.to,
      gradeBefore: before,
      gradeAfter: result.grade,
      at: new Date().toISOString(),
      by: currentUser?.firstName ? `${currentUser.firstName} ${currentUser.lastName}` : 'Unknown',
    }
    det.label = c.to
    det.confidence = 1
    s.grade = result.grade
    s.limitingFactor = result.limitingFactor
    s.status = 'corrected'
    s.corrections.unshift(correction)
  }
  return structuredClone(s)
}

// ---------- Devices ----------

export async function listDevices() {
  await latency()
  return structuredClone(devices)
}

export async function listDeviceEvents(deviceId: string) {
  await latency()
  return deviceEvents.filter((e) => e.deviceId === deviceId).sort((a, b) => b.at.localeCompare(a.at))
}

export async function listDeviceScans(deviceId: string) {
  await latency()
  return scans.filter((s) => s.deviceId === deviceId).slice(0, 8)
}

// ---------- Analytics ----------

export interface AnalyticsPoint {
  date: string
  samples: number
  avgBroken: number
  avgChalky: number
  avgBrewers: number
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
      avgBroken: avg(xs, (s) => s.factors!.broken),
      avgChalky: avg(xs, (s) => s.factors!.chalky),
      avgBrewers: avg(xs, (s) => s.factors!.brewers),
      avgDiscolored: avg(xs, (s) => s.factors!.discolored),
      avgRed: avg(xs, (s) => s.factors!.red),
      foreignMatter: avg(xs, (s) => s.foreignMatter),
      paddy: avg(xs, (s) => s.paddy),
      grades: Object.fromEntries(GRADES.map((g) => [g, xs.filter((s) => s.grade === g).length])) as Record<Grade, number>,
    }))

  const limiting = Object.fromEntries(FACTORS.map((fa) => [fa, rows.filter((s) => s.limitingFactor === fa).length])) as Record<Factor, number>
  const topLimiting = (Object.entries(limiting) as [Factor, number][]).sort((a, b) => b[1] - a[1])[0]

  const operators = [...new Set(rows.map((s) => s.operator))].sort()
  const varieties = [...new Set(rows.map((s) => s.variety ?? 'Unspecified'))].sort()
  const byOperator = operators.map((op) => {
    const xs = rows.filter((s) => s.operator === op)
    return { operator: op, ...Object.fromEntries(varieties.map((v) => [v, xs.filter((s) => (s.variety ?? 'Unspecified') === v).length])) }
  })

  const regions = [...new Set(scans.map((s) => s.region))]
  const regionShare = regions
    .map((region) => {
      const xs = rows.filter((s) => s.region === region)
      const good = xs.filter((s) => s.grade === 'premium' || s.grade === 'g1').length
      return { region, share: xs.length ? Math.round((good / xs.length) * 100) : 0, count: xs.length }
    })
    .sort((a, b) => b.share - a.share)

  const premiumShare = rows.length ? (rows.filter((s) => s.grade === 'premium' || s.grade === 'g1').length / rows.length) * 100 : 0

  return {
    total: rows.length,
    avgBroken: avg(rows, (s) => s.factors!.broken),
    premiumShare,
    topLimiting: topLimiting && topLimiting[1] > 0 ? topLimiting[0] : null,
    series,
    limiting,
    byOperator,
    varieties,
    regionShare,
  }
}

export const METRICS = {
  broken: { label: 'Avg broken grains', unit: '%', get: (s: Scan) => s.factors!.broken },
  chalky: { label: 'Avg chalkiness', unit: '%', get: (s: Scan) => s.factors!.chalky },
  brewers: { label: 'Avg brewers', unit: '%', get: (s: Scan) => s.factors!.brewers },
  discolored: { label: 'Avg discoloration', unit: '%', get: (s: Scan) => s.factors!.discolored },
  red: { label: 'Avg red kernels', unit: '%', get: (s: Scan) => s.factors!.red },
  foreignMatter: { label: 'Foreign matter', unit: '%', get: (s: Scan) => s.foreignMatter },
  paddy: { label: 'Paddy count', unit: '', get: (s: Scan) => s.paddy },
  totalGrains: { label: 'Total grains', unit: '', get: (s: Scan) => s.totalGrains },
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
    author: currentUser ? `${currentUser.firstName} ${currentUser.lastName}` : 'Anonymous',
    createdAt: new Date().toISOString(),
  }
  suggestions.unshift(s)
  return s
}

// ---------- Test grading ----------

export async function submitTestGrading(input: TestGradingInput): Promise<Scan> {
  await sleep(1400)
  const usable = input.pairs.filter((p) => p.white && p.ir)
  if (!usable.length) throw new ApiError('Add at least one complete White-LED + IR image pair.')
  const template = scans.find((s) => s.status === 'corrected' && s.grade === 'g3') ?? scans.find((s) => s.grade)!
  const s: Scan = {
    ...structuredClone(template),
    id: crypto.randomUUID(),
    deviceId: input.deviceId,
    operator: input.operator || 'web-tester',
    variety: input.variety || null,
    status: 'graded',
    capturedAt: new Date().toISOString(),
    corrections: [],
    batches: usable.length,
  }
  scans.unshift(s)
  return s
}

// ---------- Auth (local demo session) ----------

let currentUser: User | null = null
export const setApiUser = (u: User | null) => {
  currentUser = u
}

export async function login(email: string, password: string): Promise<User> {
  await latency()
  if (password.length < 8) throw new ApiError('Invalid email or password.')
  const name = email.split('@')[0] ?? 'user'
  return {
    id: crypto.randomUUID(),
    firstName: name === 'user' ? 'Juan' : name.charAt(0).toUpperCase() + name.slice(1),
    lastName: name === 'user' ? 'Dela Cruz' : '',
    email,
    role: 'superadmin',
  }
}

export async function register(input: { email: string; firstName: string; lastName: string; password: string }): Promise<User> {
  await latency()
  return { id: crypto.randomUUID(), firstName: input.firstName, lastName: input.lastName, email: input.email, role: 'user' }
}
