import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, it } from 'vitest'

it('reports variant failures by name after running the remaining variants', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'variant-failures-'))
  try {
    const fixture = path.resolve('tests/support/variant-page.ts')
    writeFileSync(path.join(root, 'playwright.config.ts'), 'export default {}')
    writeFileSync(
      path.join(root, 'variant.spec.ts'),
      `import { test, withVariantPage, withVariantStep } from ${JSON.stringify(fixture)}
      test('matrix', async () => {
        const browser = {
          newContext: async () => ({ newPage: async () => ({}), close: async () => {} }),
        }
        await withVariantPage(browser, 'first page', {}, async () => { throw Error('page failed') })
        await withVariantStep('second step', async () => { throw Error('step failed') })
        await withVariantStep('last step', async () => { console.log('last variant ran') })
      })
      test('step timeout', async () => {
        test.setTimeout(500)
        await withVariantStep('slow step', () => new Promise(() => {}))
        await withVariantStep('after timeout', async () => { console.log('after timeout ran') })
      })`,
    )
    const result = spawnSync(
      process.execPath,
      [
        path.resolve('node_modules/playwright/cli.js'),
        'test',
        '--reporter=json',
      ],
      { cwd: root, encoding: 'utf8' },
    )
    expect(result.status, result.stderr).toBe(1)
    const report = JSON.parse(result.stdout)
    const [run] = report.suites[0].specs[0].tests[0].results
    expect(run.stdout).toContainEqual({ text: 'last variant ran\n' })
    const messages = run.errors.map(error => error.message).join('\n')
    expect(messages).toMatch(/first page[^\n]*page failed/)
    expect(messages).toMatch(/second step[^\n]*step failed/)
    const [timed] = report.suites[0].specs[1].tests[0].results
    expect(timed.status).toBe('failed')
    expect(timed.stdout).toContainEqual({ text: 'after timeout ran\n' })
    expect(timed.errors[0].message).toContain('slow step')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}, 30_000)
