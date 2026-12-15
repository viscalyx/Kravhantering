// @vitest-environment node
import { execFileSync } from 'node:child_process'
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

describe('devcontainer environment setup', () => {
  let directory

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true })
  })

  it.each([
    { parentExists: false, elevatedExists: false },
    { parentExists: true, elevatedExists: false },
    { parentExists: false, elevatedExists: true },
    { parentExists: true, elevatedExists: true },
  ])(
    'fills missing files with parent=$parentExists and elevated=$elevatedExists',
    ({ parentExists, elevatedExists }) => {
      directory = mkdtempSync(join(tmpdir(), 'devcontainer env-'))
      const elevatedDirectory = join(directory, 'elevated')
      mkdirSync(elevatedDirectory)
      const initializer = join(directory, 'initialize-env.sh')
      copyFileSync(
        new URL('../../.devcontainer/initialize-env.sh', import.meta.url),
        initializer,
      )
      const parentFile = join(directory, '.env')
      const elevatedFile = join(elevatedDirectory, '.env')
      const defaults = 'NODE_ENV=development\n'
      const parentOverride = 'NODE_ENV=parent-override\n'
      const elevatedOverride = 'NODE_ENV=elevated-override\n'
      writeFileSync(join(directory, '.env.example'), defaults)
      if (parentExists) writeFileSync(parentFile, parentOverride)
      if (elevatedExists) writeFileSync(elevatedFile, elevatedOverride)

      execFileSync('sh', [initializer])

      const expectedParent = parentExists ? parentOverride : defaults
      expect(readFileSync(parentFile, 'utf8')).toBe(expectedParent)
      expect(readFileSync(elevatedFile, 'utf8')).toBe(
        elevatedExists ? elevatedOverride : expectedParent,
      )
    },
  )
})
