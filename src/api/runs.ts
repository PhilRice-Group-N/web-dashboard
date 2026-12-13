/**
 * Provisional server wire types and read client for api-server M3 run and result routes (snake_case).
 *
 * Sources on `PhilRice-Group-N/api-server` `origin/main`:
 * - `app/schemas/results.py` (`RunEnqueueRequest`, `RunEnqueueResponse`, `RunStatus`, `RunsPage`, `KernelsPage`, `RunManifest`, `ExportFormat`)
 * - `app/schemas/capture.py` (`ImagePairResponse`)
 * - `app/services/results.py` (`_FAILURE_CODES`, `_SUMMARY`, `manifest()` asset links, `sweep()` response)
 * - `fixtures/wg3/kernel-v1-schema-draft.json` (48-field `CanonicalKernelRecordV1Draft`)
 * - `openapi/v1.json` (`/v1/runs*` query parameters and draft schemas)
 */
import { chalkiness, estimateGrade, estimatedFactors, isRice, type Method, type ModelConfig } from '@/lib/chalkiness'
import { toAppKernel } from '@/lib/kernels'
import { getSession, type CaptureSource } from './capture'
import { request, requestBlob } from './http'
import type { Scan, ScanStatus } from './types'
import { qs, REPLAY_DEVICE_ID, type Page } from './util'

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

export type QcStatus = 'pending' | 'passed' | 'flagged' | 'failed'

/** `GET /v1/image-pairs/{pair_id}` response (`app/schemas/capture.py` `ImagePairResponse`). */
export interface ImagePair {
  image_pair_id: string
  session_id: string
  frame_index: number
  rgb_sha256: string
  nir_sha256: string | null
  width_px: number
  height_px: number
  pairing_method: string
  captured_at: string | null
  source_manifest_sha256: string | null
  qc_status: QcStatus
  qc_report: Record<string, unknown> | null
  ingested_via: string
  created_at: string
}

// ---------- Mappers ----------

const MODEL_ARM_MAP: Record<string, ModelConfig> = {
  A_rgb: 'A',
  B_nir: 'B',
  C_dual_branch: 'C',
  D_4ch_early_fusion: 'D',
}

/** Maps a backend `model_arm` code (`A_rgb`–`D_4ch_early_fusion`) to the dashboard's `ModelConfig` (`A`–`D`). */
export function mapModelArm(arm: string | null | undefined): ModelConfig | null {
  return arm ? (MODEL_ARM_MAP[arm] ?? null) : null
}

/** Maps a backend `quantification_paradigm` to the dashboard's `Method`. */
export function mapQuantificationMethod(paradigm: string | null | undefined): Method {
  return paradigm === 'paradigm_2_modular_nir' ? 'two_stage' : 'end_to_end'
}

/** Maps backend `RunStatus` (`status` + `sealed`) to the dashboard's `ScanStatus`. */
export function mapRunStatus(run: Pick<RunStatus, 'status' | 'sealed'>): ScanStatus {
  if (run.status === 'queued') return 'pending'
  if (run.status === 'running') return 'processing'
  if (run.status === 'failed') return 'failed'
  return run.sealed ? 'graded' : 'processing'
}

const FAILURE_MESSAGES: Record<RunFailureCode, string> = {
  artifact_missing: 'The registered model file is missing on the server.',
  artifact_checksum_mismatch: 'The model file failed its SHA-256 integrity check on the server.',
  artifact_identity_mismatch: 'The model file identity does not match the registered artifact.',
  artifact_unsupported: 'The registered model format or input channels are not supported by the worker.',
  artifact_retired: 'This model artifact has been retired and can no longer be used for runs.',
  runtime_config_unsupported: 'The run configuration is not supported by the inference worker.',
  runtime_config_hash_mismatch: 'The run configuration digest did not match during execution.',
  input_channel_mismatch: 'The uploaded images do not match the channels required by this model.',
  registration_failed: 'The RGB and NIR frames could not be aligned (ECC registration failed).',
  calibration_invalid: 'The selected calibration profile is invalid or expired.',
  calibration_reference_unavailable: 'The calibration profile is missing the NIR reference intensities required by this method.',
  quantification_unsupported: 'The requested quantification method is not supported for this run.',
  core_output_invalid: 'The inference engine returned an invalid output that could not be published.',
  invalid_result: 'The run output failed scientific contract validation and was not sealed.',
  storage_unavailable: 'Image or artifact storage was temporarily unavailable during grading.',
  input_asset_invalid: 'One of the uploaded RGB or NIR images could not be read or verified.',
  lease_expired: 'The grading worker timed out before finishing this run.',
  mask_too_large: 'A predicted kernel mask exceeded the maximum allowed size.',
  inference_failed: 'The grading worker encountered an unexpected error during inference.',
}

/** Plain-language explanation for a server `failure_code` on a failed run. */
export function runFailureMessage(code: RunFailureCode | string | null | undefined): string {
  if (!code) return 'This run failed — no images or results are available.'
  return FAILURE_MESSAGES[code as RunFailureCode] ?? `This run failed (${code}).`
}

// ---------- Live HTTP reads ----------

