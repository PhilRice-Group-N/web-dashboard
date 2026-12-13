/**
 * Blinded evaluator workflow: api-server `/v1/evaluator/*` routes (app/routers/v1/evaluation.py).
 *   GET  /v1/evaluator/assignments                                    open assignments (cursor paged)
 *   GET  /v1/evaluator/tasks/{pair_id}/blinded                        blinded task + reference kernels
 *   GET  /v1/evaluator/assets/{assignment_id}/{rgb|nir}               authenticated image bytes
 *   POST /v1/evaluator/submissions                                    submit one kernel judgment
 *   GET  /v1/evaluator/adjudications/{assignment_id}/{kernel_id}      blinded primary inputs for one kernel
 *   POST /v1/evaluator/adjudications                                  submit adjudication decision
 *
 * All routes require the `evaluator` role (everyone else receives 403 `forbidden`).
 * Wire shapes stay in `snake_case`, and requests send only contract fields (`extra="forbid"` on the server).
 *
 * Chalk masks are out of scope (waiting on protocol decision OD-18 / api-server #62): submissions always send
 * `chalk_mask_status: "not_required"` (or `"cannot_judge"` when judgment is `"cannot_judge"`) and never send
 * `chalk_mask_rle`, `grain_mask_rle`, or `reference_chalk_rle`.
 */
import { useSession } from '@/auth/session'
import type { CocoRle } from './runs'
import { ApiError, USE_MOCKS, request, requestBlob } from './http'
import { mockLatency, mockPage, newId, qs, type Page } from './util'

/** Provisional client annotation version; api-server #62 sets the real SOP version. */
export const ANNOTATION_VERSION = 'dashboard-provisional-1'

/** Shared React Query key for open evaluator assignments (used by the router loader and TasksPage). */
export const EVALUATOR_ASSIGNMENTS_QUERY_KEY = ['evaluator-assignments'] as const

export type AssignmentKind = 'rating' | 'adjudication'

export interface EvaluatorAssignment {
  assignment_id: string
  pair_id: string
  kind: AssignmentKind
  status: 'assigned'
}

export type EvaluatorAssignmentsPage = Page<EvaluatorAssignment>

export interface BlindedKernel {
  id: string
  index: number
  /** Pixel bounding box `[x_min, y_min, x_max, y_max]` in native RGB coordinates. */
  bbox: [number, number, number, number]
  grain_mask_rle: CocoRle
}

export interface BlindedTask {
  assignment_id: string
  evaluator_code: string
  image_pair_id: string
  ai_labels_hidden: true
  rgb_asset_url: string
  nir_asset_url: string | null
  reference_kernels: BlindedKernel[]
}

export type EvaluatorJudgment = 'chalky' | 'not_chalky' | 'cannot_judge'

export type ChalkMaskStatus = 'provided' | 'empty_valid' | 'not_required' | 'cannot_judge'

export interface SubmitJudgmentInput {
  assignment_id: string
  reference_kernel_id: string
  judgment: EvaluatorJudgment
}

export interface SubmissionWireBody {
  assignment_id: string
  reference_kernel_id: string
  judgment: EvaluatorJudgment
  chalk_mask_status: 'not_required' | 'cannot_judge'
  annotation_version: string
}

export interface IdResponse {
  id: string
}

export interface AdjudicationInput {
  submission_id: string
  judgment: string
  chalk_mask_status: string
  chalk_mask_rle: CocoRle | null
}

export interface AdjudicationTask {
  assignment_id: string
  reference_kernel_id: string
  inputs: AdjudicationInput[]
}

export interface SubmitAdjudicationInput {
  assignment_id: string
  reference_kernel_id: string
  submission_ids: string[]
  adjudicated_is_chalky: boolean
  notes?: string | null
}

export interface AdjudicationWireBody {
  assignment_id: string
  reference_kernel_id: string
  submission_ids: string[]
  adjudicated_is_chalky: boolean
  notes?: string
}

// ---------- Public API ----------

