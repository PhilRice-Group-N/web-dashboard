import { afterEach, describe, expect, it, vi } from 'vitest'
import { sha256Fallback, sha256Hex } from './sha256'

const enc = (s: string) => new TextEncoder().encode(s)

describe('sha256Hex and pure-JS fallback', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('matches standard FIPS 180-4 and api-server#70 manifest test vectors', async () => {
    const vectors: [string, string][] = [
      ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
      ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
      ['abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq', '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'],
      // Exact bytes from PhilRice-Group-N/api-server#70 section 1
      ['{"source":"dashboard-local-test","note":"demo integration upload, not research data"}', '3b0065a41b862db84a63358822b85348e790d63c8d15e52153df637041a97d51'],
    ]

    for (const [text, expected] of vectors) {
      const bytes = enc(text)
      expect(sha256Fallback(bytes)).toBe(expected)
      expect(await sha256Hex(bytes)).toBe(expected)
      expect(await sha256Hex(new Blob([bytes]))).toBe(expected)
    }
  })

  it('matches crypto.subtle across block boundaries, UTF-8 and binary inputs', async () => {
    const cases = [
      new Uint8Array(55).fill(0x61),
      new Uint8Array(56).fill(0x62),
      new Uint8Array(64).fill(0x63),
      new Uint8Array(129).map((_, i) => (i * 37 + 13) & 0xff),
      enc('NSIC Rc 222 — chalkiness ≥ 0.50 🌾'),
    ]

    for (const bytes of cases) {
      const subtleDigest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((x) => x.toString(16).padStart(2, '0')).join('')
      expect(sha256Fallback(bytes)).toBe(subtleDigest)
      expect(await sha256Hex(bytes)).toBe(subtleDigest)
    }
  })

  it('falls back to pure-JS SHA-256 when crypto.subtle is unavailable (plain-http LAN)', async () => {
    const payload = enc('{"source":"web-dashboard","note":"test grading upload, not research data"}')
    const expected = await sha256Hex(payload)

    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) })
    expect(await sha256Hex(payload)).toBe(expected)
    expect(await sha256Hex(new Blob([payload]))).toBe(expected)
  })
})
