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
import { useSession } from '@/auth/session'
import type { Role } from '@/auth/types'
import { chalkiness, estimateGrade, estimatedFactors, isRice, type Method, type ModelConfig } from '@/lib/chalkiness'
import { toAppKernel } from '@/lib/kernels'
import { MOCK_CULTIVARS, scans } from '@/mocks/seed'
import { getSession, mock as captureMock, type CaptureSession, type CaptureSource } from './capture'
import { ApiError, USE_MOCKS, request, requestBlob } from './http'
import { mock as pairsMock, type ImagePair, type QcStatus } from './pairs'
import type { Scan, ScanStatus } from './types'
import { mockLatency, newId, qs, REPLAY_DEVICE_ID, type Page } from './util'

export type { ImagePair, QcStatus }

export type RunOrigin = 'server_worker' | 'edge_import'

export type RunJobStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled'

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
  /** Allowed keys: conf_threshold, nms_iou_threshold, input_size (see api-server#70). `{}` uses artifact defaults. */
  runtime_config: Record<string, unknown>
  calibration_profile_id?: string | null
}

/** `POST /v1/runs` 202 response (`app/schemas/results.py` `RunEnqueueResponse`). */
export interface RunEnqueueResponse {
  job_id: string
  run_id: string
  status: RunJobStatus
}

/** Cultivar summary embedded on `RunStatus` (`app/schemas/results.py` `RunCultivar`). `null` for pilot samples. */
export interface RunCultivar {
  cultivar_id: string
  nsic_code: string
  common_name: string | null
  grain_type: string | null
}

/** `GET /v1/runs/{run_id}` response and items of `GET /v1/runs` (`app/schemas/results.py` `RunStatus`). */
export interface RunStatus {
  run_id: string
  job_id: string | null
  origin: RunOrigin
  inference_location: string | null
  image_pair_id: string
  sample_id: string | null
  session_id: string | null
  cultivar: RunCultivar | null
  model_arm: string | null
  status: RunJobStatus
  created_at: string
  finished_at: string | null
  sealed: boolean
  failure_code: RunFailureCode | null
}

/** Query parameters for `GET /v1/runs`. */
export interface RunListQuery {
  image_pair_id?: string
  sample_id?: string
  session_id?: string
  cultivar_id?: string
  device_id?: string
  /** Inclusive lower bound on run creation time (aware ISO-8601). */
  from?: string
  /** Exclusive upper bound on run creation time (aware ISO-8601). */
  to?: string
  status?: RunJobStatus
  after?: string | null
  limit?: number
}

/** `GET /v1/runs` cursor-paged response (`app/schemas/results.py` `RunsPage`). */
export type RunsPage = Page<RunStatus>

/**
 * Core-computed chalkiness summary of one sealed run (`GET /v1/runs/{run_id}/summary`).
 * Percentages are 0–100; `mean_r_chalk` is 0–1. Chalky measures are `null` when there are no valid kernels.
 */
export interface RunSummary {
  run_id: string
  sample_id: string
  session_id: string
  image_pair_id: string
  model_arm: string
  quantification_paradigm: string
  created_at: string
  detected_count: number
  eligible_kernel_count: number
  eligible_valid_kernel_count: number
  excluded_kernel_count: number
  invalid_kernel_count: number
  chalky_kernel_count: number | null
  count_chalky_pct: number | null
  mean_r_chalk: number | null
  area_weighted_chalky_pct: number | null
  comparable_scale_verified: boolean
  official_gravimetric_chalky_pct: number | null
}

/** Query parameters for `GET /v1/samples/{sample_id}/summary`. */
export interface SampleSummaryQuery {
  model_arm?: string
  run_id?: string
  after?: string | null
  limit?: number
}

/**
 * `GET /v1/samples/{sample_id}/summary` response (`app/schemas/results.py` `SampleSummaryResponse`).
 * One summary per sealed run, newest first — not a pooled whole-sample result (open decision OD-06).
 */
export interface SampleSummaryResponse {
  sample_id: string
  latest_run_summary: RunSummary | null
  items: RunSummary[]
  next_after: string | null
}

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
  if (run.status === 'cancelled') return 'cancelled'
  return run.sealed ? 'graded' : 'processing'
}

