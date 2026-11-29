import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const idPattern = /^[A-Z][A-Z0-9]*-\d+[a-zA-Z]?$/
const idsInTitle = /\b[A-Z][A-Z0-9]*-\d+[a-zA-Z]?\b/g
const hiddenMapping = /^<!--\n```manual-mapping\n([\s\S]*?)\n```\n-->$/gm
const text = value => typeof value === 'string' && value.trim().length > 0
const normalized = value => value.replace(/\s+/g, ' ').trim()
// Keep a separator so removing a comment cannot join the surrounding text.
const visible = source => source.replace(/<!--[\s\S]*?-->/g, ' ')

export function playwrightScenarios(
  environment,
  report,
  suite = 'integration',
) {
  const scenarios = []
  function visit(group, parents) {
    for (const spec of group.specs) {
      const file = path
        .relative('.', path.resolve(report.config.rootDir, spec.file))
        .split(path.sep)
        .join('/')
      for (const test of spec.tests) {
        scenarios.push({
          suite,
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

export function loadManualAreas() {
  const directory = 'docs/manual-tests'
  const areas = new Map()
  for (const name of readdirSync(directory)) {
    if (
      name.endsWith('.md') &&
      !['README.md', 'forberedelser.md'].includes(name)
    ) {
      const file = path.posix.join(directory, name)
      areas.set(file, readFileSync(file, 'utf8'))
    }
  }
  return areas
}

export function readManualCases(areas) {
  const cases = new Map()
  const anchors = new Map()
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
      const anchor = id.toLowerCase()
      if (anchors.has(anchor))
        throw Error(
          `${id}: ankaret ${anchor} används också av ${anchors.get(anchor)}`,
        )
      anchors.set(anchor, id)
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
            .endsWith(`<a id="${anchor}"></a>`),
        })
      } catch (error) {
        throw Error(`${id}: ogiltig metadata: ${error.message}`)
      }
    }
  }
  return cases
}

function checkRegister(cases, register, errors) {
  const areas = new Set()
  for (const [id, entry] of cases) {
    areas.add(entry.file)
    if (!entry.hasAnchor) errors.push(`${id}: saknar stabilt ankare`)
  }
  const areaList =
    visible(register)
      .split(/^## Områden[ \t]*$/m)[1]
      ?.split(/^## /m)[0] ?? ''
  for (const [, target] of areaList.matchAll(/^- \[[^\]]+\]\(([^)]+)\)/gm)) {
    const file = path.posix.join('docs/manual-tests', target)
    if (!areas.delete(file))
      errors.push(`${target}: okänt eller upprepat område i registret`)
  }
  for (const file of areas)
    errors.push(`${file}: saknar länk i områdesregistret`)
}

function checkReference(id, entry, ref, scenarios, errors, primary = false) {
  if (
    !ref ||
    ((!primary || ref.purpose !== undefined) && !text(ref.purpose)) ||
    !text(ref.spec) ||
    text(ref.title) === text(ref.caseId)
  ) {
    errors.push(`${id}: ange testfil, delresultat och en scenarioväljare`)
    return
  }
  const suite = ref.suite ?? 'integration'
  const kind = ref.kind ?? (primary ? 'overlap' : undefined)
  const implicitRunner = ref.runner === undefined && ref.suite === undefined
  const technicalBrowser = suite === 'technical-browser'
  if (
    (!implicitRunner && (ref.runner !== 'playwright' || !ref.suite)) ||
    (!technicalBrowser && suite !== 'integration') ||
    (technicalBrowser && kind !== 'technical') ||
    (ref.environment !== undefined &&
      !['dev', 'prodlike', 'mcp'].includes(ref.environment)) ||
    !['overlap', 'technical', 'api'].includes(kind)
  ) {
    errors.push(`${id}: ogiltig typ eller miljö för ${ref.spec}`)
    return
  }
  const selector = ref.title ?? ref.caseId
  if (primary && (kind !== 'overlap' || technicalBrowser))
    errors.push(
      `${id}: ange ett användarflöde som motsvarande test och lägg tekniska kontroller under ytterligare underlag: ${selector}`,
    )
  if ((kind !== 'overlap' || technicalBrowser) && ref.coverage === 'full')
    errors.push(
      `${id}: tekniskt underlag kan bara styrka ett delresultat: ${selector}`,
    )
  if (ref.coverage !== undefined && !['partial', 'full'].includes(ref.coverage))
    errors.push(`${id}: ange täckning för ${selector}`)
  const matches = scenarios.filter(
    test =>
      test.suite === suite &&
      (ref.environment === undefined || test.environment === ref.environment) &&
      test.file === ref.spec &&
      (ref.title
        ? test.qualified === selector || test.title === selector
        : test.id === selector),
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
    (ref.purpose !== undefined &&
      !entry.prose.includes(normalized(ref.purpose)))
  ) {
    errors.push(
      `${id}: hänvisning eller delresultat saknas i visad text för ${selector}`,
    )
  }
  if (primary && test.id !== id)
    errors.push(`${id}: ID saknas i scenariot ${test.qualified}`)
  if (test.linked.has(id))
    errors.push(`${id}: dubbel koppling till ${test.qualified}`)
  test.linked.add(id)
  return test
}

function checkQuotedCases(id, entry, mapped, errors) {
  for (const [, link, name] of entry.prose.matchAll(
    /\]\(([^)]+)\)\s*”([^”]+)”/g,
  )) {
    const citedId = name.split(' > ').at(-1).split(':', 1)[0]
    if (!idPattern.test(citedId)) continue
    const file = path.posix.join(path.posix.dirname(entry.file), link)
    if (!file.startsWith('tests/')) continue
    const current = mapped.filter(
      test => test?.file === file && test.id === citedId,
    )
    if (!current.length)
      errors.push(`${id}: citerat fall ${citedId} saknar koppling till ${file}`)
    else if (
      name !== citedId &&
      !current.some(test => name === test.title || name === test.qualified)
    )
      errors.push(`${id}: föråldrat scenarionamn ”${name}” för ${citedId}`)
  }
}

