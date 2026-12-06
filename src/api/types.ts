import type { Factor, FactorValues, Grade } from '@/lib/grading'

export type ScanStatus = 'graded' | 'corrected' | 'pending' | 'processing' | 'failed'
export type DeviceStatus = 'active' | 'maintenance' | 'offline'
export type EventLevel = 'info' | 'warn' | 'error'
export type GrainLabel = 'clear' | Factor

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

export interface Detection {
  grain: number
  /** Normalised 0..1 box in the image */
  x: number
  y: number
  w: number
  h: number
  angle: number
  label: GrainLabel
  confidence: number
  /** Grain length in mm (for size distribution) */
  lengthMm: number
}

export interface Correction {
  id: string
  grain: number
  from: GrainLabel
  to: GrainLabel
  gradeBefore: Grade
  gradeAfter: Grade
  at: string
  by: string
}

export interface Scan {
  id: string
  deviceId: string
  operator: string
  variety: string | null
  region: string
  status: ScanStatus
  capturedAt: string
  totalGrains: number
  factors: FactorValues | null
  grade: Grade | null
  limitingFactor: Factor | null
  sizeClass: string
  estimate: string
  foreignMatter: number
  paddy: number
  batches: number
  detections: Detection[]
  corrections: Correction[]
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

export interface User {
  id: string
  firstName: string
  lastName: string
  email: string
  role: 'user' | 'superadmin'
}

export interface ResultsQuery {
  tab: 'all' | 'attention' | 'corrected'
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