/** True only for sealed succeeded runs, which are the only runs `GET /v1/runs/{run_id}/summary` serves. */
export function isRunSummaryEligible(run: Pick<RunStatus, 'status' | 'sealed'>): boolean {
  return run.status === 'succeeded' && run.sealed
}

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/

/** Converts a local `YYYY-MM-DD` date to an aware ISO-8601 timestamp at local midnight (inclusive `from`). */
export function localDayStartIso(dateStr: string): string | undefined {
  const m = DATE_ONLY_RE.exec(dateStr.trim())
  if (!m) return undefined
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0)
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString()
}

/** Converts a local `YYYY-MM-DD` date to local midnight of the day AFTER (exclusive `to`). */
export function localNextDayStartIso(dateStr: string): string | undefined {
  const m = DATE_ONLY_RE.exec(dateStr.trim())
  if (!m) return undefined
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1, 0, 0, 0, 0)
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString()
}

/** Aware ISO-8601 timestamp for local midnight at the start of today (or `now`). */
export function localTodayStartIso(now: Date = new Date()): string {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).toISOString()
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

// ---------- Run submission, polling & error messages ----------

const IDEMPOTENCY_KEY_RE = /^[\x21-\x7e]{1,200}$/
const DEMO_MODEL_ARTIFACT_ID = '0f000000-0000-4000-8000-00000000000a'

/** Reads `VITE_MODEL_ARTIFACT_ID` from the Vite environment (trimmed; empty when unset). */
export function configuredModelArtifactId(): string {
  return (import.meta.env.VITE_MODEL_ARTIFACT_ID ?? '').trim()
}

/** True in demo mode or when `VITE_MODEL_ARTIFACT_ID` is set for live runs. */
export function isModelArtifactConfigured(): boolean {
  return USE_MOCKS || configuredModelArtifactId().length > 0
}

/** Generates a printable-ASCII, whitespace-free idempotency key (≤ 200 chars) for one pair's run. */
export function newIdempotencyKey(): string {
  return `gv-${newId()}`
}

/**
 * Enqueues a `paradigm_1_end_to_end` grading run for an uploaded image pair (`POST /v1/runs`).
 * Reusing the same `idempotencyKey` with the same `pairId` replays the existing job on the server.
 * In live mode without `VITE_MODEL_ARTIFACT_ID`, throws a setup error without making any HTTP request.
 */
export async function enqueueRun(pairId: string, idempotencyKey: string): Promise<RunEnqueueResponse> {
  if (!IDEMPOTENCY_KEY_RE.test(idempotencyKey)) {
    throw new ApiError('Idempotency key must be 1–200 printable ASCII characters with no spaces.', 422, 'invalid_job_request')
  }
  if (USE_MOCKS) {
    return mock.enqueueRun(pairId, idempotencyKey)
  }

  const modelArtifactId = configuredModelArtifactId()
  if (!modelArtifactId) {
    throw new ApiError(
      'Grading model is not configured. Set VITE_MODEL_ARTIFACT_ID to a registered model artifact UUID in your environment and restart the app.',
      0,
      'model_artifact_not_configured',
    )
  }

  const body: RunEnqueueRequest = {
    idempotency_key: idempotencyKey,
    image_pair_id: pairId,
    model_artifact_id: modelArtifactId,
    quantification_paradigm: 'paradigm_1_end_to_end',
    runtime_config: {},
  }
  return request<RunEnqueueResponse>('/v1/runs', { method: 'POST', json: body })
}

/**
 * True when `POST /v1/runs` refused the idempotency key because it was already used for a different request.
 * Retrying with the same key can never succeed, so the caller should switch to a fresh key.
 */
export function isIdempotencyKeyReuse(e: unknown): boolean {
  if (typeof e !== 'object' || e === null || (e as ApiError).name !== 'ApiError') return false
  const err = e as ApiError
  return err.status === 409 && err.code === 'idempotency_key_reuse'
}

