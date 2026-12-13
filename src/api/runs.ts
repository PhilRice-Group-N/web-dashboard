/**
 * Real api-server `/v1/runs` adapter (R6 / DEMO-E2E).
 *
 * Every scientific measurement (per-kernel `r_chalk`, `is_chalky_at_050`, `measurement_validity`,
 * `count_chalky_pct`, `mean_r_chalk`, valid/excluded/invalid counts, and threshold sweep points)
 * is read verbatim from the backend's `grainvision_core` responses — zero frontend science.
 */
import type { Method, ModelConfig } from '@/lib/chalkiness'
import { request, requestBlob } from './http'
import type {
  ApiKernelRecord,
  ApiRunProvenance,
  ApiSampleSummary,
  ApiSweepPoint,
  Kernel,
  KernelClass,
  ResultsQuery,
  Scan,
  ScanStatus,
} from './types'

export const PREFERRED_MODEL_ARTIFACT_ID =
  ((import.meta.env.VITE_HYBRID_MODEL_ARTIFACT_ID as string | undefined) ?? '').trim() || null

interface BackendRunStatus {
  run_id: string
  job_id: string | null
  origin: string
  inference_location: string | null
  image_pair_id: string
  status: string
  created_at: string
  finished_at: string | null
  sealed: boolean
  failure_code: string | null
}

interface BackendRunsPage {
  items: BackendRunStatus[]
  next_after: string | null
}

interface BackendRunManifest {
  run_id: string
  manifest: Record<string, unknown>
  inference_location: string
  config_sha256: string
  artifact_sha256: string
  assets: Record<string, string>
}

interface BackendSweepResponse {
  run_id: string
  read_only: boolean
  stored_operational_threshold: number
  eligible_valid_kernel_count: number
  points: ApiSweepPoint[]
  summary?: ApiSampleSummary
}

interface BackendKernelsPage {
  items: Record<string, unknown>[]
  next_after: number | null
}

const mapStatus = (raw: string): ScanStatus => {
  if (raw === 'succeeded') return 'graded'
  if (raw === 'queued') return 'pending'
  if (raw === 'running') return 'processing'
  return 'failed'
}

const mapArm = (arm: string | null): ModelConfig => {
  if (arm?.startsWith('A_')) return 'A'
  if (arm?.startsWith('B_')) return 'B'
  if (arm?.startsWith('C_')) return 'C'
  return 'D'
}

const mapMethod = (paradigm: string | null): Method =>
  paradigm === 'paradigm_2_modular_nir' ? 'two_stage' : 'end_to_end'

const mapGrainClass = (cls: string): KernelClass => {
  if (cls === 'discolored') return 'discolored'
  if (cls === 'red') return 'red'
  if (cls === 'paddy_admixture') return 'paddy'
  if (cls === 'foreign_matter') return 'foreign'
  return 'rice'
}

const strOrNull = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)
const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const boolOrNull = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null)

async function fetchAllKernels(runId: string): Promise<Record<string, unknown>[]> {
  const all: Record<string, unknown>[] = []
  let after: number | null = null
  for (let guard = 0; guard < 20; guard++) {
    const qs: string = after != null ? `?limit=100&after=${after}` : '?limit=100'
    const page: BackendKernelsPage = await request<BackendKernelsPage>(`/v1/runs/${runId}/kernels${qs}`)
    all.push(...page.items)
    if (page.next_after == null) break
    after = page.next_after
  }
  return all
}

