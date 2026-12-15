import { execFileSync } from 'node:child_process'
import { it } from 'vitest'
import { stringify } from 'yaml'
import prometheus from '../../containers/prometheus/image.lock.json'
import operations from '../../dev/grafana/provisioning/dashboards/kravhantering-csp-collector.json'
import security from '../../dev/grafana/restricted-security/kravhantering-csp-security.json'

const containerEngine = process.env.KRAVHANTERING_PROMTOOL_ENGINE ?? ''
const environment = 'development'
const job = 'kravhantering'
const outcomes = ['no_content', 'rejected', 'technical_error'] as const
const idle = '0+0x18'
const fresh = '0+60x18'
const late = '_ _ _ _ 0+0x14'

type InputSeries = { series: string; values: string }
type Sample = { labels: string; value: number }
type Checks = {
  name: string
  input: InputSeries[]
  counts?: [number, number, number]
  share?: number
}

function labels(fields: Record<string, string>): string {
  return (
    '{' +
    Object.entries(fields)
      .map(([key, value]) => `${key}="${value}"`)
      .join(',') +
    '}'
  )
}

function application(
  instance: string,
  {
    counters = [idle, idle, idle],
    configurationTimestamp = fresh,
    service = job,
  }: {
    counters?: [string, string, string]
    configurationTimestamp?: string
    service?: string
  } = {},
): InputSeries[] {
  const source = { job: service, instance, environment }
  return [
    ...outcomes.map((outcome, index) => ({
      series:
        'kravhantering_csp_collector_attempts_total' +
        labels({ ...source, outcome }),
      values: counters[index],
    })),
    {
      series:
        'kravhantering_csp_collector_last_configuration_timestamp' +
        labels(source),
      values: configurationTimestamp,
    },
  ]
}

function query(
  dashboard: typeof operations | typeof security,
  panelId: number,
): string {
  const panel = dashboard.panels.find(({ id }) => id === panelId)
  if (!panel) throw new Error(`Missing dashboard panel ${panelId}`)
  return panel.targets[0].expr
    .replaceAll('$environment', environment)
    .replaceAll('$service', job)
}

it.skipIf(!containerEngine)(
  'shows idle collector outcomes only when the selected window is observed',
  () => {
    const known = application('blue', {
      counters: ['0+0x3 2+0x14', '0+0x10 1+0x7', '0+0x10 1+0x7'],
    })
    const cases: Checks[] = [
      {
        name: 'idle without recent attempts',
        input: application('blue'),
        counts: [0, 0, 0],
      },
      {
        name: 'quiet after earlier requests',
        input: application('blue', {
          counters: ['8+0x18', '2+0x18', '1+0x18'],
        }),
        counts: [0, 0, 0],
      },
      {
        name: 'counts a request first exported just after the window opens',
        input: known,
        counts: [2, 1, 1],
        share: 0.25,
      },
      {
        name: 'non-technical requests give a known zero error share',
        input: application('blue', { counters: [idle, '0+0x10 2+0x7', idle] }),
        counts: [0, 2, 0],
        share: 0,
      },
      { name: 'no application evidence', input: [] },
      {
        name: 'a continuously exported stale configuration gauge',
        input: application('blue', { configurationTimestamp: '120+0x18' }),
      },
      {
        name: 'stale counters despite a current configuration observation',
        input: application('blue', {
          counters: ['0+0x14', '0+0x14', '0+0x14'],
        }),
      },
      {
        name: 'configuration observation alone',
        input: application('blue', { counters: ['_', '_', '_'] }),
      },
      {
        name: 'one initialized outcome is missing',
        input: application('blue', { counters: [idle, idle, '_'] }),
      },
      {
        name: 'only the end of the window is observed',
        input: application('blue', {
          counters: [late, late, late],
        }),
      },
      {
        name: 'different instances cannot supply opposite ends of a window',
        input: [
          ...application('blue', {
            counters: ['0+0x9', '0+0x9', '0+0x9'],
            configurationTimestamp: '0+60x9',
          }),
          ...application('green', {
            counters: [late, late, late],
          }),
        ],
      },
      {
        name: 'a partial instance makes the environment aggregate unknown',
        input: [
          ...known,
          ...application('green', { counters: [idle, idle, '_'] }),
        ],
      },
      {
        name: 'complete sibling instances contribute to counts and shares',
        input: [
          ...known,
          ...application('green', { counters: [idle, '0+0x10 4+0x7', idle] }),
        ],
        counts: [2, 5, 1],
        share: 0.125,
      },
      {
        name: 'a partial instance of an unselected service is excluded',
        input: [
          ...known,
          ...application('green', {
            counters: [idle, idle, '_'],
            service: 'other',
          }),
        ],
        counts: [2, 1, 1],
        share: 0.25,
      },
    ]
    const countQuery = query(operations, 5)
    const shareQuery = query(operations, 6)
    const expressions = (
      expr: string,
      exp_samples: Sample[],
    ): { expr: string; eval_time: string; exp_samples: Sample[] } => ({
      expr,
      eval_time: '18m',
      exp_samples,
    })
    const tests = cases.map(({ name, input, counts, share }) => ({
      name,
      interval: '1m',
      input_series: input,
      promql_expr_test: [
        expressions(
          countQuery,
          counts?.map((value, index) => ({
            labels: labels({ environment, outcome: outcomes[index] }),
            value,
          })) ?? [],
        ),
        expressions(
          shareQuery,
          share === undefined
            ? []
            : [{ labels: labels({ environment }), value: share }],
        ),
      ],
    }))
    tests.push({
      name: 'idle application does not establish edge or protected report delivery',
      interval: '1m',
      input_series: [
        ...application('blue'),
        {
          series:
            'kravhantering_csp_edge_requests_15m' +
            labels({
              job,
              instance: 'edge',
              environment,
              outcome: 'no_content',
            }),
          values: idle,
        },
        {
          series:
            'kravhantering_csp_security_reports_15m' +
            labels({ job, instance: 'security', environment }),
          values: idle,
        },
      ],
      promql_expr_test: [
        expressions(query(operations, 3), []),
        expressions(query(operations, 4), []),
        expressions(query(security, 1), []),
      ],
    })
    execFileSync(
      containerEngine,
      [
        'run',
        '--rm',
        '--interactive',
        '--network=none',
        '--entrypoint=/bin/promtool',
        `${prometheus.image}:${prometheus.tag}@${prometheus.manifestDigest}`,
        'test',
        'rules',
        '/dev/stdin',
      ],
      {
        input: stringify({ evaluation_interval: '1m', tests }),
        timeout: 45_000,
      },
    )
  },
  50_000,
)