export function validateManualMapping(
  { cases, register, selectedAreas },
  discovered,
) {
  const errors = []
  checkRegister(cases, register, errors)
  const scenarios = discovered.map(test => ({
    ...test,
    id: test.title.split(':', 1)[0],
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
    const mapped = []
    if (counterpart)
      mapped.push(
        checkReference(id, entry, counterpart, scenarios, errors, true),
      )
    for (const ref of evidence)
      mapped.push(checkReference(id, entry, ref, scenarios, errors))
    checkQuotedCases(id, entry, mapped, errors)
  }
  const owners = new Map()
  for (const test of scenarios.filter(test => test.suite === 'integration')) {
    const label = `${test.environment}/${test.file}: ${test.qualified}`
    const ids = test.title.match(idsInTitle) ?? []
    if (!ids.length) {
      errors.push(`${label}: saknar fall-ID`)
      continue
    }
    if (
      ids.length !== 1 ||
      ids[0] !== test.id ||
      !test.title.startsWith(`${test.id}: `)
    ) {
      errors.push(`${label}: ogiltigt fall-ID; ange ett enda ID först i titeln`)
      continue
    }
    const previous = owners.get(test.id)
    if (previous)
      errors.push(
        `${test.id}: flera integrationsscenarier: ${previous} och ${label}`,
      )
    owners.set(test.id, label)
    const owner = cases.get(test.id)
    if (!owner) errors.push(`${label}: okänt fall-ID ${test.id}`)
    else if (
      (!selectedAreas?.size || selectedAreas.has(owner.file)) &&
      !test.linked.has(test.id)
    )
      errors.push(`${test.id}: saknar hänvisning till ${label}`)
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