function parseApiKernel(raw: Record<string, unknown>): ApiKernelRecord {
  const bboxRaw = raw.bbox_xyxy_px
  const bbox: [number, number, number, number] | null =
    Array.isArray(bboxRaw) && bboxRaw.length === 4 && bboxRaw.every((n) => typeof n === 'number')
      ? [bboxRaw[0] as number, bboxRaw[1] as number, bboxRaw[2] as number, bboxRaw[3] as number]
      : null
  const rle = raw.grain_mask_rle as { size?: unknown } | null | undefined
  const sizeRaw = rle && typeof rle === 'object' ? rle.size : null
  const sizeHw: [number, number] | null =
    Array.isArray(sizeRaw) && sizeRaw.length === 2 && typeof sizeRaw[0] === 'number' && typeof sizeRaw[1] === 'number'
      ? [sizeRaw[0], sizeRaw[1]]
      : null

  return {
    kernel_id: String(raw.kernel_id ?? ''),
    kernel_index: typeof raw.kernel_index === 'number' ? raw.kernel_index : 0,
    grain_class: String(raw.grain_class ?? 'milled_grain'),
    is_eligible_for_chalkiness: Boolean(raw.is_eligible_for_chalkiness),
    measurement_validity: String(raw.measurement_validity ?? 'valid'),
    invalid_reason: strOrNull(raw.invalid_reason),
    grain_pixels: numOrNull(raw.grain_pixels),
    chalky_pixels: numOrNull(raw.chalky_pixels),
    r_chalk: numOrNull(raw.r_chalk),
    is_chalky_at_050: boolOrNull(raw.is_chalky_at_050),
    is_borderline_040_060: boolOrNull(raw.is_borderline_040_060),
    exploratory_severity_band: strOrNull(raw.exploratory_severity_band),
    confidence_grain: numOrNull(raw.confidence_grain),
    bbox_xyxy_px: bbox,
    image_size_hw: sizeHw,
  }
}

function toDisplayKernel(rec: ApiKernelRecord): Kernel {
  const [h, w] = rec.image_size_hw ?? [2592, 4608]
  const [x1, y1, x2, y2] = rec.bbox_xyxy_px ?? [0, 0, 0, 0]
  return {
    kernel: rec.kernel_index,
    pair: 0,
    cls: mapGrainClass(rec.grain_class),
    confidence: rec.confidence_grain ?? 0,
    r_chalk: rec.r_chalk,
    length_mm: 0,
    width_mm: 0,
    x: w > 0 ? x1 / w : 0,
    y: h > 0 ? y1 / h : 0,
    w: w > 0 ? (x2 - x1) / w : 0,
    h: h > 0 ? (y2 - y1) / h : 0,
    angle: 0,
  }
}

function buildScan(
  st: BackendRunStatus,
  man: BackendRunManifest | null,
  sw: BackendSweepResponse | null,
  rawKernels: Record<string, unknown>[],
): Scan {
  const m = man?.manifest ?? {}
  const firstRaw = rawKernels[0] ?? {}
  const apiKernels = rawKernels.map(parseApiKernel)
  const displayKernels = apiKernels.map(toDisplayKernel)
  const summary = sw?.summary ?? null

  const modelArtifactId = strOrNull(m.model_artifact_id)
  const modelArm = strOrNull(firstRaw.model_arm) ?? (modelArtifactId === PREFERRED_MODEL_ARTIFACT_ID ? 'D_4ch_early_fusion' : null)
  const modelFamily = strOrNull(firstRaw.model_family)
  const modelVersion = strOrNull(firstRaw.model_version) ?? '0.2.0-demo'
  const paradigm = strOrNull(m.quantification_paradigm) ?? strOrNull(firstRaw.quantification_paradigm)

  const processingMs =
    st.finished_at && st.created_at
      ? Math.max(0, new Date(st.finished_at).getTime() - new Date(st.created_at).getTime())
      : null

  const provenance: ApiRunProvenance = {
    rawStatus: st.status,
    sealed: st.sealed,
    failureCode: st.failure_code,
    jobId: st.job_id,
    origin: st.origin,
    inferenceLocation: st.inference_location ?? man?.inference_location ?? null,
    imagePairId: st.image_pair_id,
    sampleId: strOrNull(firstRaw.sample_id),
    sessionId: strOrNull(firstRaw.session_id),
    captureSource: strOrNull(firstRaw.capture_source),
    modelArtifactId,
    modelFamily,
    modelArm,
    modelVersion,
    quantificationParadigm: paradigm,
    grainvisionCoreVersion: strOrNull(m.grainvision_core_version) ?? strOrNull(firstRaw.ai_core_version),
    onnxruntimeVersion: strOrNull(m.onnxruntime_version),
    artifactSha256: man?.artifact_sha256 ?? strOrNull(m.model_artifact_sha256),
    artifactIdentitySha256: strOrNull(m.artifact_identity_sha256),
    configSha256: man?.config_sha256 ?? strOrNull(m.config_sha256),
    rgbSha256: strOrNull(m.rgb_sha256),
    nirSha256: strOrNull(m.nir_sha256),
    registrationStatus: strOrNull(firstRaw.registration_status),
    eccCorrelation: numOrNull(firstRaw.ecc_correlation),
    rgbAssetPath: man?.assets?.rgb ?? null,
    nirAssetPath: man?.assets?.nir ?? null,
    isPreferredDemoModel: PREFERRED_MODEL_ARTIFACT_ID != null && modelArtifactId === PREFERRED_MODEL_ARTIFACT_ID,
  }

  const borderlineCount = apiKernels.filter((k) => k.is_borderline_040_060 === true).length
  const chalk =
    st.sealed && summary && summary.count_chalky_pct != null && summary.mean_r_chalk != null
      ? {
          threshold: sw?.stored_operational_threshold ?? 0.5,
          kernel_count: summary.eligible_valid_kernel_count,
          chalky_count: summary.chalky_kernel_count ?? 0,
          count_chalky_pct: summary.count_chalky_pct,
          mean_r_chalk: summary.mean_r_chalk,
          borderline_count: borderlineCount,
        }
      : null

  return {
    id: st.run_id,
    deviceId: provenance.inferenceLocation ?? st.origin,
    operator: 'Edge Hybrid API',
    variety: strOrNull(firstRaw.cultivar_code),
    region: 'Local Lab',
    status: mapStatus(st.status),
    capturedAt: st.created_at,
    pairs: 1,
    kernels: displayKernels,
    chalk,
    factors: null,
    grade: null,
    limitingFactor: null,
    paddyCount: apiKernels.filter((k) => k.grain_class === 'paddy_admixture').length,
    foreignCount: apiKernels.filter((k) => k.grain_class === 'foreign_matter').length,
    model: {
      config: mapArm(modelArm),
      method: mapMethod(paradigm),
      version: modelFamily ? `${modelFamily} (${modelVersion})` : modelVersion,
    },
    processingMs,
    registrationPx: numOrNull(firstRaw.registration_residual_px),
    seed: 1,
    apiProvenance: provenance,
    apiSummary: summary,
    apiSweepPoints: sw?.points ?? [],
    apiKernels,
  }
}

