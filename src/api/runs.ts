/**
 * Provisional server wire types for api-server M3 run and result routes (snake_case).
 *
 * Sources on `PhilRice-Group-N/api-server` `origin/main`:
 * - `app/schemas/results.py` (`RunEnqueueRequest`, `RunEnqueueResponse`, `RunStatus`, `RunsPage`, `KernelsPage`, `RunManifest`, `ExportFormat`)
 * - `app/services/results.py` (`_FAILURE_CODES`, `_SUMMARY`, `manifest()` asset links, `sweep()` response)
 * - `fixtures/wg3/kernel-v1-schema-draft.json` (48-field `CanonicalKernelRecordV1Draft`)
 * - `openapi/v1.json` (`/v1/runs*` query parameters and draft schemas)
 *
 * Types only for Phase 0; live HTTP client functions land in Phases 1–2 once `api-server#70` settles
 * the replay manifest and `runtime_config` shapes.
 */
import type { CaptureSource } from './capture'
import type { Page } from './util'

export type RunOrigin = 'server_worker' | 'edge_import'

export type RunJobStatus = 'queued' | 'running' | 'succeeded' | 'failed'

export type QuantificationParadigm = 'paradigm_1_end_to_end' | 'paradigm_2_modular_nir'

/** Stable failure codes emitted on failed runs (`app/services/results.py` `_FAILURE_CODES`). */
export type RunFailureCode =
  | 'artifact_missing'
  | 'artifact_checksum_mismatch'
  | 'artifact_identity_mismatch'
  | 'artifact_unsupported'
  | 'artifact_retired'
  | 'runtime_config_unsupported'
  | 'runtime_config_hash_mismatch'
  | 'input_channel_mismatch'
  | 'registration_failed'
  | 'calibration_invalid'
  | 'calibration_reference_unavailable'
  | 'quantification_unsupported'
  | 'core_output_invalid'
  | 'invalid_result'
  | 'storage_unavailable'
  | 'input_asset_invalid'
  | 'lease_expired'
  | 'mask_too_large'
  | 'inference_failed'

/** `POST /v1/runs` request body (`app/schemas/results.py` `RunEnqueueRequest`). */
export interface RunEnqueueRequest {
  idempotency_key: string
  image_pair_id: string
  model_artifact_id: string
  quantification_paradigm: QuantificationParadigm
  /** Allowed keys and structure await `api-server#70`. */
  runtime_config: Record<string, unknown>
  calibration_profile_id?: string | null
}

/** `POST /v1/runs` 202 response (`app/schemas/results.py` `RunEnqueueResponse`). */
export interface RunEnqueueResponse {
  job_id: string
  run_id: string
  status: RunJobStatus
}

/** `GET /v1/runs/{run_id}` response and items of `GET /v1/runs` (`app/schemas/results.py` `RunStatus`). */
export interface RunStatus {
  run_id: string
  job_id: string | null
  origin: RunOrigin
  inference_location: string | null
  image_pair_id: string
  status: RunJobStatus
  created_at: string
  finished_at: string | null
  sealed: boolean
  failure_code: RunFailureCode | null
}

/** Query parameters for `GET /v1/runs`. */
export interface RunListQuery {
  image_pair_id?: string
  after?: string | null
  limit?: number
}

/** `GET /v1/runs` cursor-paged response (`app/schemas/results.py` `RunsPage`). */
export type RunsPage = Page<RunStatus>

/** COCO compressed binary RLE mask (`size` is `[height, width]`, column-major LEB128/delta `counts`). */
export interface CocoRle {
  size: [number, number]
  counts: string
}

export type GrainClass = 'milled_grain' | 'discolored' | 'red' | 'paddy_admixture' | 'foreign_matter'

export type RegistrationStatus = 'converged' | 'failed' | 'not_required_rgb_only'

export type ResidualMeasurementSource = 'calibration_target' | 'embedded_landmarks'

export type MeasurementValidity =
  'valid' | 'excluded_class' | 'invalid_registration' | 'invalid_missing_nir' | 'invalid_geometry' | 'invalid_ambiguous_association' | 'invalid_uncertain_roi'

export type ExploratorySeverityBand = 'trace_or_clear' | 'moderate' | 'high' | 'severe'

