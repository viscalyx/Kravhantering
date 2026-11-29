import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import {
  loadManualAreas,
  playwrightScenarios,
  readManualCases,
  selectAreas,
  validateManualMapping,
} from './manual-mapping.mjs'

const resolve = createRequire(import.meta.url).resolve
const configs = {
  dev: 'playwright.config.ts',
  prodlike: 'playwright.prodlike.config.ts',
  mcp: 'playwright.security-mcp.config.ts',
}
const read = file => readFileSync(file, 'utf8')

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
  const areas = loadManualAreas()
  const cases = readManualCases(areas)
  const selectedAreas = selectAreas(process.argv.slice(2), areas)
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
  const checked = [...cases.values()].filter(
    entry => !selectedAreas.size || selectedAreas.has(entry.file),
  )
  const integrationCount = scenarios.length
  if (
    checked.some(
      ({ mapping }) =>
        Array.isArray(mapping.evidence) &&
        mapping.evidence.some(ref => ref?.suite === 'technical-browser'),
    )
  ) {
    const report = list('technical-browser', resolve('@playwright/test/cli'), [
      'test',
      '--list',
      '--reporter=json',
      '--config',
      'playwright.technical-browser.config.ts',
    ])
    scenarios.push(...playwrightScenarios('dev', report, 'technical-browser'))
  }
  const errors = validateManualMapping(
    {
      cases,
      selectedAreas,
      register: read('docs/manual-tests/README.md'),
    },
    scenarios,
  )
  if (errors.length) throw Error(errors.join('\n'))
  console.log(
    `${checked.length} fall, ${integrationCount} Playwright-scenarier.`,
  )
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
