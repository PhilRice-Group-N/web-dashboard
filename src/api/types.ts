import type { Factor, FactorValues, Grade } from '@/lib/grading'
import type { ChalkinessSummary, Method, ModelConfig } from '@/lib/chalkiness'

export type ScanStatus = 'graded' | 'pending' | 'processing' | 'failed'
export type DeviceStatus = 'active' | 'maintenance' | 'offline'

/** Health the Pi reports with its heartbeat (ADR-007 S-4: status + CPU and temperature only). */
export interface Telemetry {
  /** CPU load, % */
  cpu: number
  /** SoC temperature, °C (the Pi 5 throttles at 85 °C) */
  temp: number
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

export interface ApiSampleSummary {
  detected_count: number
  eligible_kernel_count: number
  eligible_valid_kernel_count: number
  excluded_kernel_count: number
  invalid_kernel_count: number
  unmatched_kernel_count: number
  chalky_kernel_count: number | null
  count_chalky_pct: number | null
  mean_r_chalk: number | null
  area_weighted_chalky_pct: number | null
  comparable_scale_verified: boolean
  official_gravimetric_chalky_pct: number | null
}

export interface ApiSweepPoint {
  threshold: number
  chalky_count?: number
  count_chalky_pct: number | null
}

export interface ApiKernelRecord {
  kernel_id: string
  kernel_index: number
  grain_class: string
  is_eligible_for_chalkiness: boolean
  measurement_validity: string
  invalid_reason: string | null
  grain_pixels: number | null
  chalky_pixels: number | null
  r_chalk: number | null
  is_chalky_at_050: boolean | null
  is_borderline_040_060: boolean | null
  exploratory_severity_band: string | null
  confidence_grain: number | null
  bbox_xyxy_px: [number, number, number, number] | null
  image_size_hw: [number, number] | null
}

export interface ApiRunProvenance {
  rawStatus: string
  sealed: boolean
  failureCode: string | null
  jobId: string | null
  origin: string
  inferenceLocation: string | null
  imagePairId: string
  sampleId: string | null
  sessionId: string | null
  captureSource: string | null
  modelArtifactId: string | null
  modelFamily: string | null
  modelArm: string | null
  modelVersion: string | null
  quantificationParadigm: string | null
  grainvisionCoreVersion: string | null
  onnxruntimeVersion: string | null
  artifactSha256: string | null
  artifactIdentitySha256: string | null
  configSha256: string | null
  rgbSha256: string | null
  nirSha256: string | null
  registrationStatus: string | null
  eccCorrelation: number | null
  rgbAssetPath: string | null
  nirAssetPath: string | null
  isPreferredDemoModel: boolean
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
  /** Present when loaded from the real api-server (/v1/runs) — all metrics are API-sourced. */
  apiProvenance?: ApiRunProvenance
  apiSummary?: ApiSampleSummary | null
  apiSweepPoints?: ApiSweepPoint[]
  apiKernels?: ApiKernelRecord[]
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