/** Plain-language message for `POST /v1/runs` and polling errors. */
export function runErrorMessage(e: unknown): string {
  if (!(e instanceof ApiError) && !(typeof e === 'object' && e !== null && (e as ApiError).name === 'ApiError')) {
    return e instanceof Error ? e.message : 'Something went wrong while starting the grading run.'
  }
  const err = e as ApiError
  if (err.code === 'model_artifact_not_configured') {
    return 'Grading model is not configured. Set VITE_MODEL_ARTIFACT_ID to a registered arm A model artifact UUID in your environment (e.g. .env.local) and restart the dashboard.'
  }
  if (err.status === 409 || err.code === 'idempotency_key_reuse') {
    return 'This run submission key was already used for a different image pair or model. Retry to submit the run with a new key.'
  }
  if (err.status === 503 || err.code === 'service_unavailable' || err.code === 'database_unavailable') {
    return 'The registered model file or grading worker service is currently unavailable on the server. Check that the model file is present and try again.'
  }
  if (err.code === 'calibration_reference_unavailable') {
    return 'This run requires a calibration profile with NIR reference intensities.'
  }
  if (err.status === 422 || err.code === 'invalid_job_request' || err.code === 'validation_error') {
    return 'The server rejected this grading run request. Check that VITE_MODEL_ARTIFACT_ID matches a registered model and that the uploaded pair is valid.'
  }
  if (err.status === 403 || err.code === 'forbidden') {
    return 'Your account does not have permission to grade this image pair.'
  }
  if (err.status === 404 || err.code === 'not_found') {
    return 'The image pair or grading run was not found.'
  }
  return err.status === 0 ? 'Can’t reach the GrainVision server. Check your connection and try again.' : err.message
}

export interface PollRunOptions {
  signal?: AbortSignal
  /** Delay between polls in ms (defaults to 450 ms in demo mode, 1500 ms in live mode). */
  intervalMs?: number
  /** Called after each status poll with the latest `RunStatus`. */
  onUpdate?: (run: RunStatus) => void
}

function makeAbortError(): Error {
  const err = new Error('Run polling aborted.')
  err.name = 'AbortError'
  return err
}

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(makeAbortError())
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer)
      reject(makeAbortError())
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/**
 * Polls `GET /v1/runs/{run_id}` until the run is sealed (`succeeded` + `sealed: true`) or `failed`.
 * Stops immediately when `signal` aborts (e.g. when the component unmounts).
 */
export async function pollRun(runId: string, opts: PollRunOptions = {}): Promise<RunStatus> {
  const { signal, intervalMs = USE_MOCKS ? 450 : 1500, onUpdate } = opts
  while (true) {
    if (signal?.aborted) throw makeAbortError()
    const run = await getRun(runId)
    if (signal?.aborted) throw makeAbortError()
    onUpdate?.(run)
    if (run.status === 'failed' || run.status === 'cancelled' || (run.status === 'succeeded' && run.sealed)) return run
    await sleepAbortable(intervalMs, signal)
  }
}

// ---------- Live HTTP reads (and demo-mode getRun) ----------

export const LIVE_RESULTS_PAGE_SIZE = 25
export const MAX_RUN_SUMMARY_CONCURRENCY = 6

function createLimiter(max: number) {
  let active = 0
  const queue: (() => void)[] = []

  const release = () => {
    const next = queue.shift()
    if (next) next()
    else active -= 1
  }

  return async function run<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) throw makeAbortError()
    if (active < max) {
      active += 1
    } else {
      await new Promise<void>((resolve, reject) => {
        const onAbort = () => {
          const idx = queue.indexOf(start)
          if (idx >= 0) queue.splice(idx, 1)
          reject(makeAbortError())
        }
        const start = () => {
          signal?.removeEventListener('abort', onAbort)
          resolve()
        }
        queue.push(start)
        signal?.addEventListener('abort', onAbort, { once: true })
      })
      if (signal?.aborted) {
        release()
        throw makeAbortError()
      }
    }
    try {
      return await fn()
    } finally {
      release()
    }
  }
}

const runSummaryLimiter = createLimiter(MAX_RUN_SUMMARY_CONCURRENCY)

export function listRuns(query: RunListQuery = {}): Promise<RunsPage> {
  return request(
    `/v1/runs${qs({
      image_pair_id: query.image_pair_id,
      sample_id: query.sample_id,
      session_id: query.session_id,
      cultivar_id: query.cultivar_id,
      device_id: query.device_id,
      from: query.from,
      to: query.to,
      status: query.status,
      after: query.after,
      limit: query.limit,
    })}`,
  )
}

