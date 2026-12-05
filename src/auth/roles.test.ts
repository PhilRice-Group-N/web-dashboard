import { describe, expect, it } from 'vitest'
import { canAccess, homeFor, PAGE_ACCESS } from './roles'
import { ROLES } from './types'

describe('role access', () => {
  it('evaluators are blinded: no results, scans, devices or analytics', () => {
    for (const page of ['/results', '/scans', '/devices', '/analytics', '/test-grading', '/suggestions'] as const) expect(canAccess('evaluator', page)).toBe(false)
    expect(canAccess('evaluator', '/tasks')).toBe(true)
  })

  it('every role can open its home page and profile', () => {
    for (const role of ROLES) {
      expect(canAccess(role, homeFor(role))).toBe(true)
      expect(canAccess(role, '/profile')).toBe(true)
    }
  })

  it('only known roles appear in the access map', () => {
    for (const roles of Object.values(PAGE_ACCESS)) for (const r of roles) expect(ROLES).toContain(r)
  })
})