export function getRun(id: string): Promise<RunStatus> {
  return request(`/v1/runs/${encodeURIComponent(id)}`)
}

export function getRunManifest(id: string): Promise<RunManifest> {
  return request(`/v1/runs/${encodeURIComponent(id)}/manifest`)
}

export function listRunKernels(id: string, query: KernelsQuery = {}): Promise<KernelsPage> {
  return request(`/v1/runs/${encodeURIComponent(id)}/kernels${qs({ projection: query.projection, limit: query.limit, after: query.after })}`)
}

/** Loads every kernel page for a sealed run (`projection=full`, following `next_after`). */
export async function listAllRunKernels(id: string): Promise<KernelRecord[]> {
  const all: KernelRecord[] = []
  let after: number | null | undefined = undefined
  for (let i = 0; i < 200; i++) {
    const page = await listRunKernels(id, { projection: 'full', limit: 100, after })
    all.push(...page.items)
    if (page.next_after == null) break
    after = page.next_after
  }
  return all
}

export function getImagePair(id: string): Promise<ImagePair> {
  return request(`/v1/image-pairs/${encodeURIComponent(id)}`)
}

export function getRunSweep(id: string): Promise<RunSweep> {
  return request(`/v1/runs/${encodeURIComponent(id)}/sweep`)
}

export function getRunExport(id: string, format: ExportFormat): Promise<Blob> {
  return requestBlob(`/v1/runs/${encodeURIComponent(id)}/export.${format}`)
}

export function getRunAsset(assetPath: string, signal?: AbortSignal): Promise<Blob> {
  return requestBlob(assetPath, { signal })
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/**
 * Loads one live api-server run and adapts it into the dashboard's `Scan` shape.
 * Unsealed runs (`queued`, `running`, `failed`) stop after `GET /v1/runs/{id}`.
 */
export async function loadLiveScan(id: string): Promise<Scan> {
  const run = await getRun(id)
  const status = mapRunStatus(run)

  if (!run.sealed || status !== 'graded') {
    return {
      id: run.run_id,
      deviceId: '',
      operator: '',
      cultivar: null,
      region: '',
      status,
      failureCode: run.failure_code,
      capturedAt: run.created_at,
      pairs: 0,
      kernels: [],
      chalk: null,
      factors: null,
      grade: null,
      limitingFactor: null,
      paddyCount: 0,
      foreignCount: 0,
      model: { config: null, method: 'end_to_end', version: '—' },
      processingMs: null,
      registrationPx: null,
      seed: 0,
    }
  }

  const [manifest, records, pair] = await Promise.all([getRunManifest(id), listAllRunKernels(id), getImagePair(run.image_pair_id)])
  const session = await getSession(pair.session_id)

  const kernels = records.map((r) => toAppKernel(r, { width_px: pair.width_px, height_px: pair.height_px, pair: 0 }))
  const masks: Record<number, { grain: CocoRle; chalk: CocoRle | null }> = {}
  for (const r of records) {
    masks[r.kernel_index] = { grain: r.grain_mask_rle, chalk: r.clipped_chalk_rle }
  }

  const first = records[0]
  const raw = manifest.manifest
  const cultivarCode = str(raw.cultivar_code) ?? first?.cultivar_code ?? null
  const modelArm = first?.model_arm ?? str(raw.model_arm)
  const paradigm = first?.quantification_paradigm ?? str(raw.quantification_paradigm)
  const modelVersion = first?.model_version ?? str(raw.model_version) ?? '—'
  const registrationPx = first?.registration_residual_px ?? num(raw.registration_residual_px)

  const hasRice = kernels.some(isRice)
  const factors = hasRice ? estimatedFactors(kernels) : null
  const estimate = hasRice ? estimateGrade(kernels) : null

  return {
    id: run.run_id,
    deviceId: session.capture_source === 'dataset_replay' ? REPLAY_DEVICE_ID : (session.device_id ?? REPLAY_DEVICE_ID),
    operator: session.created_by_display_name ?? '',
    // Manifest and kernel records carry only the NSIC code, not the cultivar UUID; the Results cultivar filter in #23 must resolve cultivar_id.
    cultivar: cultivarCode ? { cultivar_id: '', nsic_code: cultivarCode, common_name: null } : null,
    region: '',
    status: 'graded',
    failureCode: null,
    capturedAt: pair.captured_at ?? pair.created_at ?? run.created_at,
    pairs: 1,
    kernels,
    chalk: chalkiness(kernels),
    factors,
    grade: estimate?.grade ?? null,
    limitingFactor: estimate?.limitingFactor ?? null,
    paddyCount: kernels.filter((k) => k.cls === 'paddy').length,
    foreignCount: kernels.filter((k) => k.cls === 'foreign').length,
    model: {
      config: mapModelArm(modelArm),
      method: mapQuantificationMethod(paradigm),
      version: modelVersion,
    },
    processingMs: null,
    registrationPx,
    seed: 0,
    live: {
      assets: { rgb: manifest.assets.rgb, nir: manifest.assets.nir },
      imageSize: { width: pair.width_px, height: pair.height_px },
      qcStatus: pair.qc_status,
      qcReport: pair.qc_report,
      modelArm,
      masks,
    },
  }
}