export interface LiveRunsFilter {
  deviceId?: string
  cultivarId?: string
  status?: RunJobStatus | 'all'
  /** Local calendar date `YYYY-MM-DD`. */
  from?: string
  /** Local calendar date `YYYY-MM-DD` (converted to exclusive local midnight of the next day). */
  to?: string
  sampleId?: string
  sessionId?: string
}

/** Converts UI filters into `/v1/runs` query parameters using local-day ISO-8601 bounds. */
export function toRunListQuery(filters: LiveRunsFilter): Omit<RunListQuery, 'after' | 'limit'> {
  return {
    device_id: filters.deviceId && filters.deviceId !== 'all' ? filters.deviceId : undefined,
    cultivar_id: filters.cultivarId && filters.cultivarId !== 'all' ? filters.cultivarId : undefined,
    status: filters.status && filters.status !== 'all' ? filters.status : undefined,
    from: filters.from ? localDayStartIso(filters.from) : undefined,
    to: filters.to ? localNextDayStartIso(filters.to) : undefined,
    sample_id: filters.sampleId?.trim() || undefined,
    session_id: filters.sessionId?.trim() || undefined,
  }
}

/** Shared infinite-query options so the router loader and ResultsPage hit the same cache entry and reset `after` on any filter change. */
export function liveRunsQueryOptions(filters: LiveRunsFilter = {}) {
  const serverParams = toRunListQuery(filters)
  const keyParams = {
    device_id: serverParams.device_id ?? null,
    cultivar_id: serverParams.cultivar_id ?? null,
    status: serverParams.status ?? null,
    from: serverParams.from ?? null,
    to: serverParams.to ?? null,
    sample_id: serverParams.sample_id ?? null,
    session_id: serverParams.session_id ?? null,
  }
  return {
    queryKey: ['runs', keyParams] as const,
    queryFn: ({ pageParam }: { pageParam: string | null }) => listRuns({ ...serverParams, after: pageParam, limit: LIVE_RESULTS_PAGE_SIZE }),
    initialPageParam: null as string | null,
    getNextPageParam: (last: RunsPage) => last.next_after,
  }
}

export function getRun(id: string): Promise<RunStatus> {
  if (USE_MOCKS) return mock.getRun(id)
  return request(`/v1/runs/${encodeURIComponent(id)}`)
}

export function getRunSummary(id: string, signal?: AbortSignal): Promise<RunSummary> {
  return runSummaryLimiter(() => request<RunSummary>(`/v1/runs/${encodeURIComponent(id)}/summary`, { signal }), signal)
}

