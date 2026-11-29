import path from 'node:path'

const idPattern = /^[A-Z][A-Z0-9]*-\d+[a-zA-Z]?$/
const idsInTitle = /\b[A-Z][A-Z0-9]*-\d+[a-zA-Z]?\b/g
const hiddenMapping = /^<!--\n```manual-mapping\n([\s\S]*?)\n```\n-->$/gm
const text = value => typeof value === 'string' && value.trim().length > 0
const normalized = value => value.replace(/\s+/g, ' ').trim()
const visible = source => source.replace(/<!--[\s\S]*?-->/g, '')

export function playwrightScenarios(environment, report) {
  const scenarios = []
  function visit(group, parents) {
    for (const spec of group.specs) {
      const file = path
        .relative('.', path.resolve(report.config.rootDir, spec.file))
        .split(path.sep)
        .join('/')
      for (const test of spec.tests) {
        scenarios.push({
          suite: 'integration',
          environment,
          file,
          title: spec.title,
          qualified: [test.projectName, ...parents, spec.title]
            .filter(Boolean)
            .join(' > '),
        })
      }
    }
    for (const child of group.suites ?? [])
      visit(child, [...parents, child.title])
  }
  for (const group of report.suites) visit(group, [])
  return scenarios
}

export function readManualCases(areas) {
  const cases = new Map()
  for (const [file, source] of areas) {
    const sections = source.replace(/\r\n/g, '\n')
    // Preserve offsets so each heading can be paired with its original metadata.
    const rendered = sections.replace(
      /<!--[\s\S]*?-->|^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[ \t]*$/gm,
      block => block.replace(/[^\n]/g, ' '),
    )
    const headings = [...rendered.matchAll(/^### (\S+): (.+)$/gm)]
    for (const [i, heading] of headings.entries()) {
      const id = heading[1]
      if (!idPattern.test(id)) throw Error(`${file}: ogiltigt fall-ID ${id}`)
      if (cases.has(id))
        throw Error(
          `${id}: dubbelt manuellt ID i ${file} och ${cases.get(id).file}`,
        )
      const section = sections.slice(heading.index, headings[i + 1]?.index)
      const blocks = [...section.matchAll(hiddenMapping)]
      if (blocks.length !== 1)
        throw Error(`${id}: ange exakt ett dolt manual-mapping-block`)
      try {
        const mapping = JSON.parse(blocks[0][1])
        if (!mapping || Array.isArray(mapping) || typeof mapping !== 'object')
          throw Error('objekt krävs')
        cases.set(id, {
          file,
          mapping,
          prose: normalized(visible(section)),
          hasAnchor: rendered
            .slice(0, heading.index)
            .trimEnd()
            .endsWith(`<a id="${id.toLowerCase()}"></a>`),
        })
      } catch (error) {
        throw Error(`${id}: ogiltig metadata: ${error.message}`)
      }
    }
  }
  return cases
}

function checkRegister(cases, register, catalog, errors) {
  const retired = new Map()
  const history =
    visible(register)
      .split(/^## Ersatta ID[ \t]*$/m)[1]
      ?.split(/^## /m)[0] ?? ''
  for (const row of history.split('\n').filter(line => line.startsWith('- '))) {
    const [old, next] = row.slice(2).split(' → ')
    if (!idPattern.test(old) || !next) {
      errors.push(`Ogiltig ID-historik: ${row}`)
      continue
    }
    if (retired.has(old) || cases.has(old))
      errors.push(`${old}: ersatt ID används igen`)
    retired.set(old, next.split(', '))
  }
  function successors(id, seen = new Set()) {
    if (cases.has(id)) return [id]
    if (seen.has(id) || !retired.has(id)) {
      errors.push(`${id}: okänd efterföljare eller cirkel i ID-historiken`)
      return []
    }
    return retired
      .get(id)
      .flatMap(next => successors(next, new Set([...seen, id])))
  }
  for (const id of retired.keys()) successors(id)
  const indexed = new Set()
  for (const match of visible(catalog).matchAll(
    /^\[([A-Z][A-Z0-9]*-\d+[a-zA-Z]?): .+?\]\(([^)]+)\)$/gm,
  )) {
    const [, id, target] = match
    const destinations = successors(id).map(next => {
      const file = cases.get(next).file
      return `${path.posix.relative('docs/governance', file)}#${next.toLowerCase()}`
    })
    if (!destinations.includes(target))
      errors.push(`${id}: fel mål i fallregistret: ${target}`)
    indexed.add(id)
  }
  for (const [id, entry] of cases) {
    if (!indexed.has(id) || !entry.hasAnchor)
      errors.push(`${id}: saknar registerlänk eller stabilt ankare`)
  }
}

function checkReference(id, entry, ref, scenarios, errors) {
  if (
    !ref ||
    !text(ref.purpose) ||
    !text(ref.spec) ||
    text(ref.title) === text(ref.caseId)
  ) {
    errors.push(`${id}: ange testfil, delresultat och en scenarioväljare`)
    return
  }
  const pw = ref.runner === 'playwright'
  const validSuite = pw
    ? ref.suite === 'integration' &&
      ['dev', 'prodlike', 'mcp'].includes(ref.environment)
    : ref.runner === 'vitest' && ['unit', 'sql-integration'].includes(ref.suite)
  if (!validSuite || !['overlap', 'technical', 'api'].includes(ref.kind)) {
    errors.push(`${id}: ogiltig typ eller miljö för ${ref.spec}`)
    return
  }
  if ((ref.kind !== 'overlap' || !pw) && ref.coverage === 'full')
    errors.push(
      `${id}: tekniskt underlag kan bara styrka ett delresultat: ${ref.title}`,
    )
  if (pw && !['partial', 'full'].includes(ref.coverage))
    errors.push(`${id}: ange täckning för ${ref.title}`)
  const selector = ref.title ?? ref.caseId
  const matches = scenarios.filter(
    test =>
      test.suite === ref.suite &&
      test.environment === ref.environment &&
      test.file === ref.spec &&
      (ref.title
        ? test.qualified === selector || test.title === selector
        : test.ids.has(selector)),
  )
  if (matches.length !== 1) {
    errors.push(
      `${id}: ${ref.environment ?? ref.suite}/${ref.spec}: ${selector} matchar ${matches.length} scenarier`,
    )
    return
  }
  const [test] = matches
  const link = path.posix.relative(path.posix.dirname(entry.file), ref.spec)
  if (
    !entry.prose.includes(`](${link})`) ||
    !entry.prose.includes(selector) ||
    !entry.prose.includes(normalized(ref.purpose))
  ) {
    errors.push(
      `${id}: hänvisning eller delresultat saknas i visad text för ${selector}`,
    )
  }
  if (pw && !test.ids.has(id))
    errors.push(`${id}: ID saknas i scenariot ${test.qualified}`)
  if (test.linked.has(id))
    errors.push(`${id}: dubbel koppling till ${test.qualified}`)
  test.linked.add(id)
}

export function validateManualMapping(
  { cases, register, catalog, selectedAreas },
  discovered,
) {
  const errors = []
  checkRegister(cases, register, catalog, errors)
  const scenarios = discovered.map(test => ({
    ...test,
    ids: new Set(test.title.match(idsInTitle)),
    linked: new Set(),
  }))
  for (const [id, entry] of cases) {
    if (selectedAreas?.size && !selectedAreas.has(entry.file)) continue
    const {
      counterpart,
      humanObservation,
      evidence = [],
      reference,
      outcomes,
    } = entry.mapping
    if (
      !text(reference) ||
      !Array.isArray(outcomes) ||
      !outcomes.length ||
      !outcomes.every(text)
    ) {
      errors.push(`${id}: ange förutsättningar och observerbara resultat`)
    }
    if (Boolean(counterpart) === Boolean(humanObservation))
      errors.push(
        `${id}: ange ett motsvarande test eller en manuell förklaring`,
      )
    if (
      humanObservation &&
      (!text(humanObservation.kind) ||
        !text(humanObservation.observation) ||
        !entry.prose.includes(normalized(humanObservation.observation)))
    ) {
      errors.push(
        `${id}: beskriv den manuella observationen i den visade texten`,
      )
    }
    if (!Array.isArray(evidence)) {
      errors.push(`${id}: evidence måste vara en lista`)
      continue
    }
    if (counterpart) checkReference(id, entry, counterpart, scenarios, errors)
    for (const ref of evidence)
      checkReference(id, entry, ref, scenarios, errors)
  }
  for (const test of scenarios.filter(test => test.suite === 'integration')) {
    const label = `${test.environment}/${test.file}: ${test.qualified}`
    if (!test.ids.size) errors.push(`${label}: saknar fall-ID`)
    for (const id of test.ids) {
      if (!cases.has(id)) errors.push(`${label}: okänt fall-ID ${id}`)
      else if (
        (!selectedAreas?.size || selectedAreas.has(cases.get(id).file)) &&
        !test.linked.has(id)
      )
        errors.push(`${id}: saknar hänvisning till ${label}`)
    }
  }
  return errors
}

export function selectAreas(args, areas) {
  const selected = new Set()
  for (let i = 0; i < args.length; i += 2) {
    const file = args[i + 1]
    if (args[i] !== '--area' || !areas.has(file))
      throw Error(
        `Ange --area med en befintlig områdesfil: ${args.slice(i, i + 2).join(' ')}`,
      )
    selected.add(file)
  }
  return selected
}

export function vitestScenarios(suite, tests) {
  return tests.map(test => ({
    suite,
    file: path.relative('.', test.file).split(path.sep).join('/'),
    qualified: test.name,
    title: test.name.split(' > ').at(-1),
  }))
}
