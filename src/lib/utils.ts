import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** True for a same-site path like `/results`; rejects `//host` and `/\host`, which browsers treat as other sites. */
export const isSafeRedirect = (path: string | null | undefined): path is string => !!path && path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\')

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const dateTime = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const dateOnly = new Intl.DateTimeFormat('en-US', { month: 'numeric', day: 'numeric', year: 'numeric' })
const dayMonth = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short' })

export const fmtDateTime = (iso: string) => dateTime.format(new Date(iso))
export const fmtDate = (iso: string) => dateOnly.format(new Date(iso))
export const fmtDayMonth = (iso: string) => dayMonth.format(new Date(iso))
export const fmtFull = (iso: string) => new Date(iso).toLocaleString('en-US')
export const fmtPct = (n: number, digits = 2) => `${n.toFixed(digits)}%`

export function timeAgo(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`
  const d = Math.round(h / 24)
  return `${d} day${d === 1 ? '' : 's'} ago`
}

export const shortId = (id: string, n = 8) => `${id.slice(0, n)}…`

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')
}

export function downloadFile(filename: string, content: string, type = 'text/csv') {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function toCsv(rows: Record<string, unknown>[]) {
  if (!rows.length) return ''
  const headers = Object.keys(rows[0]!)
  const esc = (v: unknown) => {
    let s = v == null ? '' : String(v)
    // Spreadsheet apps run text cells starting with = + - @ (or tab / CR) as formulas. Prefix a quote so
    // names like "=HYPERLINK(...)" stay text. Numbers are left alone so negative values stay numeric.
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\n')
}