export function listAssignments(after?: string | null, limit?: number): Promise<EvaluatorAssignmentsPage> {
  if (USE_MOCKS) return mock.listAssignments(after, limit ?? 100)
  return request(`/v1/evaluator/assignments${qs({ after, limit })}`)
}

/** Shared infinite-query definition so the router loader and TasksPage hit the exact same cache entry. */
export const evaluatorAssignmentsQueryOptions = () => ({
  queryKey: EVALUATOR_ASSIGNMENTS_QUERY_KEY,
  queryFn: ({ pageParam }: { pageParam: string | null }) => listAssignments(pageParam),
  initialPageParam: null as string | null,
  getNextPageParam: (last: EvaluatorAssignmentsPage) => last.next_after,
})

export function getBlindedTask(pairId: string): Promise<BlindedTask> {
  if (USE_MOCKS) return mock.getBlindedTask(pairId)
  return request(`/v1/evaluator/tasks/${encodeURIComponent(pairId)}/blinded`)
}

export function getEvaluatorAsset(assetUrl: string, signal?: AbortSignal): Promise<Blob> {
  if (USE_MOCKS) return mock.getEvaluatorAsset(assetUrl, signal)
  return requestBlob(assetUrl, { signal })
}

export function submitJudgment(input: SubmitJudgmentInput): Promise<IdResponse> {
  // Chalk masks are deferred (OD-18 / api-server #62): never include `chalk_mask_rle` or `grain_mask_rle`.
  const body: SubmissionWireBody = {
    assignment_id: input.assignment_id,
    reference_kernel_id: input.reference_kernel_id,
    judgment: input.judgment,
    chalk_mask_status: input.judgment === 'cannot_judge' ? 'cannot_judge' : 'not_required',
    annotation_version: ANNOTATION_VERSION,
  }
  if (USE_MOCKS) return mock.submitJudgment(body)
  return request('/v1/evaluator/submissions', { method: 'POST', json: body })
}

export function getAdjudicationTask(assignmentId: string, referenceKernelId: string): Promise<AdjudicationTask> {
  if (USE_MOCKS) return mock.getAdjudicationTask(assignmentId, referenceKernelId)
  return request(`/v1/evaluator/adjudications/${encodeURIComponent(assignmentId)}/${encodeURIComponent(referenceKernelId)}`)
}

export function submitAdjudication(input: SubmitAdjudicationInput): Promise<IdResponse> {
  // Never send `reference_chalk_rle` while chalk masks are deferred (OD-18 / api-server #62).
  const trimmedNotes = input.notes?.trim()
  const body: AdjudicationWireBody = {
    assignment_id: input.assignment_id,
    reference_kernel_id: input.reference_kernel_id,
    submission_ids: [...input.submission_ids],
    adjudicated_is_chalky: input.adjudicated_is_chalky,
    ...(trimmedNotes ? { notes: trimmedNotes } : {}),
  }
  if (USE_MOCKS) return mock.submitAdjudication(body)
  return request('/v1/evaluator/adjudications', { method: 'POST', json: body })
}

// ---------- Error helpers ----------

function asApiError(e: unknown): ApiError | null {
  if (e instanceof ApiError) return e
  if (typeof e === 'object' && e !== null && (e as ApiError).name === 'ApiError') return e as ApiError
  return null
}

/** True when a submission returned 409 `submission_conflict` (kernel was already submitted). */
export function isSubmissionConflict(e: unknown): boolean {
  const err = asApiError(e)
  return err !== null && err.status === 409 && err.code === 'submission_conflict'
}

/** True when writes are blocked because `GV_EVALUATION_PROTOCOL_VERSION` is not set yet (#62). */
export function isProtocolNotApproved(e: unknown): boolean {
  const err = asApiError(e)
  return err !== null && err.code === 'evaluation_protocol_not_approved'
}

/** True when an adjudication kernel has fewer than two primary ratings on the server. */
export function isInsufficientRaters(e: unknown): boolean {
  const err = asApiError(e)
  return err !== null && err.code === 'insufficient_raters'
}