/**
 * Canonical 48-field `gv-kernel-v1.0` per-kernel record (`fixtures/wg3/kernel-v1-schema-draft.json`).
 * Invalid or excluded kernels leave chalkiness metrics strictly `null` (never coerced to `0`).
 */
export interface KernelRecord {
  schema_version: 'gv-kernel-v1.0'
  run_id: string
  sample_id: string
  session_id: string
  image_pair_id: string
  cultivar_code: string | null
  dataset_version: string | null
  capture_source: CaptureSource
  inference_location: string
  hardware_profile: string
  ai_core_version: string
  model_family: string
  model_arm: string
  model_version: string
  model_artifact_sha256: string
  secondary_artifact_sha256: string | null
  runtime_config: Record<string, unknown>
  quantification_paradigm: QuantificationParadigm
  registration_status: RegistrationStatus
  registration_residual_px: number | null
  residual_measurement_source: ResidualMeasurementSource | null
  ecc_correlation: number | null
  registration_transform_ref: string | null
  calibration_profile_id: string | null
  calibration_valid: boolean
  px_per_mm: number | null
  kernel_id: string
  kernel_index: number
  grain_class: GrainClass
  is_eligible_for_chalkiness: boolean
  measurement_validity: MeasurementValidity
  invalid_reason: string | null
  grain_pixels: number | null
  chalky_pixels: number | null
  chalky_component_count: number | null
  r_chalk: number | null
  operational_threshold: 0.5
  is_chalky_at_050: boolean | null
  is_exact_zero: boolean | null
  exploratory_severity_band: ExploratorySeverityBand | null
  is_borderline_040_060: boolean | null
  confidence_grain: number | null
  confidence_chalky: number | null
  length_mm: number | null
  width_mm: number | null
  /** Half-open pixel bounding box `[x1, y1, x2, y2)` in the native RGB image frame. */
  bbox_xyxy_px: [number, number, number, number]
  grain_mask_rle: CocoRle
  clipped_chalk_rle: CocoRle | null
}

/** 10-field summary projection returned by `GET /v1/runs/{run_id}/kernels?projection=summary` (`app/services/results.py`). */
export type KernelSummaryRecord = Pick<
  KernelRecord,
  | 'kernel_id'
  | 'kernel_index'
  | 'grain_class'
  | 'is_eligible_for_chalkiness'
  | 'measurement_validity'
  | 'invalid_reason'
  | 'grain_pixels'
  | 'chalky_pixels'
  | 'r_chalk'
  | 'is_chalky_at_050'
>

export type KernelProjection = 'full' | 'summary'

/** Query parameters for `GET /v1/runs/{run_id}/kernels`. */
export interface KernelsQuery {
  after?: number | null
  limit?: number
  projection?: KernelProjection
}

/** `GET /v1/runs/{run_id}/kernels` response (`app/schemas/results.py` `KernelsPage`). */
export interface KernelsPage<T = KernelRecord> {
  items: T[]
  /** Last returned `kernel_index` cursor, or `null` on the last page. */
  next_after: number | null
}

/** Authenticated asset paths returned inside `RunManifest.assets` (`app/services/results.py`). */
export interface RunManifestAssets {
  rgb: string
  nir?: string
  source_manifest?: string
  [key: string]: string | undefined
}

/** `GET /v1/runs/{run_id}/manifest` response (`app/schemas/results.py` `RunManifest`). */
export interface RunManifest {
  run_id: string
  manifest: Record<string, unknown>
  inference_location: string
  config_sha256: string
  artifact_sha256: string
  assets: RunManifestAssets
}

/** Single point in a read-only `[0.40, 0.60]` threshold sensitivity sweep. */
export interface SweepPoint {
  threshold: number
  chalky_count: number | null
  count_chalky_pct: number | null
}

/**
 * `GET /v1/runs/{run_id}/sweep` response (`app/services/results.py` `sweep()`).
 * Read-only sensitivity curve over `[0.40, 0.60]` (step `0.01`, 21 points); never mutates stored `0.50` results.
 */
export interface RunSweep {
  run_id: string
  read_only: true
  stored_operational_threshold: 0.5
  eligible_valid_kernel_count: number
  points: SweepPoint[]
}

/** `GET /v1/runs/{run_id}/export.{format}` path parameter (`app/schemas/results.py` `ExportFormat`). */
export type ExportFormat = 'json' | 'csv'
