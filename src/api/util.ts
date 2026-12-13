/** Shared helpers for the api-server modules (users, capture, runs). */
import { sleep } from '@/lib/utils'

/** Device id on scans from `dataset_replay` sessions (uploads have no physical capture device). */
export const REPLAY_DEVICE_ID = 'dataset-replay'

/** Cursor-paged list response used by every api-server list route. */
export interface Page<T> {
  items: T[]
  /** Opaque cursor for the next page, or null on the last page. */
  next_after: string | null
}

/** Query string from the defined, non-empty values: `?a=1&b=x` (or ''). */
export function qs(o: Record<string, string | number | boolean | undefined | null>): string {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v))
  const s = p.toString()
  return s ? `?${s}` : ''
}

/** Demo-mode helpers: simulated latency and opaque cursors over an in-memory list. */
export const mockLatency = () => sleep(150 + Math.random() * 200)

const encode = (i: number) => btoa(`mock|${i}`)
const decode = (c?: string | null) => (c ? Number(atob(c).split('|')[1]) || 0 : 0)

export function mockPage<T>(rows: T[], after: string | null | undefined, limit: number): Page<T> {
  const start = decode(after)
  const items = rows.slice(start, start + limit)
  return { items: structuredClone(items), next_after: start + limit < rows.length ? encode(start + limit) : null }
}

/** Random UUID v4. `crypto.randomUUID` only exists on https/localhost, so fall back for LAN testing over http. */
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6]! & 0x0f) | 0x40
  b[8] = (b[8]! & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
