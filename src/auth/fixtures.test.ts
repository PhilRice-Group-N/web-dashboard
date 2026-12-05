import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const dir = join(__dirname, '__fixtures__', 'm1-identity')
const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as { contract_version: string; files: { path: string; sha256: string }[] }

describe('m1-identity contract fixtures', () => {
  it('pins contract m1-identity/0.3.0-proposed', () => {
    expect(manifest.contract_version).toBe('m1-identity/0.3.0-proposed')
  })

  // Guards against the copies drifting from documentation-and-architecture (or being reformatted).
  it.each(readdirSync(join(dir, 'fixtures')))('%s matches the manifest checksum', (name) => {
    const entry = manifest.files.find((f) => f.path === `fixtures/${name}`)
    expect(entry, `${name} is not listed in manifest.json`).toBeDefined()
    const sha = createHash('sha256')
      .update(readFileSync(join(dir, 'fixtures', name)))
      .digest('hex')
    expect(sha).toBe(entry!.sha256)
  })
})
