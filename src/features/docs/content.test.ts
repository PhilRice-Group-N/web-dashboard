import { describe, expect, it } from 'vitest'
import { CHALKY_THRESHOLD } from '@/lib/chalkiness'
import { DOCS, SECTIONS } from './content'

describe('docs content', () => {
  it('has unique slugs', () => {
    const slugs = DOCS.map((d) => d.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
  })

  it('has unique heading ids on each page', () => {
    for (const d of DOCS) {
      const ids = d.blocks.flatMap((b) => (b.t === 'h2' ? [b.id] : []))
      expect(new Set(ids).size, d.slug).toBe(ids.length)
    }
  })

  it('links only to pages that exist', () => {
    const slugs = new Set(DOCS.map((d) => d.slug))
    for (const d of DOCS) for (const b of d.blocks) if (b.t === 'links') for (const l of b.items) expect(slugs.has(l.to), `${d.slug} → ${l.to}`).toBe(true)
  })

  it('puts every page in a known section and every section has pages', () => {
    for (const s of SECTIONS)
      expect(
        DOCS.some((d) => d.section === s),
        s,
      ).toBe(true)
    // Pages are listed section by section, so the pager follows the sidebar order.
    const order = DOCS.map((d) => SECTIONS.indexOf(d.section))
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })

  it('starts with the introduction', () => {
    expect(DOCS[0]!.slug).toBe('introduction')
  })

  it('states the chalky cut-off from the code', () => {
    const page = DOCS.find((d) => d.slug === 'chalkiness')!
    const text = JSON.stringify(page.blocks)
    expect(text).toContain(`R_chalk ≥ ${CHALKY_THRESHOLD.toFixed(2)}`)
  })
})
