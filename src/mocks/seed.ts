import type { Correction, Detection, Device, DeviceEvent, GrainLabel, Scan, ScanStatus, Suggestion } from '@/api/types'
import { FACTORS, GRADES, THRESHOLDS, gradeSample, type FactorValues, type Grade } from '@/lib/grading'

/** Deterministic PRNG so mock data is stable across reloads. */
export function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function uuid(r: () => number) {
  const h = () => Math.floor(r() * 16).toString(16)
  const seg = (n: number) => Array.from({ length: n }, h).join('')
  return `${seg(8)}-${seg(4)}-4${seg(3)}-${'89ab'[Math.floor(r() * 4)]}${seg(3)}-${seg(12)}`
}

/** Deployment scope: Visayas regions only (names match src/features/devices/phRegions.ts). */
export const REGIONS = ['Western Visayas', 'Negros Island Region', 'Central Visayas', 'Eastern Visayas']

const NOW = Date.now()
const MIN = 60_000
const DAY = 24 * 60 * MIN

export const devices: Device[] = [
  {
    id: '82b6db49-1f2a-4c3e-9a51-7d0c2e8f4b11',
    name: 'Raspberry Pi Kiosk',
    region: 'Western Visayas',
    status: 'active',
    lastSeen: new Date(NOW - 2 * MIN).toISOString(),
    registeredAt: new Date(NOW - 70 * DAY).toISOString(),
    telemetry: { cpu: 38, memory: 61, storage: 44, temp: 52, queue: 0 },
  },
  {
    id: '6d6d7340-0786-4438-afae-0c85246df650',
    name: 'Pi-new',
    region: 'Central Visayas',
    status: 'offline',
    lastSeen: new Date(NOW - 3 * DAY).toISOString(),
    registeredAt: new Date(NOW - 3 * DAY - 40 * MIN).toISOString(),
    telemetry: null,
  },
]

const OPERATORS = ['seashore', 'test', 'mtorres', 'jdelacruz']
const VARIETIES = ['NSIC Rc222', 'NSIC Rc216', 'Jasmine', 'Dinorado', null]

/** Generate factor values that land on `target` grade, with one factor near its limit. */
function factorsFor(target: Grade, r: () => number): FactorValues {
  const lower = GRADES.indexOf(target) > 0 ? THRESHOLDS[GRADES[GRADES.indexOf(target) - 1] as keyof typeof THRESHOLDS] : null
  const upper = target === 'off' ? null : THRESHOLDS[target as keyof typeof THRESHOLDS]
  const limiting = FACTORS[Math.floor(r() * FACTORS.length)]!
  const v = {} as FactorValues
  for (const f of FACTORS) {
    if (f === limiting && lower) {
      const lo = lower[f]
      const hi = upper ? upper[f] : lo * 1.6
      v[f] = +(lo + (hi - lo) * (0.15 + r() * 0.8)).toFixed(2)
    } else {
      const cap = THRESHOLDS.premium[f]
      v[f] = +(r() < 0.45 ? 0 : cap * r() * 0.9).toFixed(2)
    }
  }
  return v
}

const LABEL_FOR: Record<string, GrainLabel> = { broken: 'broken', chalky: 'chalky', brewers: 'brewers', discolored: 'discolored', red: 'red' }

function detectionsFor(total: number, factors: FactorValues | null, r: () => number): Detection[] {
  const out: Detection[] = []
  const placed: { x: number; y: number }[] = []
  for (let i = 0; i < total; i++) {
    let x = 0
    let y = 0
    for (let tries = 0; tries < 30; tries++) {
      x = 0.14 + r() * 0.7
      y = 0.12 + r() * 0.72
      if (placed.every((p) => Math.hypot(p.x - x, p.y - y) > 0.085)) break
    }
    placed.push({ x, y })
    let label: GrainLabel = 'clear'
    if (factors) {
      const roll = r() * 100
      let acc = 0
      for (const f of FACTORS) {
        acc += factors[f] * 1.6
        if (roll < acc) {
          label = LABEL_FOR[f]!
          break
        }
      }
    }
    const angle = Math.floor(r() * 180) - 90
    const long = label === 'broken' || label === 'brewers' ? 0.035 + r() * 0.015 : 0.06 + r() * 0.02
    const vertical = Math.abs(angle) > 45
    out.push({
      grain: i + 1,
      x,
      y,
      w: vertical ? 0.035 : long,
      h: vertical ? long : 0.035,
      angle,
      label,
      confidence: +(0.55 + r() * 0.44).toFixed(2),
      lengthMm: +(label === 'broken' || label === 'brewers' ? 2.8 + r() * 2 : 4.2 + r() * 2.4).toFixed(1),
    })
  }
  return out
}