/** Plain-language message for evaluator route errors (maps every `app/services/evaluation.py` error code). */
export function evaluationErrorMessage(e: unknown): string {
  const err = asApiError(e)
  if (!err) return e instanceof Error ? e.message : 'Something went wrong. Try again.'
  switch (err.code) {
    case 'evaluation_protocol_not_approved':
      return "Evaluation isn't open yet; the protocol hasn't been approved."
    case 'protocol_version_conflict':
      return 'This assignment was created under an older evaluation protocol version and can no longer be submitted.'
    case 'submission_conflict':
      return 'This kernel was already submitted.'
    case 'adjudication_conflict':
      return 'An adjudication for this kernel conflicted with a concurrent update. Reload and try again.'
    case 'insufficient_raters':
      return 'This kernel needs at least two primary ratings before it can be adjudicated.'
    case 'invalid_submission':
      return 'The judgment could not be accepted. Check your selection and try again.'
    case 'invalid_adjudication_inputs':
      return 'The primary ratings for this kernel have changed. Reload the kernel and try again.'
    case 'invalid_mask':
      return 'A kernel mask on this request is invalid and could not be processed.'
    case 'forbidden':
      return 'This evaluation task is only available to the assigned evaluator.'
    case 'not_found':
    case 'asset_missing':
      return 'The evaluation task or image could not be found.'
    case 'database_unavailable':
    case 'storage_unavailable':
    case 'service_unavailable':
      return 'The server is temporarily unavailable. Try again in a moment.'
    case 'validation_error': {
      const first = (err.details.errors as { msg?: string }[] | undefined)?.[0]?.msg
      return first ? `Check your input: ${first.replace(/^Value error, /, '')}` : 'Check your input and try again.'
    }
    default:
      return err.status === 0 ? "Can't reach the GrainVision server. Check your connection and try again." : err.message
  }
}

// ---------- Mock (development & tests) ----------

function fail(status: number, code: string, message: string, details: Record<string, unknown> = {}): never {
  throw new ApiError(message, status, code, `mock-${newId().slice(0, 8)}`, details)
}

function requireEvaluator(): { id: string } {
  const s = useSession.getState().state
  if (s.status !== 'active') return fail(401, 'not_authenticated', 'Authentication required.')
  if (s.user.role !== 'evaluator') return fail(403, 'forbidden', 'Evaluator role required.')
  return { id: s.user.id }
}

/** Encodes a row-major binary mask (`0`/`1`) into COCO compressed column-major RLE matching `src/lib/rle.ts`. */
function encodeCocoRle(height: number, width: number, mask: Uint8Array): CocoRle {
  const cnts: number[] = []
  let val = 0
  let run = 0
  for (let col = 0; col < width; col++) {
    for (let row = 0; row < height; row++) {
      const bit = mask[row * width + col]!
      if (bit === val) {
        run++
      } else {
        cnts.push(run)
        val = bit
        run = 1
      }
    }
  }
  cnts.push(run)

  const chars: string[] = []
  for (let i = 0; i < cnts.length; i++) {
    let x = cnts[i]!
    if (i > 2) x -= cnts[i - 2]!
    let more = true
    while (more) {
      let c = x & 0x1f
      x >>= 5
      more = (c & 0x10) !== 0 ? x !== -1 : x !== 0
      if (more) c |= 0x20
      chars.push(String.fromCharCode(c + 48))
    }
  }
  return { size: [height, width], counts: chars.join('') }
}

interface DemoGrainSpec {
  id: string
  index: number
  cx: number
  cy: number
  rx: number
  ry: number
  angleDeg: number
  /** Visual chalky patch amount in the synthetic demo image only (never exposed in the API). */
  visualChalk: number
}

const DEMO_W = 640
const DEMO_H = 480

