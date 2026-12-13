import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSession } from '@/auth/session'
import type { Role } from '@/auth/types'
import { cropMask } from '@/lib/rle'
import { ApiError } from './http'
import {
  ANNOTATION_VERSION,
  EVALUATOR_ASSIGNMENTS_QUERY_KEY,
  evaluationErrorMessage,
  isInsufficientRaters,
  isProtocolNotApproved,
  isSubmissionConflict,
  mock,
  type EvaluatorAssignment,
} from './evaluation'

const ME = '11111111-1111-4111-8111-111111111111'
const signIn = (role: Role) => useSession.getState().set({ status: 'active', user: { id: ME, displayName: 'Blind Evaluator', email: 'eval@example.com', role } })

const catchErr = async (p: Promise<unknown>) => {
  try {
    await p
  } catch (e) {
    return e as ApiError
  }
  throw new Error('expected the call to fail')
}

const ASSIGNMENT_ID = '22222222-2222-4222-8222-222222222222'
const PAIR_ID = '33333333-3333-4333-8333-333333333333'
const KERNEL_ID = '44444444-4444-4444-8444-444444444444'
const SUB_1 = '55555555-5555-4555-8555-555555555551'
const SUB_2 = '55555555-5555-4555-8555-555555555552'

describe('evaluation constants & error mapping', () => {
  it('exports the provisional annotation version and shared assignments query key', () => {
    expect(ANNOTATION_VERSION).toBe('dashboard-provisional-1')
    expect(EVALUATOR_ASSIGNMENTS_QUERY_KEY).toEqual(['evaluator-assignments'])
  })

  it('maps every backend evaluation error code to plain language', () => {
    const proto = new ApiError('Evaluation request is invalid.', 409, 'evaluation_protocol_not_approved')
    expect(isProtocolNotApproved(proto)).toBe(true)
    expect(evaluationErrorMessage(proto)).toBe("Evaluation isn't open yet; the protocol hasn't been approved.")

    const conflict = new ApiError('Evaluation request is invalid.', 409, 'submission_conflict')
    expect(isSubmissionConflict(conflict)).toBe(true)
    expect(evaluationErrorMessage(conflict)).toMatch(/already submitted/i)

    const raters = new ApiError('Evaluation request is invalid.', 409, 'insufficient_raters')
    expect(isInsufficientRaters(raters)).toBe(true)
    expect(evaluationErrorMessage(raters)).toMatch(/at least two primary ratings/i)

    expect(evaluationErrorMessage(new ApiError('x', 409, 'protocol_version_conflict'))).toMatch(/older evaluation protocol version/i)
    expect(evaluationErrorMessage(new ApiError('x', 409, 'adjudication_conflict'))).toMatch(/conflicted/i)
    expect(evaluationErrorMessage(new ApiError('x', 422, 'invalid_submission'))).toMatch(/could not be accepted/i)
    expect(evaluationErrorMessage(new ApiError('x', 422, 'invalid_adjudication_inputs'))).toMatch(/primary ratings.*changed/i)
    expect(evaluationErrorMessage(new ApiError('x', 422, 'invalid_mask'))).toMatch(/mask.*invalid/i)
    expect(evaluationErrorMessage(new ApiError('x', 403, 'forbidden'))).toMatch(/assigned evaluator/i)
    expect(evaluationErrorMessage(new ApiError('x', 0, 'network_error'))).toMatch(/can't reach/i)
    expect(evaluationErrorMessage(new ApiError('Odd server text.', 500, 'odd_code'))).toBe('Odd server text.')

    const v = new ApiError('Request validation failed.', 422, 'validation_error', 'req-1', {
      errors: [{ loc: ['query', 'after'], msg: 'Invalid pagination cursor.' }],
    })
    expect(evaluationErrorMessage(v)).toBe('Check your input: Invalid pagination cursor.')
    expect(evaluationErrorMessage(new ApiError('Request validation failed.', 422, 'validation_error'))).toBe('Check your input and try again.')
  })
})

describe('mock evaluation store (same rules as api-server)', () => {
  beforeEach(() => {
    mock.reset()
    signIn('evaluator')
  })

  it('requires the evaluator role; non-evaluators get 403 and signed-out gets 401', async () => {
    for (const role of ['admin', 'researcher', 'operator'] as Role[]) {
      signIn(role)
      expect(await catchErr(mock.listAssignments(null, 100))).toMatchObject({ status: 403, code: 'forbidden' })
    }
    useSession.getState().set({ status: 'signed_out', notice: null })
    expect(await catchErr(mock.listAssignments(null, 100))).toMatchObject({ status: 401, code: 'not_authenticated' })
  })

  it('lists open rating and adjudication assignments with cursor paging and validates query params', async () => {
    const all = await mock.listAssignments(null, 100)
    expect(all.items.map((a) => a.kind)).toEqual(['rating', 'adjudication'])
    expect(all.next_after).toBeNull()

    const p1 = await mock.listAssignments(null, 1)
    expect(p1.items).toHaveLength(1)
    expect(p1.next_after).not.toBeNull()

    const p2 = await mock.listAssignments(p1.next_after, 1)
    expect(p2.items).toHaveLength(1)
    expect(p2.next_after).toBeNull()
    expect([...p1.items, ...p2.items]).toEqual(all.items)

    expect(await catchErr(mock.listAssignments('not-a-cursor', 100))).toMatchObject({ status: 422, code: 'validation_error' })
    expect(await catchErr(mock.listAssignments(null, 0))).toMatchObject({ status: 422, code: 'validation_error' })
    expect(await catchErr(mock.listAssignments(null, 1001))).toMatchObject({ status: 422, code: 'validation_error' })
  })

  it('returns blinded tasks with valid COCO RLE masks decodable by cropMask and readable image blobs', async () => {
    const page = await mock.listAssignments(null, 100)
    const rating = page.items.find((a) => a.kind === 'rating')!
    const task = await mock.getBlindedTask(rating.pair_id)

    expect(task.ai_labels_hidden).toBe(true)
    expect(task.assignment_id).toBe(rating.assignment_id)
    expect(task.reference_kernels.length).toBeGreaterThan(0)
    for (const k of task.reference_kernels) {
      const [x1, y1, x2, y2] = k.bbox
      const cropped = cropMask(k.grain_mask_rle, { x1, y1, x2, y2 }, 1)
      expect(cropped.data.some((v) => v === 1)).toBe(true)
    }

    const rgb = await mock.getEvaluatorAsset(task.rgb_asset_url)
    expect(rgb).toBeInstanceOf(Blob)
    expect(rgb.size).toBeGreaterThan(0)
    expect(task.nir_asset_url).not.toBeNull()
    const nir = await mock.getEvaluatorAsset(task.nir_asset_url!)
    expect(nir.size).toBeGreaterThan(0)

    expect(await catchErr(mock.getBlindedTask(PAIR_ID))).toMatchObject({ status: 403, code: 'forbidden' })
    expect(await catchErr(mock.getEvaluatorAsset(`/v1/evaluator/assets/${rating.assignment_id}/other`))).toMatchObject({ status: 403, code: 'forbidden' })
  })

  it('rejects duplicate kernel submissions with 409 submission_conflict and removes the assignment once all kernels are submitted', async () => {
    const page = await mock.listAssignments(null, 100)
    const rating = page.items.find((a) => a.kind === 'rating')!
    const task = await mock.getBlindedTask(rating.pair_id)

    const first = task.reference_kernels[0]!
    const created = await mock.submitJudgment({
      assignment_id: rating.assignment_id,
      reference_kernel_id: first.id,
      judgment: 'chalky',
      chalk_mask_status: 'not_required',
      annotation_version: ANNOTATION_VERSION,
    })
    expect(created.id).toBeTruthy()

    // Duplicate submission of the same kernel returns 409 submission_conflict.
    const dup = await catchErr(
      mock.submitJudgment({
        assignment_id: rating.assignment_id,
        reference_kernel_id: first.id,
        judgment: 'not_chalky',
        chalk_mask_status: 'not_required',
        annotation_version: ANNOTATION_VERSION,
      }),
    )
    expect(dup).toMatchObject({ status: 409, code: 'submission_conflict' })

    // Still open while other kernels remain.
    expect((await mock.listAssignments(null, 100)).items.some((a) => a.assignment_id === rating.assignment_id)).toBe(true)

    // Submit the remaining kernels; assignment leaves the open list.
    for (const k of task.reference_kernels.slice(1)) {
      await mock.submitJudgment({
        assignment_id: rating.assignment_id,
        reference_kernel_id: k.id,
        judgment: 'cannot_judge',
        chalk_mask_status: 'cannot_judge',
        annotation_version: ANNOTATION_VERSION,
      })
    }
    const after = await mock.listAssignments(null, 100)
    expect(after.items.some((a) => a.assignment_id === rating.assignment_id)).toBe(false)
  })

  it('blocks writes with 409 evaluation_protocol_not_approved when protocol is unset while keeping reads working', async () => {
    mock.setProtocolApproved(false)
    const page = await mock.listAssignments(null, 100)
    const rating = page.items.find((a) => a.kind === 'rating')!
    const adj = page.items.find((a) => a.kind === 'adjudication')!

    const ratingTask = await mock.getBlindedTask(rating.pair_id)
    expect(ratingTask.reference_kernels.length).toBeGreaterThan(0)
    expect((await mock.getEvaluatorAsset(ratingTask.rgb_asset_url)).size).toBeGreaterThan(0)

    const subErr = await catchErr(
      mock.submitJudgment({
        assignment_id: rating.assignment_id,
        reference_kernel_id: ratingTask.reference_kernels[0]!.id,
        judgment: 'chalky',
        chalk_mask_status: 'not_required',
        annotation_version: ANNOTATION_VERSION,
      }),
    )
    expect(subErr).toMatchObject({ status: 409, code: 'evaluation_protocol_not_approved' })

    const adjBlinded = await mock.getBlindedTask(adj.pair_id)
    const adjTask = await mock.getAdjudicationTask(adj.assignment_id, adjBlinded.reference_kernels[0]!.id)
    expect(adjTask.inputs).toHaveLength(2)

    const adjErr = await catchErr(
      mock.submitAdjudication({
        assignment_id: adj.assignment_id,
        reference_kernel_id: adjTask.reference_kernel_id,
        submission_ids: adjTask.inputs.map((i) => i.submission_id),
        adjudicated_is_chalky: true,
      }),
    )
    expect(adjErr).toMatchObject({ status: 409, code: 'evaluation_protocol_not_approved' })
  })

  it('enforces adjudication input checks and insufficient_raters', async () => {
    const page = await mock.listAssignments(null, 100)
    const adj = page.items.find((a) => a.kind === 'adjudication')!
    const blinded = await mock.getBlindedTask(adj.pair_id)
    const k0 = blinded.reference_kernels[0]!

    const task = await mock.getAdjudicationTask(adj.assignment_id, k0.id)
    expect(task.inputs).toHaveLength(2)

    // Missing a submission_id fails with 422 invalid_adjudication_inputs.
    expect(
      await catchErr(
        mock.submitAdjudication({
          assignment_id: adj.assignment_id,
          reference_kernel_id: k0.id,
          submission_ids: [task.inputs[0]!.submission_id],
          adjudicated_is_chalky: true,
        }),
      ),
    ).toMatchObject({ status: 422, code: 'invalid_adjudication_inputs' })

    // Valid adjudication succeeds.
    const saved = await mock.submitAdjudication({
      assignment_id: adj.assignment_id,
      reference_kernel_id: k0.id,
      submission_ids: task.inputs.map((i) => i.submission_id),
      adjudicated_is_chalky: false,
      notes: 'Clear perimeter',
    })
    expect(saved.id).toBeTruthy()

    // Fewer than 2 primary raters returns 409 insufficient_raters.
    mock.setAdjudicationInputs(k0.id, [task.inputs[0]!])
    expect(await catchErr(mock.getAdjudicationTask(adj.assignment_id, k0.id))).toMatchObject({ status: 409, code: 'insufficient_raters' })
  })
})

describe('real api-server requests', () => {
  let api: typeof import('./evaluation')
  let http: typeof import('./http')
  let calls: { method: string; path: string; search: string; auth: string | null; body: unknown }[]
  let reply: { status: number; body: unknown; contentType?: string }

  beforeEach(async () => {
    vi.resetModules()
    vi.stubEnv('VITE_USE_MOCKS', 'false')
    http = await import('./http')
    http.setTokenProvider(() => 'eval-token')
    api = await import('./evaluation')
    calls = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        const u = new URL(url, 'http://x')
        const h = new Headers(init.headers)
        calls.push({
          method: init.method ?? 'GET',
          path: u.pathname,
          search: u.search,
          auth: h.get('Authorization'),
          body: init.body ? JSON.parse(String(init.body)) : undefined,
        })
        if (reply.contentType && reply.contentType !== 'application/json') {
          return new Response(reply.body as BodyInit, { status: reply.status, headers: { 'Content-Type': reply.contentType } })
        }
        return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { 'Content-Type': 'application/json' } })
      }),
    )
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('GET /v1/evaluator/assignments supports default and cursor-paged requests', async () => {
    const item: EvaluatorAssignment = { assignment_id: ASSIGNMENT_ID, pair_id: PAIR_ID, kind: 'rating', status: 'assigned' }
    reply = { status: 200, body: { items: [item], next_after: 'cur-2' } }
    expect(await api.listAssignments()).toEqual({ items: [item], next_after: 'cur-2' })

    reply = { status: 200, body: { items: [], next_after: null } }
    expect(await api.listAssignments('cur-2', 50)).toEqual({ items: [], next_after: null })

    expect(calls).toEqual([
      { method: 'GET', path: '/v1/evaluator/assignments', search: '', auth: 'Bearer eval-token', body: undefined },
      { method: 'GET', path: '/v1/evaluator/assignments', search: '?after=cur-2&limit=50', auth: 'Bearer eval-token', body: undefined },
    ])
  })

  it('GET /v1/evaluator/tasks/{pair_id}/blinded', async () => {
    const task = {
      assignment_id: ASSIGNMENT_ID,
      evaluator_code: 'E1',
      image_pair_id: PAIR_ID,
      ai_labels_hidden: true,
      rgb_asset_url: `/v1/evaluator/assets/${ASSIGNMENT_ID}/rgb`,
      nir_asset_url: null,
      reference_kernels: [{ id: KERNEL_ID, index: 1, bbox: [0, 0, 10, 10], grain_mask_rle: { size: [10, 10], counts: '0' } }],
    }
    reply = { status: 200, body: task }
    expect(await api.getBlindedTask(PAIR_ID)).toEqual(task)
    expect(calls).toEqual([{ method: 'GET', path: `/v1/evaluator/tasks/${PAIR_ID}/blinded`, search: '', auth: 'Bearer eval-token', body: undefined }])
  })

  it('GET /v1/evaluator/assets/{assignment_id}/{rgb|nir} sends bearer auth and returns a Blob', async () => {
    reply = { status: 200, body: new Uint8Array([137, 80, 78, 71]), contentType: 'image/png' }
    const rgb = await api.getEvaluatorAsset(`/v1/evaluator/assets/${ASSIGNMENT_ID}/rgb`)
    expect(rgb).toBeInstanceOf(Blob)
    expect(rgb.size).toBe(4)

    const nir = await api.getEvaluatorAsset(`/v1/evaluator/assets/${ASSIGNMENT_ID}/nir`)
    expect(nir).toBeInstanceOf(Blob)

    expect(calls).toEqual([
      { method: 'GET', path: `/v1/evaluator/assets/${ASSIGNMENT_ID}/rgb`, search: '', auth: 'Bearer eval-token', body: undefined },
      { method: 'GET', path: `/v1/evaluator/assets/${ASSIGNMENT_ID}/nir`, search: '', auth: 'Bearer eval-token', body: undefined },
    ])
  })

  it.each([
    ['chalky', 'not_required'],
    ['not_chalky', 'not_required'],
    ['cannot_judge', 'cannot_judge'],
  ] as const)('POST /v1/evaluator/submissions for %s sends only contract fields (chalk_mask_status=%s, no RLE masks)', async (judgment, expectedStatus) => {
    reply = { status: 201, body: { id: SUB_1 } }
    const res = await api.submitJudgment({ assignment_id: ASSIGNMENT_ID, reference_kernel_id: KERNEL_ID, judgment })
    expect(res).toEqual({ id: SUB_1 })
    expect(calls).toHaveLength(1)
    expect(calls[0]!.method).toBe('POST')
    expect(calls[0]!.path).toBe('/v1/evaluator/submissions')
    const sent = calls[0]!.body as Record<string, unknown>
    expect(sent).toEqual({
      assignment_id: ASSIGNMENT_ID,
      reference_kernel_id: KERNEL_ID,
      judgment,
      chalk_mask_status: expectedStatus,
      annotation_version: api.ANNOTATION_VERSION,
    })
    expect('chalk_mask_rle' in sent).toBe(false)
    expect('grain_mask_rle' in sent).toBe(false)
  })

  it('GET /v1/evaluator/adjudications/{assignment_id}/{reference_kernel_id}', async () => {
    const adj = {
      assignment_id: ASSIGNMENT_ID,
      reference_kernel_id: KERNEL_ID,
      inputs: [
        { submission_id: SUB_1, judgment: 'chalky', chalk_mask_status: 'not_required', chalk_mask_rle: null },
        { submission_id: SUB_2, judgment: 'not_chalky', chalk_mask_status: 'not_required', chalk_mask_rle: null },
      ],
    }
    reply = { status: 200, body: adj }
    expect(await api.getAdjudicationTask(ASSIGNMENT_ID, KERNEL_ID)).toEqual(adj)
    expect(calls).toEqual([{ method: 'GET', path: `/v1/evaluator/adjudications/${ASSIGNMENT_ID}/${KERNEL_ID}`, search: '', auth: 'Bearer eval-token', body: undefined }])
  })

  it('POST /v1/evaluator/adjudications sends only contract fields, omitting blank notes and never sending reference_chalk_rle', async () => {
    reply = { status: 201, body: { id: '66666666-6666-4666-8666-666666666666' } }
    await api.submitAdjudication({
      assignment_id: ASSIGNMENT_ID,
      reference_kernel_id: KERNEL_ID,
      submission_ids: [SUB_1, SUB_2],
      adjudicated_is_chalky: true,
      notes: '   ',
    })
    const firstBody = calls[0]!.body as Record<string, unknown>
    expect(firstBody).toEqual({
      assignment_id: ASSIGNMENT_ID,
      reference_kernel_id: KERNEL_ID,
      submission_ids: [SUB_1, SUB_2],
      adjudicated_is_chalky: true,
    })
    expect('notes' in firstBody).toBe(false)
    expect('reference_chalk_rle' in firstBody).toBe(false)

    await api.submitAdjudication({
      assignment_id: ASSIGNMENT_ID,
      reference_kernel_id: KERNEL_ID,
      submission_ids: [SUB_1, SUB_2],
      adjudicated_is_chalky: false,
      notes: '  Borderline, under half  ',
    })
    const secondBody = calls[1]!.body as Record<string, unknown>
    expect(secondBody).toEqual({
      assignment_id: ASSIGNMENT_ID,
      reference_kernel_id: KERNEL_ID,
      submission_ids: [SUB_1, SUB_2],
      adjudicated_is_chalky: false,
      notes: 'Borderline, under half',
    })
    expect('reference_chalk_rle' in secondBody).toBe(false)
    expect(calls[0]!.path).toBe('/v1/evaluator/adjudications')
    expect(calls[0]!.method).toBe('POST')
  })

  it.each([
    [409, 'evaluation_protocol_not_approved', /protocol hasn't been approved/i],
    [409, 'protocol_version_conflict', /older evaluation protocol version/i],
    [409, 'submission_conflict', /already submitted/i],
    [409, 'adjudication_conflict', /conflicted/i],
    [409, 'insufficient_raters', /at least two primary ratings/i],
    [422, 'invalid_submission', /could not be accepted/i],
    [422, 'invalid_adjudication_inputs', /primary ratings.*changed/i],
    [403, 'forbidden', /assigned evaluator/i],
  ])('a %i %s envelope becomes an ApiError with a plain-language message', async (status, code, pattern) => {
    reply = { status, body: { error: code, message: 'Server text.', request_id: 'req-eval-1', details: {} } }
    const e = await catchErr(api.submitJudgment({ assignment_id: ASSIGNMENT_ID, reference_kernel_id: KERNEL_ID, judgment: 'chalky' }))
    expect(e.name).toBe('ApiError')
    expect(e).toMatchObject({ status, code, requestId: 'req-eval-1' })
    expect(api.evaluationErrorMessage(e)).toMatch(pattern)
    if (code === 'evaluation_protocol_not_approved') expect(api.isProtocolNotApproved(e)).toBe(true)
    if (code === 'submission_conflict') expect(api.isSubmissionConflict(e)).toBe(true)
    if (code === 'insufficient_raters') expect(api.isInsufficientRaters(e)).toBe(true)
  })
})