export async function getApiScan(runId: string): Promise<Scan> {
  const st = await request<BackendRunStatus>(`/v1/runs/${runId}`)
  if (!st.sealed) return buildScan(st, null, null, [])
  const [man, sw, rawKernels] = await Promise.all([
    request<BackendRunManifest>(`/v1/runs/${runId}/manifest`),
    request<BackendSweepResponse>(`/v1/runs/${runId}/sweep`),
    fetchAllKernels(runId),
  ])
  return buildScan(st, man, sw, rawKernels)
}

export async function listApiScans(
  q: ResultsQuery,
  chalkBand: (pct: number) => 'low' | 'mid' | 'high',
  needsAttention: (s: Scan) => boolean,
): Promise<Scan[]> {
  const page = await request<BackendRunsPage>('/v1/runs?limit=50')
  const hydrated = await Promise.all(
    page.items.map(async (st) => {
      if (!st.sealed) return buildScan(st, null, null, [])
      const [man, sw, firstPage] = await Promise.all([
        request<BackendRunManifest>(`/v1/runs/${st.run_id}/manifest`),
        request<BackendSweepResponse>(`/v1/runs/${st.run_id}/sweep`),
        request<BackendKernelsPage>(`/v1/runs/${st.run_id}/kernels?limit=1`),
      ])
      return buildScan(st, man, sw, firstPage.items)
    }),
  )
  const term = q.search.trim().toLowerCase()
  return hydrated.filter((s) => {
    if (q.tab === 'attention' && !needsAttention(s)) return false
    if (q.chalk !== 'all' && (!s.chalk || chalkBand(s.chalk.count_chalky_pct) !== q.chalk)) return false
    if (q.deviceId !== 'all' && s.deviceId !== q.deviceId) return false
    if (q.from && s.capturedAt < q.from) return false
    if (q.to && s.capturedAt > `${q.to}T23:59:59`) return false
    if (term) {
      const p = s.apiProvenance
      const hay = [
        s.id,
        p?.imagePairId ?? '',
        p?.modelArtifactId ?? '',
        p?.modelArm ?? '',
        p?.rawStatus ?? s.status,
        s.model.version,
      ]
        .join(' ')
        .toLowerCase()
      if (!hay.includes(term)) return false
    }
    return true
  })
}

export async function fetchRunAssetObjectUrl(assetPath: string): Promise<string> {
  const blob = await requestBlob(assetPath)
  return URL.createObjectURL(blob)
}
