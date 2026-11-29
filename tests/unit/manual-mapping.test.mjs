import { spawnSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import {
  playwrightScenarios,
  readManualCases,
  selectAreas,
  validateManualMapping,
} from '../../scripts/manual-mapping.mjs'

const repo = process.cwd()
const file = 'docs/manual-tests/prov.md'
const title = 'EX-01a: sparar'
const englishTitle = 'EX-02: läser det engelska svaret'
const register = '## Områden\n\n- [Prov](./prov.md)\n'
function reference(environment, title, purpose = 'Anteckningen sparas.') {
  return {
    runner: 'playwright',
    suite: 'integration',
    environment,
    spec: `tests/${environment}/flow.spec.cjs`,
    title,
    kind: 'overlap',
    coverage: 'partial',
    purpose,
  }
}
const swedish = reference('dev', `sv > ${title}`)
const english = reference('dev', `en > ${englishTitle}`)
const read = reference('prodlike', 'EX-04: läser', 'Anteckningen går att läsa.')
const api = {
  ...reference('mcp', 'EX-05: hämtar', 'Tjänsten visar rätt rad.'),
  kind: 'api',
}
const human = { kind: 'screen-reader', observation: 'Lyssna på radens namn.' }

function section(id, mapping) {
  const prose = [
    mapping.counterpart,
    ...(Array.isArray(mapping.evidence) ? mapping.evidence : []),
  ]
    .filter(Boolean)
    .map(
      ref =>
        `[Testfil](../../${ref.spec}) ”${ref.title ?? ref.caseId}”. ${ref.purpose}`,
    )
    .join('\n')
  return `<a id="${id.toLowerCase()}"></a>

### ${id}: prov

${prose}
${mapping.humanObservation?.observation ?? ''}

<!--
\`\`\`manual-mapping
${JSON.stringify({ reference: 'Testkonto', outcomes: ['Utfallet syns på raden.'], ...mapping })}
\`\`\`
-->`
}
const first = { counterpart: swedish, evidence: [english, read] }
const second = { counterpart: english, evidence: [swedish, api] }
const area = (one = first, two = second, three = { humanObservation: human }) =>
  [
    section('EX-01a', one),
    section('EX-02', two),
    section('EX-03', three),
    section('EX-04', { counterpart: read }),
    section('EX-05', {
      humanObservation: {
        kind: 'manual-check',
        observation: 'Jämför raden i klienten med den sparade anteckningen.',
      },
      evidence: [api],
    }),
  ].join('\n\n')

function listing(environment, groups) {
  const spec = name => ({
    file: 'flow.spec.cjs',
    title: name,
    tests: [{ projectName: '' }],
  })
  return playwrightScenarios(environment, {
    config: { rootDir: path.resolve('tests', environment) },
    suites: [
      {
        specs: [],
        suites: groups.map(([group, name]) => ({
          title: group,
          specs: [spec(name)],
        })),
      },
    ],
  })
}
const scenarios = [
  ...listing('dev', [
    ['sv', title],
    ['en', englishTitle],
  ]),
  ...listing('prodlike', [['', 'EX-04: läser']]),
  ...listing('mcp', [['', 'EX-05: hämtar']]),
]
function check(content, options = {}) {
  const cases = readManualCases([[file, content]])
  return validateManualMapping({ cases, register, ...options }, scenarios)
}
it('resolves unique scenario IDs, supporting evidence and a manual observation', () => {
  expect(check(area())).toEqual([])
})
it('keeps adjacent words separate when masking an inline comment', () => {
  const content = area().replace(
    human.observation,
    'Lyssna<!-- Intern kommentar -->på radens namn.',
  )
  expect(check(content)).toEqual([])
})
it('accepts the unextended counterpart from the area template', () => {
  const counterpart = {
    runner: 'playwright',
    suite: 'integration',
    spec: swedish.spec,
    caseId: 'EX-01a',
  }
  expect(check(area({ ...first, counterpart }))).toEqual([])
})
it('keeps a technical browser check separate from the user journey', () => {
  const technical = {
    ...swedish,
    suite: 'technical-browser',
    kind: 'technical',
    title: 'focus returns to the dialog',
  }
  const listed = [
    ...scenarios,
    { ...scenarios[0], suite: technical.suite, title: technical.title },
  ]
  function validate(evidence) {
    const cases = readManualCases([
      [file, area({ ...first, evidence: [evidence] })],
    ])
    return validateManualMapping({ cases, register }, listed)
  }
  expect(validate(technical)).toEqual([])
  expect(validate({ ...technical, kind: 'overlap' }).join('\n')).toMatch(
    /ogiltig typ/,
  )
})
it('scopes case evidence to named areas and rejects missing or unknown arguments', () => {
  const areas = new Set([file, 'next.md'])
  const selectedAreas = selectAreas(
    ['--area', file, '--area', 'next.md'],
    areas,
  )
  expect(selectedAreas).toEqual(areas)
  expect(check(area(), { selectedAreas })).toEqual([])
  expect(
    check(area(first, second, {}), { selectedAreas: new Set(['next.md']) }),
  ).toEqual([])
  expect(() => selectAreas(['--area', 'missing.md'], areas)).toThrow(
    /missing.md/,
  )
  expect(() => selectAreas(['--other', file], areas)).toThrow(/--other/)
})
it('ignores hidden headings and rejects anchors that lead to another case', () => {
  expect(
    check(
      `<!--\n### EX-04: hidden\n-->\n~~~md\n### EX-05: example\n~~~\n${area()}`,
    ),
  ).toEqual([])
  const misplaced = area().replace('<a id="ex-03"></a>', '')
  expect(check(`<a id="ex-03"></a>\n${misplaced}`).join('\n')).toMatch(
    /EX-03: saknar stabilt ankare/,
  )
})
it.each([
  [
    'stale reference',
    area({ ...first, counterpart: { ...swedish, title: 'fr' } }),
    /EX-01a: .*matchar 0/,
  ],
  [
    'missing reverse link',
    area({ humanObservation: human, evidence: [read] }),
    /EX-01a: saknar hänvisning/,
  ],
  [
    'foreign case',
    area(first, second, { counterpart: read }),
    /EX-03: ID saknas/,
  ],
  [
    'missing explanation',
    area(first, second, {}),
    /EX-03: ange ett motsvarande test eller en manuell förklaring/,
  ],
  [
    'technical evidence claiming a whole flow',
    area(first, {
      ...second,
      evidence: [swedish, { ...api, kind: 'technical', coverage: 'full' }],
    }),
    /EX-02: tekniskt underlag/,
  ],
  [
    'an API check as the primary functional scenario',
    area({ ...first, counterpart: { ...swedish, kind: 'api' } }),
    /EX-01a: ange ett användarflöde som motsvarande test/,
  ],
  [
    'both selectors',
    area({ ...first, counterpart: { ...swedish, caseId: 'EX-01a' } }),
    /EX-01a: ange testfil/,
  ],
  [
    'duplicate evidence',
    area({ ...first, evidence: [swedish, read] }),
    /EX-01a: dubbel koppling/,
  ],
  [
    'unreadable outcome',
    area().replace(read.purpose, ''),
    /EX-01a: hänvisning eller delresultat/,
  ],
  [
    'unknown environment',
    area({ ...first, counterpart: { ...swedish, environment: 'missing' } }),
    /EX-01a: ogiltig typ eller miljö/,
  ],
  [
    'lost anchor',
    area().replace('<a id="ex-03"></a>', ''),
    /EX-03: saknar stabilt ankare/,
  ],
  [
    'empty results',
    area({ ...first, outcomes: [] }),
    /EX-01a: ange förutsättningar/,
  ],
  [
    'hidden human observation',
    area().replace(human.observation, ''),
    /EX-03: beskriv den manuella observationen/,
  ],
  [
    'invalid evidence list',
    area({ ...first, evidence: {} }),
    /EX-01a: evidence måste vara en lista/,
  ],
])('rejects %s and identifies the affected case', (_name, content, message) => {
  expect(check(content).join('\n')).toMatch(message)
})
it('checks the area links in the index against the actual case files', () => {
  const errors = check(area(), {
    register: register.replace('./prov.md', './annat.md'),
  })
  expect(errors).toContain(
    'docs/manual-tests/prov.md: saknar länk i områdesregistret',
  )
  expect(errors).toContain(
    './annat.md: okänt eller upprepat område i registret',
  )
})
it('identifies invalid or repeated case declarations and missing metadata', () => {
  expect(() =>
    check(`${area()}\n${section('EX-03', { humanObservation: human })}`),
  ).toThrow(/EX-03: dubbelt/)
  expect(() => check(area().replace('### EX-01a:', '### FEL:'))).toThrow(
    /ogiltigt fall-ID FEL/,
  )
  expect(() => check(area().replace('manual-mapping', 'json'))).toThrow(
    /EX-01a: ange exakt ett/,
  )
  expect(() => check(area().replace('"reference"', 'bruten JSON'))).toThrow(
    /EX-01a: ogiltig metadata/,
  )
})
it('rejects the same active manual ID in two area files', () => {
  const anotherArea = 'docs/manual-tests/annat.md'
  const observation = section('EX-03', { humanObservation: human })
  expect(() =>
    readManualCases([
      [file, observation],
      [anotherArea, observation],
    ]),
  ).toThrow(`EX-03: dubbelt manuellt ID i ${anotherArea} och ${file}`)
})
it('rejects a lowercase anchor collision but accepts distinct suffixes', () => {
  const cases = id => section(id, { humanObservation: human })
  const areas = [
    [file, cases('EX-01a')],
    ['docs/manual-tests/annat.md', cases('EX-01b')],
  ]
  expect([...readManualCases(areas).keys()]).toEqual(['EX-01a', 'EX-01b'])
  expect(() =>
    readManualCases([
      ...areas,
      ['docs/manual-tests/tredje.md', cases('EX-01A')],
    ]),
  ).toThrow(/EX-01A.*ex-01a.*EX-01a/)
})
it('flags missing and unknown title IDs on discovered Playwright scenarios', () => {
  const cases = readManualCases([[file, area()]])
  const errors = validateManualMapping({ cases, register }, [
    ...scenarios,
    ...listing('dev', [
      ['', 'ingen koppling'],
      ['', 'EX-01a: ett annat flöde'],
      ['', 'EX-01a/EX-02: flera ID'],
      ['', 'EX-99: okänt fall'],
    ]),
  ])
  expect(errors.join('\n')).toMatch(/ingen koppling: saknar fall-ID/)
  expect(errors.join('\n')).toMatch(/okänt fall-ID EX-99/)
  expect(errors.join('\n')).toMatch(/EX-01a: flera integrationsscenarier/)
  expect(errors.join('\n')).toMatch(/EX-01a\/EX-02: flera ID: ogiltigt fall-ID/)
})
it('rejects duplicate Playwright IDs across environments outside the selected area', () => {
  const otherArea = 'docs/manual-tests/annat.md'
  const observation = section('EX-03', { humanObservation: human })
  const cases = readManualCases([
    [file, observation],
    [otherArea, area().replace(observation, '')],
  ])
  const errors = validateManualMapping(
    {
      cases,
      register: `${register}- [Annat](./annat.md)\n`,
      selectedAreas: new Set([file]),
    },
    [...scenarios, ...listing('prodlike', [['', 'EX-01a: annan handling']])],
  )
  expect(errors).toEqual([
    'EX-01a: flera integrationsscenarier: dev/tests/dev/flow.spec.cjs: sv > EX-01a: sparar och prodlike/tests/prodlike/flow.spec.cjs: EX-01a: annan handling',
  ])
})
it('accepts a stable ID as a selector for supporting integration evidence', () => {
  const byId = { ...read, caseId: 'EX-04' }
  delete byId.title
  expect(check(area({ ...first, evidence: [english, byId] }))).toEqual([])
})

it('detects a stale quoted title even when metadata selects the stable ID', () => {
  const byId = { ...swedish, caseId: 'EX-01a' }
  delete byId.title
  const current = area({ ...first, counterpart: byId })
  expect(check(current)).toEqual([])
  const outdated = current.replace('”EX-01a”', '”sv > EX-01a: gammalt namn”')
  expect(check(outdated).join('\n')).toMatch(/EX-01a: föråldrat scenarionamn/)
})

it('checks every quoted case against the scenarios mapped to the linked file', () => {
  const content = area(first, { ...second, evidence: [api] })
  const addCitation = name =>
    content.replace(
      '### EX-02: prov',
      `### EX-02: prov\n\n[Testfil](../../${english.spec}) ”${name}”.`,
    )
  expect(check(addCitation(english.title))).toEqual([])
  // This scenario exists in the linked file, but only the first case maps it.
  expect(check(addCitation(swedish.title)).join('\n')).toMatch(
    /EX-02: .*EX-01a/,
  )
  expect(check(addCitation('EX-99')).join('\n')).toMatch(/EX-02: .*EX-99/)
  const otherMapped = content.replace(
    '### EX-01a: prov',
    `### EX-01a: prov\n\n[Testfil](../../${english.spec}) ”EX-02”.`,
  )
  expect(check(otherMapped)).toEqual([])
  expect(
    check(
      content.replace(
        '### EX-02: prov',
        '### EX-02: prov\n\n[Se manualen](./prov.md#ex-01a) ”EX-01a”.',
      ),
    ),
  ).toEqual([])
})

let root
function write(name, content) {
  mkdirSync(path.dirname(path.join(root, name)), { recursive: true })
  writeFileSync(path.join(root, name), content)
}
function run(content) {
  write(file, content)
  return spawnSync(
    process.execPath,
    [path.join(repo, 'scripts/check-manual-mapping.mjs')],
    { cwd: root, encoding: 'utf8' },
  )
}
beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), 'manual-mapping-'))
  symlinkSync(
    path.join(repo, 'node_modules'),
    path.join(root, 'node_modules'),
    'dir',
  )
  write('docs/manual-tests/README.md', register)
  for (const [suite, suffix, definition] of [
    [
      'dev',
      '',
      'for (const language of ["sv","en"]) test.describe(language, () => test(language === "sv" ? "EX-01a: sparar" : "EX-02: läser det engelska svaret", () => {throw Error("must only list")}))',
    ],
    ['prodlike', '.prodlike', 'test("EX-04: läser", () => {})'],
    ['mcp', '.security-mcp', 'test("EX-05: hämtar", () => {})'],
  ]) {
    write(
      `playwright${suffix}.config.ts`,
      `export default {testDir:"./tests/${suite}"}`,
    )
    write(
      `tests/${suite}/flow.spec.cjs`,
      `const {test}=require('@playwright/test');\n${definition}`,
    )
  }
})
afterAll(() => rmSync(root, { recursive: true, force: true }))
it('lists three real configurations without running steps and exits nonzero for a duplicate scenario ID', () => {
  const ok = run(area())
  expect(ok.stderr).toBe('')
  expect(ok.status).toBe(0)
  expect(ok.stdout).toMatch(
    /dev: 2\nprodlike: 1\nmcp: 1\n5 fall, 4 Playwright-scenarier/,
  )
  write(
    'tests/dev/duplicate.spec.cjs',
    `const {test}=require('@playwright/test'); test('EX-01a: annan handling', () => {})`,
  )
  const bad = run(area())
  rmSync(path.join(root, 'tests/dev/duplicate.spec.cjs'))
  expect(bad.status).toBe(1)
  expect(bad.stderr).toMatch(/EX-01a: flera integrationsscenarier/)
}, 30000)
it('returns the environment and original discovery failure', () => {
  write('tests/mcp/broken.spec.cjs', 'throw Error("fel vid listning")')
  try {
    const result = run(area())
    expect(result.status).toBe(1)
    expect(result.stderr).toMatch(/mcp: listningen misslyckades/)
    expect(result.stderr).toContain('fel vid listning')
  } finally {
    rmSync(path.join(root, 'tests/mcp/broken.spec.cjs'))
  }
}, 30000)
