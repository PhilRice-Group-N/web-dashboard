import type { Factor, FactorValues, Grade } from '@/lib/grading'
import type { ChalkinessSummary, Method, ModelConfig } from '@/lib/chalkiness'

export type ScanStatus = 'graded' | 'pending' | 'processing' | 'failed'
export type DeviceStatus = 'active' | 'maintenance' | 'offline'
export type EventLevel = 'info' | 'warn' | 'error'

export interface Telemetry {
  cpu: number
  memory: number
  storage: number
  temp: number
  queue: number
}

export interface Device {
  id: string
  name: string
  region: string
  status: DeviceStatus
  lastSeen: string
  registeredAt: string
  telemetry: Telemetry | null
}

/**
 * Model class of a segmented object. The model's `clear` and `chalky` classes are both ordinary rice kernels here
 * (`rice`): whether a rice kernel is chalky is decided by its measured `r_chalk`, not by the class label.
 */
export type KernelClass = 'rice' | 'discolored' | 'red' | 'paddy' | 'foreign'

/**
 * One segmented kernel (instance) in a run — field names follow the api-server kernel contract where it exists.
 * The box is normalised 0..1 within its image pair; the mask is drawn from the box until real masks are served.
 */
export interface Kernel {
  kernel: number
  /** Image pair (frame) the kernel was captured in, 0-based */
  pair: number
  cls: KernelClass
  confidence: number
  /** chalky-mask ∩ grain-mask / grain-mask; null for non-rice objects */
  r_chalk: number | null
  length_mm: number
  width_mm: number
  x: number
  y: number
  w: number
  h: number
  angle: number
}

export interface RunModel {
  config: ModelConfig
  method: Method
  version: string
}

/** A scan is one grading run over all image pairs of a sample. */
export interface Scan {
  id: string
  deviceId: string
  operator: string
  variety: string | null
  region: string
  status: ScanStatus
  capturedAt: string
  /** Image pairs (RGB + NIR frames) in the run */
  pairs: number
  kernels: Kernel[]
  /** Chalkiness at the operational 0.50 threshold — the headline result */
  chalk: ChalkinessSummary | null
  /** Estimated PNS grade (count-based, image-only — never official) */
  factors: FactorValues | null
  grade: Grade | null
  limitingFactor: Factor | null
  paddyCount: number
  foreignCount: number
  model: RunModel
  processingMs: number | null
  /** ECC registration residual between RGB and NIR frames, in pixels */
  registrationPx: number | null
  /** Seed for the generated sample image */
  seed: number
}

export interface DeviceEvent {
  id: string
  deviceId: string
  level: EventLevel
  message: string
  at: string
}

export interface Suggestion {
  id: string
  title: string
  details: string
  author: string
  createdAt: string
}

export interface ResultsQuery {
  tab: 'all' | 'attention'
  /** Chalky % band: low < 5, mid 5–10, high ≥ 10 */
  chalk: 'all' | 'low' | 'mid' | 'high'
  search: string
  deviceId: string | 'all'
  region: string | 'all'
  from?: string
  to?: string
}

export interface AnalyticsFilters {
  from: string
  to: string
  station: string | 'all'
  grades: Grade[] | 'all'
  region: string | 'all'
}

export interface TestGradingInput {
  deviceId: string
  operator: string
  sessionName: string
  variety: string
  pairs: { white: File | null; ir: File | null }[]
}

/** GET /v1/health (api-server app/schemas/health.py). 503 with the same body when the database is down. */
export interface HealthResponse {
  status: 'ok' | 'degraded'
  app_version: string
  database_reachable: boolean
  alembic_current_revision: string | null
  alembic_head_revision: string | null
  alembic_up_to_date: boolean
}
