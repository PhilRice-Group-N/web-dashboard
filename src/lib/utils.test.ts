import { describe, expect, it } from 'vitest'
import { isSafeRedirect, toCsv } from './utils'

describe('isSafeRedirect', () => {
  it.each(['/results', '/scans/abc?x=1', '/'])('accepts same-site path %s', (p) => expect(isSafeRedirect(p)).toBe(true))
  it.each(['//evil.example', '/\\evil.example', 'https://evil.example', 'results', '', null, undefined])('rejects %s', (p) => expect(isSafeRedirect(p)).toBe(false))
})

describe('toCsv', () => {
  it('keeps text that starts with = + - @ from running as a spreadsheet formula', () => {
    const csv = toCsv([{ a: '=HYPERLINK("http://x","y")', b: '+1', c: '-cmd', d: '@SUM(A1)', e: 'Jasmine' }])
    expect(csv.split('\n')[1]).toBe(`"'=HYPERLINK(""http://x"",""y"")",'+1,'-cmd,'@SUM(A1),Jasmine`)
  })
  it('leaves numbers, including negatives, as numbers', () => {
    expect(toCsv([{ n: -0.5, m: 12, z: null }]).split('\n')[1]).toBe('-0.5,12,')
  })
})