function buildDemoKernel(spec: DemoGrainSpec): BlindedKernel {
  const rad = (spec.angleDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const mask = new Uint8Array(DEMO_W * DEMO_H)
  let xMin = DEMO_W
  let yMin = DEMO_H
  let xMax = 0
  let yMax = 0

  const pad = Math.ceil(Math.max(spec.rx, spec.ry)) + 2
  const startY = Math.max(0, Math.floor(spec.cy - pad))
  const endY = Math.min(DEMO_H - 1, Math.ceil(spec.cy + pad))
  const startX = Math.max(0, Math.floor(spec.cx - pad))
  const endX = Math.min(DEMO_W - 1, Math.ceil(spec.cx + pad))

  for (let y = startY; y <= endY; y++) {
    for (let x = startX; x <= endX; x++) {
      const dx = x - spec.cx
      const dy = y - spec.cy
      const lx = dx * cos + dy * sin
      const ly = -dx * sin + dy * cos
      if ((lx * lx) / (spec.rx * spec.rx) + (ly * ly) / (spec.ry * spec.ry) <= 1) {
        mask[y * DEMO_W + x] = 1
        if (x < xMin) xMin = x
        if (y < yMin) yMin = y
        if (x + 1 > xMax) xMax = x + 1
        if (y + 1 > yMax) yMax = y + 1
      }
    }
  }

  return {
    id: spec.id,
    index: spec.index,
    bbox: [xMin, yMin, xMax, yMax],
    grain_mask_rle: encodeCocoRle(DEMO_H, DEMO_W, mask),
  }
}

function buildDemoSvg(specs: DemoGrainSpec[], kind: 'rgb' | 'nir'): string {
  const bg = kind === 'rgb' ? '#1a231c' : '#101210'
  const grains = specs
    .map((g) => {
      if (kind === 'nir') {
        const coreOpacity = (0.35 + g.visualChalk * 0.5).toFixed(2)
        return `<g transform="translate(${g.cx} ${g.cy}) rotate(${g.angleDeg})">
          <ellipse rx="${g.rx}" ry="${g.ry}" fill="#8c8c8c" stroke="#525252" stroke-width="1"/>
          <ellipse cx="${(-g.rx * 0.1).toFixed(1)}" cy="0" rx="${(g.rx * (0.35 + g.visualChalk * 0.5)).toFixed(1)}" ry="${(g.ry * (0.35 + g.visualChalk * 0.45)).toFixed(1)}" fill="#e5e5e5" opacity="${coreOpacity}"/>
        </g>`
      }
      const chalkRx = (g.rx * (0.25 + g.visualChalk * 0.62)).toFixed(1)
      const chalkRy = (g.ry * (0.28 + g.visualChalk * 0.55)).toFixed(1)
      return `<g transform="translate(${g.cx} ${g.cy}) rotate(${g.angleDeg})">
        <ellipse rx="${g.rx}" ry="${g.ry}" fill="#ddd2b5" stroke="#b6a682" stroke-width="1"/>
        ${g.visualChalk > 0.12 ? `<ellipse cx="${(-g.rx * 0.12).toFixed(1)}" cy="1" rx="${chalkRx}" ry="${chalkRy}" fill="#f8f6ee" opacity="${Math.min(0.95, 0.45 + g.visualChalk * 0.55).toFixed(2)}"/>` : ''}
      </g>`
    })
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${DEMO_W}" height="${DEMO_H}" viewBox="0 0 ${DEMO_W} ${DEMO_H}"><rect width="100%" height="100%" fill="${bg}"/>${grains}</svg>`
}

const DEMO_RATING_ASSIGNMENT_ID = '0a100000-0000-4000-8000-000000000001'
const DEMO_RATING_PAIR_ID = '0b100000-0000-4000-8000-000000000001'
const DEMO_ADJ_ASSIGNMENT_ID = '0a200000-0000-4000-8000-000000000002'
const DEMO_ADJ_PAIR_ID = '0b200000-0000-4000-8000-000000000002'

const DEMO_RATING_SPECS: DemoGrainSpec[] = [
  { id: '0c100000-0000-4000-8000-000000000001', index: 1, cx: 145, cy: 135, rx: 46, ry: 18, angleDeg: -18, visualChalk: 0.85 },
  { id: '0c100000-0000-4000-8000-000000000002', index: 2, cx: 330, cy: 120, rx: 48, ry: 17, angleDeg: 14, visualChalk: 0.08 },
  { id: '0c100000-0000-4000-8000-000000000003', index: 3, cx: 500, cy: 175, rx: 44, ry: 18, angleDeg: -32, visualChalk: 0.55 },
  { id: '0c100000-0000-4000-8000-000000000004', index: 4, cx: 215, cy: 325, rx: 47, ry: 19, angleDeg: 22, visualChalk: 0.1 },
  { id: '0c100000-0000-4000-8000-000000000005', index: 5, cx: 435, cy: 345, rx: 45, ry: 18, angleDeg: -10, visualChalk: 0.78 },
]

const DEMO_ADJ_SPECS: DemoGrainSpec[] = [
  { id: '0c200000-0000-4000-8000-000000000001', index: 1, cx: 175, cy: 175, rx: 46, ry: 18, angleDeg: 16, visualChalk: 0.52 },
  { id: '0c200000-0000-4000-8000-000000000002', index: 2, cx: 425, cy: 195, rx: 48, ry: 18, angleDeg: -24, visualChalk: 0.48 },
  { id: '0c200000-0000-4000-8000-000000000003', index: 3, cx: 310, cy: 345, rx: 45, ry: 17, angleDeg: 8, visualChalk: 0.62 },
]

interface StoredAssignment {
  assignment_id: string
  pair_id: string
  kind: AssignmentKind
  status: 'assigned' | 'submitted' | 'withdrawn'
  evaluator_code: string
  has_nir: boolean
  specs: DemoGrainSpec[]
  kernels: BlindedKernel[] | null
}

let cachedKernels: Map<string, BlindedKernel[]> | null = null

function demoKernelsFor(pairId: string, specs: DemoGrainSpec[]): BlindedKernel[] {
  if (!cachedKernels) cachedKernels = new Map()
  let list = cachedKernels.get(pairId)
  if (!list) {
    list = specs.map(buildDemoKernel)
    cachedKernels.set(pairId, list)
  }
  return list
}

export const mock = (() => {
  let assignments: StoredAssignment[] = []
  let submissions = new Map<string, { id: string; body: SubmissionWireBody }>()
  let adjudicationInputs = new Map<string, AdjudicationInput[]>()
  let adjudications: { id: string; body: AdjudicationWireBody }[] = []
  let protocolApproved = true

  const reset = () => {
    protocolApproved = true
    submissions = new Map()
    adjudications = []
    assignments = [
      {
        assignment_id: DEMO_RATING_ASSIGNMENT_ID,
        pair_id: DEMO_RATING_PAIR_ID,
        kind: 'rating',
        status: 'assigned',
        evaluator_code: 'E1',
        has_nir: true,
        specs: DEMO_RATING_SPECS,
        kernels: null,
      },
      {
        assignment_id: DEMO_ADJ_ASSIGNMENT_ID,
        pair_id: DEMO_ADJ_PAIR_ID,
        kind: 'adjudication',
        status: 'assigned',
        evaluator_code: 'A1',
        has_nir: true,
        specs: DEMO_ADJ_SPECS,
        kernels: null,
      },
    ]
    adjudicationInputs = new Map([
      [
        DEMO_ADJ_SPECS[0]!.id,
        [
          { submission_id: '0d200000-0000-4000-8000-000000000011', judgment: 'chalky', chalk_mask_status: 'not_required', chalk_mask_rle: null },
          { submission_id: '0d200000-0000-4000-8000-000000000012', judgment: 'not_chalky', chalk_mask_status: 'not_required', chalk_mask_rle: null },
        ],
      ],
      [
        DEMO_ADJ_SPECS[1]!.id,
        [
          { submission_id: '0d200000-0000-4000-8000-000000000021', judgment: 'not_chalky', chalk_mask_status: 'not_required', chalk_mask_rle: null },
          { submission_id: '0d200000-0000-4000-8000-000000000022', judgment: 'chalky', chalk_mask_status: 'not_required', chalk_mask_rle: null },
        ],
      ],
      [
        DEMO_ADJ_SPECS[2]!.id,
        [
          { submission_id: '0d200000-0000-4000-8000-000000000031', judgment: 'chalky', chalk_mask_status: 'not_required', chalk_mask_rle: null },
          { submission_id: '0d200000-0000-4000-8000-000000000032', judgment: 'cannot_judge', chalk_mask_status: 'cannot_judge', chalk_mask_rle: null },
        ],
      ],
    ])
  }
  reset()

  const getKernels = (a: StoredAssignment) => {
    if (!a.kernels) a.kernels = demoKernelsFor(a.pair_id, a.specs)
    return a.kernels
  }

  return {
    reset,
    /** Toggle whether `GV_EVALUATION_PROTOCOL_VERSION` is approved in the demo store (for tests). */
    setProtocolApproved(approved: boolean) {
      protocolApproved = approved
    },
    /** Override primary adjudication inputs for a demo kernel (for tests, e.g. `insufficient_raters`). */
    setAdjudicationInputs(kernelId: string, inputs: AdjudicationInput[]) {
      adjudicationInputs.set(kernelId, inputs)
    },
    async listAssignments(after: string | null | undefined, limit: number): Promise<EvaluatorAssignmentsPage> {
      await mockLatency()
      requireEvaluator()
      if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
        fail(422, 'validation_error', 'Request validation failed.', {
          errors: [{ type: 'value_error', loc: ['query', 'limit'], msg: 'Input should be between 1 and 1000' }],
        })
      }
      if (after !== undefined && after !== null) {
        let valid = false
        try {
          valid = /^mock\|\d+$/.test(atob(after))
        } catch {
          valid = false
        }
        if (!valid) {
          fail(422, 'validation_error', 'Request validation failed.', {
            errors: [{ type: 'value_error', loc: ['query', 'after'], msg: 'Invalid pagination cursor.' }],
          })
        }
      }
      const open: EvaluatorAssignment[] = assignments
        .filter((a) => a.status === 'assigned')
        .map((a) => ({ assignment_id: a.assignment_id, pair_id: a.pair_id, kind: a.kind, status: 'assigned' }))
      return mockPage(open, after, limit)
    },
    async getBlindedTask(pairId: string): Promise<BlindedTask> {
      await mockLatency()
      requireEvaluator()
      const assignment = assignments.find((a) => a.pair_id === pairId && a.status !== 'withdrawn')
      if (!assignment) fail(403, 'forbidden', 'Evaluation request is not permitted.')
      return {
        assignment_id: assignment.assignment_id,
        evaluator_code: assignment.evaluator_code,
        image_pair_id: assignment.pair_id,
        ai_labels_hidden: true,
        rgb_asset_url: `/v1/evaluator/assets/${assignment.assignment_id}/rgb`,
        nir_asset_url: assignment.has_nir ? `/v1/evaluator/assets/${assignment.assignment_id}/nir` : null,
        reference_kernels: structuredClone(getKernels(assignment)),
      }
    },
    async getEvaluatorAsset(assetUrl: string, signal?: AbortSignal): Promise<Blob> {
      await mockLatency()
      if (signal?.aborted) {
        const err = new Error('Aborted')
        err.name = 'AbortError'
        throw err
      }
      requireEvaluator()
      const match = /^\/v1\/evaluator\/assets\/([^/]+)\/(rgb|nir)$/.exec(assetUrl)
      if (!match) fail(403, 'forbidden', 'Evaluation request is not permitted.')
      const [, assignmentId, kind] = match
      const assignment = assignments.find((a) => a.assignment_id === assignmentId && a.status !== 'withdrawn')
      if (!assignment || (kind === 'nir' && !assignment.has_nir)) fail(403, 'forbidden', 'Evaluation request is not permitted.')
      return new Blob([buildDemoSvg(assignment.specs, kind as 'rgb' | 'nir')], { type: 'image/svg+xml' })
    },
    async submitJudgment(body: SubmissionWireBody): Promise<IdResponse> {
      await mockLatency()
      requireEvaluator()
      const assignment = assignments.find((a) => a.assignment_id === body.assignment_id && a.status !== 'withdrawn' && a.kind === 'rating')
      if (!assignment) fail(403, 'forbidden', 'Evaluation request is not permitted.')
      if (!protocolApproved) fail(409, 'evaluation_protocol_not_approved', 'Evaluation request is invalid.')
      const kernels = getKernels(assignment)
      const kernel = kernels.find((k) => k.id === body.reference_kernel_id)
      if (!kernel) fail(403, 'forbidden', 'Evaluation request is not permitted.')
      if ((body.judgment === 'cannot_judge') !== (body.chalk_mask_status === 'cannot_judge')) {
        fail(422, 'invalid_submission', 'Evaluation request is invalid.')
      }
      const key = `${body.assignment_id}:${body.reference_kernel_id}:${body.annotation_version}`
      if (submissions.has(key)) fail(409, 'submission_conflict', 'Evaluation request is invalid.')
      const id = newId()
      submissions.set(key, { id, body: structuredClone(body) })
      const submittedKernelIds = new Set([...submissions.values()].filter((s) => s.body.assignment_id === assignment.assignment_id).map((s) => s.body.reference_kernel_id))
      if (kernels.length > 0 && kernels.every((k) => submittedKernelIds.has(k.id)) && assignment.status === 'assigned') {
        assignment.status = 'submitted'
      }
      return { id }
    },
    async getAdjudicationTask(assignmentId: string, referenceKernelId: string): Promise<AdjudicationTask> {
      await mockLatency()
      requireEvaluator()
      const assignment = assignments.find((a) => a.assignment_id === assignmentId && a.status !== 'withdrawn' && a.kind === 'adjudication')
      if (!assignment) fail(403, 'forbidden', 'Evaluation request is not permitted.')
      const kernels = getKernels(assignment)
      if (!kernels.some((k) => k.id === referenceKernelId)) fail(403, 'forbidden', 'Evaluation request is not permitted.')
      const inputs = adjudicationInputs.get(referenceKernelId) ?? []
      if (inputs.length < 2) fail(409, 'insufficient_raters', 'Evaluation request is invalid.')
      return {
        assignment_id: assignmentId,
        reference_kernel_id: referenceKernelId,
        inputs: structuredClone(inputs),
      }
    },
    async submitAdjudication(body: AdjudicationWireBody): Promise<IdResponse> {
      await mockLatency()
      requireEvaluator()
      const assignment = assignments.find((a) => a.assignment_id === body.assignment_id && a.status !== 'withdrawn' && a.kind === 'adjudication')
      if (!assignment) fail(403, 'forbidden', 'Evaluation request is not permitted.')
      if (!protocolApproved) fail(409, 'evaluation_protocol_not_approved', 'Evaluation request is invalid.')
      const kernels = getKernels(assignment)
      if (!kernels.some((k) => k.id === body.reference_kernel_id)) fail(403, 'forbidden', 'Evaluation request is not permitted.')
      const inputs = adjudicationInputs.get(body.reference_kernel_id) ?? []
      if (inputs.length < 2) fail(409, 'insufficient_raters', 'Evaluation request is invalid.')
      const expected = new Set(inputs.map((i) => i.submission_id))
      if (body.submission_ids.length !== expected.size || new Set(body.submission_ids).size !== expected.size || !body.submission_ids.every((id) => expected.has(id))) {
        fail(422, 'invalid_adjudication_inputs', 'Evaluation request is invalid.')
      }
      const id = newId()
      adjudications.push({ id, body: structuredClone(body) })
      return { id }
    },
  }
})()
