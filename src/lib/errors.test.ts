import { describe, expect, it } from 'vitest'
import { ApiError } from '@/api/http'
import { describeError, shouldRetry } from './errors'

describe('describeError', () => {
  it('explains an unreachable server and offers retry', () => {
    const i = describeError(new ApiError('x', 0, 'network_error'))
    expect(i.title).toMatch(/can’t reach/i)
    expect(i.retryable).toBe(true)
  })

  it('does not offer retry for 403 and names what was blocked', () => {
    const i = describeError(new ApiError('This action is not permitted.', 403, 'forbidden'), 'devices')
    expect(i.title).toMatch(/access/i)
    expect(i.body).toContain('devices')
    expect(i.retryable).toBe(false)
  })

  it('treats 404 as not found without retry', () => {
    const i = describeError(new ApiError('Scan not found.', 404, 'not_found'), 'this scan')
    expect(i).toMatchObject({ title: 'Not found', retryable: false })
  })

  it('shows the server message for validation errors', () => {
    const i = describeError(new ApiError('Add at least one complete RGB + NIR image pair.', 422, 'validation_error'))
    expect(i.body).toBe('Add at least one complete RGB + NIR image pair.')
    expect(i.retryable).toBe(false)
  })

  it('offers retry for 503 and keeps the request id', () => {
    const i = describeError(new ApiError('Database unavailable', 503, 'database_unavailable', 'req-123'))
    expect(i).toMatchObject({ retryable: true, requestId: 'req-123' })
  })

  it('handles plain errors and non-errors', () => {
    expect(describeError(new Error('boom'), 'results')).toMatchObject({ title: 'Couldn’t load results', body: 'boom', retryable: true })
    expect(describeError('weird').body).toMatch(/something went wrong/i)
  })
})

describe('shouldRetry', () => {
  it('retries network and server errors once', () => {
    expect(shouldRetry(0, new ApiError('x', 0))).toBe(true)
    expect(shouldRetry(0, new ApiError('x', 503))).toBe(true)
    expect(shouldRetry(1, new ApiError('x', 503))).toBe(false)
  })
  it('never retries 4xx', () => {
    for (const s of [400, 401, 403, 404, 422]) expect(shouldRetry(0, new ApiError('x', s))).toBe(false)
  })
})