function makeScans(): Scan[] {
  const r = rng(290)
  const scans: Scan[] = []
  const gradeWeights: [Grade, number][] = [
    ['premium', 30],
    ['g1', 20],
    ['g2', 16],
    ['g3', 14],
    ['g4', 8],
    ['g5', 6],
    ['off', 6],
  ]
  const pickGrade = () => {
    let roll = r() * 100
    for (const [g, w] of gradeWeights) {
      if ((roll -= w) < 0) return g
    }
    return 'premium' as Grade
  }
  for (let i = 0; i < 72; i++) {
    const device = devices[i % 4 === 0 ? 1 : 0]!
    const capturedAt = new Date(NOW - i * 9.5 * 60 * MIN - Math.floor(r() * 120) * MIN).toISOString()
    let status: ScanStatus = 'graded'
    if (i === 1) status = 'processing'
    else if (i === 2) status = 'pending'
    else if (i === 4 || i === 31) status = 'failed'
    else if (i % 6 === 3) status = 'corrected'
    const done = status === 'graded' || status === 'corrected'
    const factors = done ? factorsFor(pickGrade(), r) : null
    const result = factors ? gradeSample(factors) : null
    const totalGrains = done ? 12 + Math.floor(r() * 30) : 0
    const id = uuid(r)
    const detections = done ? detectionsFor(totalGrains, factors, r) : []
    const corrections: Correction[] =
      status === 'corrected' && result
        ? [
            {
              id: uuid(r),
              grain: Math.min(8, totalGrains),
              from: 'clear',
              to: result.limitingFactor ?? 'chalky',
              gradeBefore: GRADES[Math.max(0, GRADES.indexOf(result.grade) - 1)]!,
              gradeAfter: result.grade,
              at: new Date(new Date(capturedAt).getTime() + 40 * MIN).toISOString(),
              by: 'Juan Dela Cruz',
            },
          ]
        : []
    scans.push({
      id,
      deviceId: device.id,
      operator: OPERATORS[Math.floor(r() * OPERATORS.length)]!,
      variety: VARIETIES[Math.floor(r() * VARIETIES.length)]!,
      region: device.region,
      status,
      capturedAt,
      totalGrains,
      factors,
      grade: result?.grade ?? null,
      limitingFactor: result?.limitingFactor ?? null,
      sizeClass: r() < 0.6 ? 'unclassified' : r() < 0.5 ? 'long' : 'medium',
      estimate: r() < 0.5 ? 'short' : 'medium',
      foreignMatter: +(r() * 0.4 + i * 0.004).toFixed(2),
      paddy: Math.floor(r() * 6 + (72 - i) * 0.05),
      batches: 3,
      detections,
      corrections,
      seed: Math.floor(r() * 1e6),
    })
  }
  return scans
}

export const scans: Scan[] = makeScans()

export const deviceEvents: DeviceEvent[] = [
  { id: 'e1', deviceId: devices[1]!.id, level: 'info', message: 'Device heartbeat received', at: new Date(NOW - 3 * DAY - 5 * MIN).toISOString() },
  { id: 'e2', deviceId: devices[1]!.id, level: 'info', message: 'Queue depth returned to zero', at: new Date(NOW - 3 * DAY - 12 * MIN).toISOString() },
  { id: 'e3', deviceId: devices[1]!.id, level: 'error', message: 'Device went offline', at: new Date(NOW - 3 * DAY).toISOString() },
  { id: 'e4', deviceId: devices[0]!.id, level: 'info', message: 'Device heartbeat received', at: new Date(NOW - 2 * MIN).toISOString() },
  { id: 'e5', deviceId: devices[0]!.id, level: 'warn', message: 'Camera exposure auto-adjusted', at: new Date(NOW - 50 * MIN).toISOString() },
  { id: 'e6', deviceId: devices[0]!.id, level: 'info', message: 'Model weights updated to v2.3', at: new Date(NOW - 2 * DAY).toISOString() },
]

export const suggestions: Suggestion[] = [
  {
    id: 's1',
    title: 'Show moisture content per scan',
    details: 'It would help to see moisture readings next to the grade in the results table.',
    author: 'Juan Dela Cruz',
    createdAt: new Date(NOW - 2 * 60 * MIN).toISOString(),
  },
  {
    id: 's2',
    title: 'Bulk export for a date range',
    details: 'Allow exporting all scans for a week directly to CSV for our reports.',
    author: 'Maria Torres',
    createdAt: new Date(NOW - 5 * 60 * MIN).toISOString(),
  },
]
