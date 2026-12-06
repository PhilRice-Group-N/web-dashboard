import { describe, expect, it } from 'vitest'
import { isSafeRedirect } from './utils'

describe('isSafeRedirect', () => {
  it.each(['/results', '/scans/abc?x=1', '/'])('accepts same-site path %s', (p) => expect(isSafeRedirect(p)).toBe(true))
  it.each(['//evil.example', '/\\evil.example', 'https://evil.example', 'results', '', null, undefined])('rejects %s', (p) => expect(isSafeRedirect(p)).toBe(false))
})