export function getSampleSummary(sampleId: string, query: SampleSummaryQuery = {}): Promise<SampleSummaryResponse> {
  return request(
    `/v1/samples/${encodeURIComponent(sampleId)}/summary${qs({
      model_arm: query.model_arm,
      run_id: query.run_id,
      after: query.after,
      limit: query.limit,
    })}`,
  )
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
 * Unsealed runs (`queued`, `running`, `failed`, `cancelled`) stop after `GET /v1/runs/{id}`.
 * `GET /v1/sessions/{id}` 403/404 responses are tolerated so the scan still renders with operator `—`.
 */
export async function loadLiveScan(id: string): Promise<Scan> {
  const run = await getRun(id)
  const status = mapRunStatus(run)
  const runCultivar = run.cultivar ? { cultivar_id: run.cultivar.cultivar_id, nsic_code: run.cultivar.nsic_code, common_name: run.cultivar.common_name } : null

  if (!run.sealed || status !== 'graded') {
    return {
      id: run.run_id,
      deviceId: '',
      operator: '',
      cultivar: runCultivar,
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
      model: { config: mapModelArm(run.model_arm), method: 'end_to_end', version: '—' },
      processingMs: null,
      registrationPx: null,
      seed: 0,
      sampleId: run.sample_id ?? null,
      sessionId: run.session_id ?? null,
    }
  }

  const [manifest, records, pair] = await Promise.all([getRunManifest(id), listAllRunKernels(id), getImagePair(run.image_pair_id)])
  const sessionId = run.session_id ?? pair.session_id
  let session: CaptureSession | null = null
  if (sessionId) {
    try {
      session = await getSession(sessionId)
    } catch (e) {
      const errStatus = typeof e === 'object' && e !== null ? (e as { status?: number }).status : undefined
      if (errStatus !== 403 && errStatus !== 404) throw e
    }
  }

  const kernels = records.map((r) => toAppKernel(r, { width_px: pair.width_px, height_px: pair.height_px, pair: 0 }))
  const masks: Record<number, { grain: CocoRle; chalk: CocoRle | null }> = {}
  for (const r of records) {
    masks[r.kernel_index] = { grain: r.grain_mask_rle, chalk: r.clipped_chalk_rle }
  }

  const first = records[0]
  const raw = manifest.manifest
  const cultivarCode = str(raw.cultivar_code) ?? first?.cultivar_code ?? null
  const cultivar = run.cultivar !== undefined ? runCultivar : cultivarCode ? { cultivar_id: '', nsic_code: cultivarCode, common_name: null } : null
  const modelArm = run.model_arm ?? first?.model_arm ?? str(raw.model_arm)
  const paradigm = first?.quantification_paradigm ?? str(raw.quantification_paradigm)
  const modelVersion = first?.model_version ?? str(raw.model_version) ?? '—'
  const registrationPx = first?.registration_residual_px ?? num(raw.registration_residual_px)

  const hasRice = kernels.some(isRice)
  const factors = hasRice ? estimatedFactors(kernels) : null
  const estimate = hasRice ? estimateGrade(kernels) : null

  return {
    id: run.run_id,
    deviceId: session ? (session.capture_source === 'dataset_replay' ? REPLAY_DEVICE_ID : (session.device_id ?? REPLAY_DEVICE_ID)) : '',
    operator: session?.created_by_display_name ?? '',
    cultivar,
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
    sampleId: run.sample_id ?? session?.sample_id ?? first?.sample_id ?? null,
    sessionId: sessionId ?? null,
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

// ---------- Mock (development & tests) ----------

function fail(status: number, code: string, message: string, details: Record<string, unknown> = {}): never {
  throw new ApiError(message, status, code, `mock-${newId().slice(0, 8)}`, details)
}

const CAN_USE: Role[] = ['admin', 'researcher', 'operator']

function principal(): { id: string; role: Role; displayName: string } {
  const s = useSession.getState().state
  if (s.status !== 'active') return fail(401, 'not_authenticated', 'Authentication required.')
  if (!CAN_USE.includes(s.user.role)) return fail(403, 'forbidden', 'This action is not permitted.')
  return { id: s.user.id, role: s.user.role, displayName: s.user.displayName }
}

interface StoredMockRun {
  run: RunStatus
  requestFingerprint: string
  ownerUserId: string
  ownerDisplayName: string
  sampleId: string
  polls: number
  failWith: RunFailureCode | null
  published: boolean
}

export const mock = (() => {
  const byRunId = new Map<string, StoredMockRun>()
  const byIdemKey = new Map<string, StoredMockRun>()
  const addedScanIds = new Set<string>()
  let nextFailure: RunFailureCode | null = null

  const reset = () => {
    byRunId.clear()
    byIdemKey.clear()
    nextFailure = null
    if (addedScanIds.size) {
      for (let i = scans.length - 1; i >= 0; i--) {
        if (addedScanIds.has(scans[i]!.id)) scans.splice(i, 1)
      }
      addedScanIds.clear()
    }
  }

  async function publishDemoScan(entry: StoredMockRun) {
    if (entry.published) return
    entry.published = true
    const template = scans.find((s) => s.grade === 'g3') ?? scans.find((s) => s.grade)
    if (!template) return

    let cultivar = null
    try {
      const sample = await captureMock.getSample(entry.sampleId)
      if (sample.cultivar_id) {
        const found = MOCK_CULTIVARS.find((c) => c.cultivar_id === sample.cultivar_id)
        if (found) cultivar = { cultivar_id: found.cultivar_id, nsic_code: found.nsic_code, common_name: found.common_name }
      }
    } catch {
      // Sample lookup is best-effort in demo mode.
    }

    const kernels = template.kernels.filter((k) => k.pair === 0)
    const estimate = estimateGrade(kernels)
    const scan: Scan = {
      ...structuredClone(template),
      id: entry.run.run_id,
      deviceId: REPLAY_DEVICE_ID,
      region: 'Dataset replay',
      operator: entry.ownerDisplayName || 'web-tester',
      cultivar,
      status: 'graded',
      failureCode: null,
      capturedAt: entry.run.created_at,
      pairs: 1,
      kernels,
      chalk: chalkiness(kernels),
      factors: estimatedFactors(kernels),
      grade: estimate.grade,
      limitingFactor: estimate.limitingFactor,
      paddyCount: kernels.filter((k) => k.cls === 'paddy').length,
      foreignCount: kernels.filter((k) => k.cls === 'foreign').length,
      model: { config: 'A', method: 'end_to_end', version: '0.2.0-demo' },
    }
    scans.unshift(scan)
    addedScanIds.add(scan.id)
  }

  return {
    reset,
    /** Forces the next newly enqueued demo run to finish as `failed` with `code` (for tests). */
    setNextFailure(code: RunFailureCode | null) {
      nextFailure = code
    },
    async enqueueRun(pairId: string, idempotencyKey: string): Promise<RunEnqueueResponse> {
      await mockLatency()
      const me = principal()
      if (!IDEMPOTENCY_KEY_RE.test(idempotencyKey)) {
        fail(422, 'invalid_job_request', 'Idempotency key must be 1–200 printable non-whitespace ASCII characters.')
      }

      const compositeKey = `user:${me.id}:${idempotencyKey}`
      const fingerprint = JSON.stringify({
        image_pair_id: pairId,
        model_artifact_id: DEMO_MODEL_ARTIFACT_ID,
        quantification_paradigm: 'paradigm_1_end_to_end',
        runtime_config: {},
      })

      const existing = byIdemKey.get(compositeKey)
      if (existing) {
        if (existing.requestFingerprint !== fingerprint) {
          fail(409, 'idempotency_key_reuse', 'Idempotency key was used for another request.')
        }
        return { job_id: existing.run.job_id!, run_id: existing.run.run_id, status: existing.run.status }
      }

      const storedPair = pairsMock.getPairSync(pairId)
      if (!storedPair) fail(422, 'invalid_job_request', 'Image pair does not exist.')
      if (me.role === 'operator' && storedPair.ingestedByUserId !== me.id) {
        fail(403, 'forbidden', 'This action is not permitted.')
      }

      const runId = newId()
      const jobId = newId()
      const run: RunStatus = {
        run_id: runId,
        job_id: jobId,
        origin: 'server_worker',
        inference_location: 'host_api',
        image_pair_id: pairId,
        sample_id: storedPair.sampleId,
        session_id: storedPair.pair.session_id,
        cultivar: null,
        model_arm: 'A_rgb',
        status: 'queued',
        created_at: new Date().toISOString(),
        finished_at: null,
        sealed: false,
        failure_code: null,
      }
      const entry: StoredMockRun = {
        run,
        requestFingerprint: fingerprint,
        ownerUserId: me.id,
        ownerDisplayName: me.displayName,
        sampleId: storedPair.sampleId,
        polls: 0,
        failWith: nextFailure,
        published: false,
      }
      nextFailure = null
      byRunId.set(runId, entry)
      byIdemKey.set(compositeKey, entry)
      return { job_id: jobId, run_id: runId, status: 'queued' }
    },
    async getRun(id: string): Promise<RunStatus> {
      await mockLatency()
      const me = principal()
      const entry = byRunId.get(id)
      if (!entry) fail(404, 'not_found', 'Run result is unavailable.')
      if (me.role === 'operator' && entry.ownerUserId !== me.id) {
        fail(403, 'forbidden', 'This action is not permitted.')
      }

      entry.polls += 1
      if (entry.polls === 1) {
        entry.run.status = 'queued'
      } else if (entry.polls === 2) {
        entry.run.status = 'running'
      } else if (entry.run.status !== 'succeeded' && entry.run.status !== 'failed') {
        entry.run.finished_at = new Date().toISOString()
        if (entry.failWith) {
          entry.run.status = 'failed'
          entry.run.sealed = false
          entry.run.failure_code = entry.failWith
        } else {
          entry.run.status = 'succeeded'
          entry.run.sealed = true
          entry.run.failure_code = null
          await publishDemoScan(entry)
        }
      }

      return structuredClone(entry.run)
    },
  }
})()
