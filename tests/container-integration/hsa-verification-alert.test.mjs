import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { parse, stringify } from 'yaml'

const containerEngine = process.env.KRAVHANTERING_PROMTOOL_ENGINE
const service = { environment: 'development', job: 'application' }
const external = 'external_lookup'
const local = 'local_verification'
const onCall = { severity: 'page', team: 'application_on_call' }
const operations = { severity: 'warning', team: 'operations' }

const fresh = '0+60x36'
const stale = '0+60x19 1140+0x16'
const one = '0+0x19 1+0x16'
const two = '0+0x19 2+0x16'
const four = '0+0x19 4+0x16'

function metric(name, values, labels) {
  const dimensions = { ...service, instance: 'worker-1', ...labels }
  const labelSet = Object.entries(dimensions)
    .map(([key, value]) => `${key}="${value}"`)
    .join(',')
  return { series: `kravhantering_hsa_${name}{${labelSet}}`, values }
}

function observation(values = fresh, labels) {
  return metric('observation_seconds', values, labels)
}

function attempt(outcome, values, operation = local) {
  return metric('attempts_total', values, { operation, outcome })
}

function lookupDuration({
  outcome = 'not_found',
  fast = false,
  count = four,
  producer,
} = {}) {
  const labels = { operation: external, outcome, ...producer }
  return [
    metric('duration_started_seconds', '_x19 1200+0x16', labels),
    metric('duration_milliseconds_count', count, labels),
    ...[
      ['500', fast ? count : '0+0x36'],
      ['1000', fast ? count : '0+0x36'],
      ['2000', count],
      ['+Inf', count],
    ].map(([le, values]) =>
      metric('duration_milliseconds_bucket', values, { ...labels, le }),
    ),
  ]
}

function promRule(group, uid, alert) {
  const rule = group.rules.find(candidate => candidate.uid === uid)
  const threshold = rule.data.find(
    query => query.refId === rule.condition,
  ).model
  const { params, type } = threshold.conditions[0].evaluator
  expect(type).toBe('gt')
  const query = rule.data.find(
    candidate => candidate.refId === threshold.expression,
  )
  return {
    alert,
    expr: `(${query.model.expr}) > ${params[0]}`,
    for: rule.for,
    labels: rule.labels,
  }
}

function alertAt(rule, minute, operation, route) {
  return {
    eval_time: `${minute}m`,
    alertname: rule.alert,
    exp_alerts: operation
      ? [
          {
            exp_labels: {
              ...service,
              operation,
              area: 'hsa_verification',
              ...route,
            },
          },
        ]
      : [],
  }
}

it.skipIf(!containerEngine)(
  'evaluates the provisioned HSA verification alerts with Prometheus',
  () => {
    const { groups } = parse(
      readFileSync(
        'dev/grafana/provisioning/alerting/hsa-verification.yml',
        'utf8',
      ),
    )
    const [group] = groups
    const impact = promRule(group, 'hsa-verification-user-impact', 'HsaImpact')
    const quota = promRule(
      group,
      'hsa-quota-coordination',
      'HsaQuotaCoordination',
    )
    const checks = {
      rule_files: ['rules.yml'],
      evaluation_interval: group.interval,
      tests: [
        {
          name: 'slow no-match lookups page without a technical failure counter',
          interval: '1m',
          input_series: [observation(), ...lookupDuration()],
          alert_rule_test: [
            alertAt(impact, 24),
            alertAt(impact, 25, external, onCall),
            alertAt(impact, 36),
          ],
        },
        ...['local_read_error', 'configuration_error'].map(outcome => ({
          name: `${outcome} pages without any external lookup`,
          interval: '1m',
          input_series: [observation(), attempt(outcome, four)],
          alert_rule_test: [
            alertAt(impact, 24),
            alertAt(impact, 25, local, onCall),
            alertAt(impact, 36),
          ],
        })),
        {
          name: 'fast responses do not mask repeated external technical failures',
          interval: '1m',
          input_series: [
            observation(),
            ...lookupDuration({ fast: true }),
            attempt('timeout', one, external),
            attempt('authentication_error', one, external),
            attempt('technical_error', one, external),
          ],
          alert_rule_test: [alertAt(impact, 25, external, onCall)],
        },
        {
          name: 'hits and no-match responses share the external latency population',
          interval: '1m',
          input_series: [
            observation(),
            ...lookupDuration({ count: two }),
            ...lookupDuration({ outcome: 'hit', count: one, fast: true }),
          ],
          alert_rule_test: [alertAt(impact, 25, external, onCall)],
        },
        {
          name: 'fast no-matches and ordinary quota rejections stay quiet',
          interval: '1m',
          input_series: [
            observation(),
            ...lookupDuration({ fast: true }),
            attempt('not_found', four, external),
            attempt('quota_rejected', four),
          ],
          alert_rule_test: [alertAt(impact, 25), alertAt(quota, 25)],
        },
        {
          name: 'slow lookups in different services and environments cannot fill the minimum sample',
          interval: '1m',
          input_series: [
            observation(),
            observation(fresh, { job: 'other-application' }),
            observation(fresh, { environment: 'test' }),
            ...lookupDuration({ count: two }),
            ...lookupDuration({
              count: two,
              producer: { job: 'other-application' },
            }),
            ...lookupDuration({
              count: two,
              producer: { environment: 'test' },
            }),
          ],
          alert_rule_test: [alertAt(impact, 25)],
        },
        {
          name: 'a different service or environment cannot supply missing receiver freshness',
          interval: '1m',
          input_series: [
            observation(stale),
            observation(fresh, { job: 'other-application' }),
            observation(fresh, { environment: 'test' }),
            ...lookupDuration(),
            attempt('local_read_error', four),
          ],
          alert_rule_test: [alertAt(impact, 25)],
        },
        {
          name: 'one quota coordination failure warns operations on the first evaluation',
          interval: '1m',
          input_series: [
            observation(),
            attempt('quota_coordination_error', one),
          ],
          alert_rule_test: [
            alertAt(quota, 19),
            alertAt(quota, 20, local, operations),
            alertAt(quota, 25),
            alertAt(impact, 25),
          ],
        },
      ],
    }
    const prometheus = JSON.parse(
      readFileSync('containers/prometheus/image.lock.json', 'utf8'),
    )
    const fixtures = mkdtempSync(join(tmpdir(), 'krav-hsa-alert-'))
    try {
      writeFileSync(
        join(fixtures, 'rules.yml'),
        stringify({ groups: [{ name: group.name, rules: [quota, impact] }] }),
      )
      writeFileSync(join(fixtures, 'test.yml'), stringify(checks))
      execFileSync(
        containerEngine,
        [
          'run',
          '--rm',
          '--network=none',
          '--user=0',
          '--volume',
          `${fixtures}:/fixtures:ro`,
          '--entrypoint=/bin/promtool',
          `${prometheus.image}:${prometheus.tag}@${prometheus.manifestDigest}`,
          'test',
          'rules',
          '/fixtures/test.yml',
        ],
        { timeout: 45_000 },
      )
    } finally {
      rmSync(fixtures, { recursive: true, force: true })
    }
  },
  50_000,
)
