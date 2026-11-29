import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import {
  playwrightScenarios,
  readManualCases,
  selectAreas,
  validateManualMapping,
  vitestScenarios,
} from './manual-mapping.mjs'

const resolve = createRequire(import.meta.url).resolve
const configs = {
  dev: 'playwright.config.ts',
  prodlike: 'playwright.prodlike.config.ts',
  mcp: 'playwright.security-mcp.config.ts',
}
const read = file => readFileSync(file, 'utf8')
const directory = 'docs/manual-tests'

function list(environment, cli, args) {
  const run = spawnSync(process.execPath, [cli, ...args], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  })
  try {
    if (run.error) throw run.error
    const result = JSON.parse(run.stdout)
    if (run.status !== 0 || result.errors?.length) {
      throw Error(
        result.errors?.map(error => error.message).join('\n') ||
          `exit ${run.status}`,
      )
    }
    return result
  } catch (error) {
    throw Error(
      `${environment}: listningen misslyckades: ${[error.message, run.stderr?.trim()].filter(Boolean).join('\n')}`,
    )
  }
}

try {
  const areas = readdirSync(directory)
    .filter(
      name =>
        name.endsWith('.md') &&
        !['README.md', 'forberedelser.md'].includes(name),
    )
    .map(name => {
      const file = path.posix.join(directory, name)
      return [file, read(file)]
    })
  const cases = readManualCases(areas)
  const selectedAreas = selectAreas(process.argv.slice(2), new Map(areas))
  const scenarios = Object.entries(configs).flatMap(([environment, config]) => {
    const report = list(environment, resolve('@playwright/test/cli'), [
      'test',
      '--list',
      '--reporter=json',
      '--config',
      config,
    ])
    const items = playwrightScenarios(environment, report)
    if (!items.length) throw Error(`${environment}: inga scenarier listades`)
    console.log(`${environment}: ${items.length}`)
    return items
  })
  const playwrightCount = scenarios.length
  const checked = [...cases.values()].filter(
    entry => !selectedAreas.size || selectedAreas.has(entry.file),
  )
  const supporting = checked.flatMap(({ mapping }) =>
    Array.isArray(mapping.evidence) ? mapping.evidence : [],
  )
  for (const suite of ['unit', 'sql-integration']) {
    const files = [
      ...new Set(
        supporting
          .filter(ref => ref?.runner === 'vitest' && ref.suite === suite)
          .map(ref => ref.spec),
      ),
    ]
    if (!files.length) continue
    const config =
      suite === 'unit'
        ? 'vitest.config.mts'
        : 'vitest.sql-integration.config.mts'
    const tests = list(
      suite,
      path.join(path.dirname(resolve('vitest/package.json')), 'vitest.mjs'),
      ['list', '--staticParse', '--json', '--config', config, ...files],
    )
    scenarios.push(...vitestScenarios(suite, tests))
  }
  const errors = validateManualMapping(
    {
      cases,
      selectedAreas,
      register: read(path.join(directory, 'README.md')),
      catalog: read('docs/governance/manuella-testfall.md'),
    },
    scenarios,
  )
  if (errors.length) throw Error(errors.join('\n'))
  console.log(
    `${checked.length} fall, ${playwrightCount} Playwright-scenarier.`,
  )
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
