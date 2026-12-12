/** "NSIC Rc 222 · Tubigan 18", or just the NSIC code when the cultivar has no common name. */
export function cultivarLabel(c: { nsic_code: string; common_name: string | null } | null | undefined, empty = '—'): string {
  if (!c) return empty
  return c.common_name ? `${c.nsic_code} · ${c.common_name}` : c.nsic_code
}
