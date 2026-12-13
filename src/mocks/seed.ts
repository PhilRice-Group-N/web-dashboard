import type { CultivarRef, Device, Kernel, KernelClass, RunModel, Scan, ScanStatus, Suggestion } from '@/api/types'
import { chalkiness, estimateGrade, estimatedFactors } from '@/lib/chalkiness'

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

/** All Philippine regions, north to south (names match src/features/devices/phRegions.ts). Regions are a filter only. */
export const REGIONS = [
  'Ilocos Region',
  'Cordillera',
  'Cagayan Valley',
  'Central Luzon',
  'National Capital Region',
  'CALABARZON',
  'MIMAROPA',
  'Bicol Region',
  'Western Visayas',
  'Negros Island Region',
  'Central Visayas',
  'Eastern Visayas',
  'Zamboanga Peninsula',
  'Northern Mindanao',
  'Davao Region',
  'SOCCSKSARGEN',
  'Caraga',
  'BARMM',
]

const NOW = Date.now()
const MIN = 60_000
const DAY = 24 * 60 * MIN

/** Demo devices always have a region, last-seen and registration time (live devices may not). */
export const devices: (Device & { region: string; lastSeen: string; registeredAt: string })[] = [
  {
    id: '82b6db49-1f2a-4c3e-9a51-7d0c2e8f4b11',
    name: 'Raspberry Pi Kiosk',
    region: 'Central Luzon',
    status: 'active',
    lastSeen: new Date(NOW - 2 * MIN).toISOString(),
    registeredAt: new Date(NOW - 70 * DAY).toISOString(),
    retiredAt: null,
    hardwareProfile: 'raspberry-pi-5',
    halMode: 'pi5_conveyor',
    telemetry: { cpu: 38, temp: 52 },
  },
  {
    id: '6d6d7340-0786-4438-afae-0c85246df650',
    name: 'Pi-new',
    region: 'Cagayan Valley',
    status: 'offline',
    lastSeen: new Date(NOW - 3 * DAY).toISOString(),
    registeredAt: new Date(NOW - 3 * DAY - 40 * MIN).toISOString(),
    retiredAt: null,
    hardwareProfile: 'raspberry-pi-5',
    halMode: 'legacy_pi',
    telemetry: null,
  },
]

const OPERATORS = ['seashore', 'test', 'mtorres', 'jdelacruz']
/**
 * Demo cultivars: NSIC codes only. Common names are left empty until the AI team confirms which cultivars
 * the dataset uses. Shared with the demo capture store (src/api/capture.ts), so scans and pickers agree.
 */
export const MOCK_CULTIVARS: (CultivarRef & { grain_type: string | null; created_at: string })[] = [
  { cultivar_id: '0c000000-0000-4000-8000-000000000001', nsic_code: 'NSIC Rc 222', common_name: null, grain_type: null, created_at: '2026-11-20T08:00:00.000000Z' },
  { cultivar_id: '0c000000-0000-4000-8000-000000000002', nsic_code: 'NSIC Rc 216', common_name: null, grain_type: null, created_at: '2026-11-20T08:01:00.000000Z' },
  { cultivar_id: '0c000000-0000-4000-8000-000000000003', nsic_code: 'NSIC Rc 160', common_name: null, grain_type: null, created_at: '2026-11-20T08:02:00.000000Z' },
  { cultivar_id: '0c000000-0000-4000-8000-000000000004', nsic_code: 'NSIC Rc 218', common_name: null, grain_type: null, created_at: '2026-11-20T08:03:00.000000Z' },
]
// Same length as before (4 cultivars + unspecified), so the seeded random sequence is unchanged.
const CULTIVAR_CHOICES: (CultivarRef | null)[] = [...MOCK_CULTIVARS.map(({ cultivar_id, nsic_code, common_name }) => ({ cultivar_id, nsic_code, common_name })), null]

/**
 * Per-scan defect profile, so the fleet shows a realistic spread from clean to heavily chalky samples.
 * Rates are shares of rice kernels; paddy and foreign matter are occasional extra objects.
 */
function profileFor(r: () => number) {
  const roll = r()
  return {
    chalky: roll < 0.45 ? r() * 0.05 : roll < 0.8 ? 0.04 + r() * 0.07 : 0.1 + r() * 0.12,
    broken: r() < 0.5 ? r() * 0.08 : 0.06 + r() * 0.3,
    discolored: r() < 0.6 ? r() * 0.006 : r() * 0.03,
    red: r() < 0.6 ? r() * 0.012 : r() * 0.05,
    paddy: r() * 0.01,
    foreign: r() * 0.006,
  }
}

/** R_chalk for one rice kernel: clearly chalky kernels sit above 0.50, a few land in the 0.40–0.60 borderline band. */
function rChalkFor(chalky: boolean, r: () => number) {
  if (chalky) return +(r() < 0.25 ? 0.5 + r() * 0.1 : 0.6 + r() * 0.35).toFixed(3)
  const roll = r()
  return +(roll < 0.55 ? r() * 0.08 : roll < 0.9 ? 0.08 + r() * 0.3 : 0.38 + r() * 0.12).toFixed(3)
}

