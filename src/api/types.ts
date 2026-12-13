import type { Factor, FactorValues, Grade } from '@/lib/grading'
import type { ChalkinessSummary, Method, ModelConfig } from '@/lib/chalkiness'
import type { CocoRle, QcStatus, RunFailureCode } from './runs'

export type ScanStatus = 'graded' | 'pending' | 'processing' | 'failed' | 'cancelled'
/** `active` means online (seen recently); `retired` devices can no longer sign in. */
export type DeviceStatus = 'active' | 'offline' | 'retired'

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
  /** Demo only: the api-server has no device region. */
  region: string | null
  status: DeviceStatus
  /** Null when the server has never seen the device. */
  lastSeen: string | null
  /** Demo only: the api-server does not return the registration time. */
  registeredAt: string | null
  retiredAt: string | null
  hardwareProfile: string | null
  /** `replay`, `legacy_pi` or `pi5_conveyor` (see HAL_MODE_LABEL in api/devices). */
  halMode: string | null
  /** Demo only: the api-server has no device telemetry (api-server#70). */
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
  /** Measured kernel dimensions in mm; null when not measured (e.g. uncalibrated). */
  length_mm: number | null
  width_mm: number | null
  x: number
  y: number
  w: number
  h: number
  angle: number
}

export interface RunModel {
  config: ModelConfig | null
  method: Method
  version: string
}

/** A cultivar as a scan references it (api-server `cultivars`; the NSIC code is unique). */
export interface CultivarRef {
  cultivar_id: string
  nsic_code: string
  common_name: string | null
}

/** Extra metadata available only for scans loaded from the live api-server (omitted in demo mode). */
export interface ScanLiveData {
  assets: { rgb: string; nir?: string }
  imageSize: { width: number; height: number }
  qcStatus: QcStatus
  qcReport: Record<string, unknown> | null
  /** Raw `model_arm` from the server (`null` when absent on a 0-kernel run). */
  modelArm: string | null
  /** Server COCO RLE masks keyed by `kernel` (`kernel_index`), in native RGB pixel coordinates. */
  masks: Record<number, { grain: CocoRle; chalk: CocoRle | null }>
}

/** A scan is one grading run over all image pairs of a sample. */
export interface Scan {
  id: string
  deviceId: string
  operator: string
  cultivar: CultivarRef | null
  region: string
  status: ScanStatus
  /** Server failure code when `status === 'failed'` (live mode). */
  failureCode?: RunFailureCode | null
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
  /** Sample and capture session IDs from `RunStatus` (live mode). */
  sampleId?: string | null
  sessionId?: string | null
  /** Present only for scans loaded from the live api-server; omitted in demo mode. */
  live?: ScanLiveData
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
  /** Cultivar id; omitted or 'all' for every cultivar. */
  cultivarId?: string | 'all'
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

/** GET /v1/health (api-server app/schemas/health.py). 503 with the same body when the database is down. */
export interface HealthResponse {
  status: 'ok' | 'degraded'
  app_version: string
  database_reachable: boolean
  alembic_current_revision: string | null
  alembic_head_revision: string | null
  alembic_up_to_date: boolean
}