/** Kernels for one image pair, laid out without overlaps on the tray. */
function kernelsFor(pair: number, count: number, first: number, profile: ReturnType<typeof profileFor>, r: () => number): Kernel[] {
  const out: Kernel[] = []
  const placed: { x: number; y: number }[] = []
  for (let i = 0; i < count; i++) {
    let x = 0
    let y = 0
    for (let tries = 0; tries < 30; tries++) {
      x = 0.14 + r() * 0.7
      y = 0.12 + r() * 0.72
      if (placed.every((p) => Math.hypot(p.x - x, p.y - y) > 0.085)) break
    }
    placed.push({ x, y })
    const roll = r()
    const cls: KernelClass =
      roll < profile.paddy
        ? 'paddy'
        : roll < profile.paddy + profile.foreign
          ? 'foreign'
          : roll < profile.paddy + profile.foreign + profile.discolored
            ? 'discolored'
            : roll < profile.paddy + profile.foreign + profile.discolored + profile.red
              ? 'red'
              : 'rice'
    const rice = cls !== 'paddy' && cls !== 'foreign'
    const broken = rice && r() < profile.broken
    const length = cls === 'paddy' ? 8 + r() * 1.5 : cls === 'foreign' ? 2 + r() * 4 : broken ? 1.8 + r() * 1.2 : 5.6 + r() * 1.4
    const width = cls === 'paddy' ? 2.6 + r() * 0.5 : 1.8 + r() * 0.5
    const angle = Math.floor(r() * 180) - 90
    const long = Math.min(0.09, (length / 7) * 0.075)
    const vertical = Math.abs(angle) > 45
    out.push({
      kernel: first + i,
      pair,
      cls,
      confidence: +(0.62 + r() * 0.37).toFixed(2),
      r_chalk: rice ? rChalkFor(r() < profile.chalky, r) : null,
      length_mm: +length.toFixed(2),
      width_mm: +width.toFixed(2),
      x,
      y,
      w: vertical ? 0.035 : long,
      h: vertical ? long : 0.035,
      angle,
    })
  }
  return out
}

const MODELS: RunModel[] = [
  { config: 'D', method: 'end_to_end', version: 'yolo26n-seg-d-0.3' },
  { config: 'D', method: 'two_stage', version: 'yolo26n-seg-d-0.3' },
  { config: 'A', method: 'end_to_end', version: 'yolo26n-seg-a-0.3' },
  { config: 'B', method: 'end_to_end', version: 'yolo26n-seg-b-0.3' },
  { config: 'C', method: 'end_to_end', version: 'yolo26n-seg-c-0.3' },
]

function makeScans(): Scan[] {
  const r = rng(290)
  const scans: Scan[] = []
  for (let i = 0; i < 72; i++) {
    const device = devices[i % 4 === 0 ? 1 : 0]!
    const capturedAt = new Date(NOW - i * 9.5 * 60 * MIN - Math.floor(r() * 120) * MIN).toISOString()
    let status: ScanStatus = 'graded'
    if (i === 1) status = 'processing'
    else if (i === 2) status = 'pending'
    else if (i === 4 || i === 31) status = 'failed'
    const done = status === 'graded'
    const pairs = done ? 6 + Math.floor(r() * 7) : status === 'failed' ? 0 : 6
    const profile = profileFor(r)
    const kernels: Kernel[] = []
    if (done) for (let p = 0; p < pairs; p++) kernels.push(...kernelsFor(p, 22 + Math.floor(r() * 14), kernels.length + 1, profile, r))
    const estimate = done ? estimateGrade(kernels) : null
    const id = uuid(r)
    // Mostly the fusion model (D); the rest are comparison runs for the four-way experiment.
    const model = MODELS[i % 7 < 3 ? 0 : i % 7 === 3 ? 1 : (i % 7) - 2]!
    scans.push({
      id,
      deviceId: device.id,
      operator: OPERATORS[Math.floor(r() * OPERATORS.length)]!,
      cultivar: CULTIVAR_CHOICES[Math.floor(r() * CULTIVAR_CHOICES.length)] ?? null,
      region: device.region,
      status,
      capturedAt,
      pairs,
      kernels,
      chalk: done ? chalkiness(kernels) : null,
      factors: done ? estimatedFactors(kernels) : null,
      grade: estimate?.grade ?? null,
      limitingFactor: estimate?.limitingFactor ?? null,
      paddyCount: kernels.filter((k) => k.cls === 'paddy').length,
      foreignCount: kernels.filter((k) => k.cls === 'foreign').length,
      model,
      processingMs: done ? Math.round(pairs * (380 + r() * 260)) : null,
      registrationPx: done ? +(i === 9 ? 2.6 : 0.3 + r() * 1.4).toFixed(2) : null,
      seed: Math.floor(r() * 1e6),
    })
  }
  return scans
}

export const scans: Scan[] = makeScans()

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
