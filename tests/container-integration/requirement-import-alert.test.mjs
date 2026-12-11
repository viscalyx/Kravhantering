import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { parse, stringify } from 'yaml'

const containerEngine = process.env.KRAVHANTERING_PROMTOOL_ENGINE
const importPopulation = {
  environment: 'development',
  operation: 'import.library.execute',
  source: 'mcp',
}
const producer = { job: 'application', instance: 'worker-1' }

function labelSet(labels) {
  return `{${Object.entries(labels)
    .map(([key, value]) => `${key}="${value}"`)
    .join(',')}}`
}

function attempt(values, labels) {
  return {
    series: `kravhantering_write_attempts_total${labelSet({
      ...importPopulation,
      ...producer,
      response_outcome: 'technical_error',
      ...labels,
    })}`,
    values,
  }
}

function observation(values) {
  return {
    series: `kravhantering_write_observation_seconds${labelSet({
      environment: importPopulation.environment,
      ...producer,
    })}`,
    values,
  }
}

function sample(value, labels) {
  return { labels: labelSet({ ...importPopulation, ...labels }), value }
}

it.skipIf(!containerEngine)(
  'pages for sustained import impact with a stable identity and observed failure details',
  () => {
    const { groups } = parse(
      readFileSync(
        'dev/grafana/provisioning/alerting/requirement-import.yml',
        'utf8',
      ),
    )
    const [group] = groups
    const [rule] = group.rules
    const threshold = rule.data.find(
      query => query.refId === rule.condition,
    ).model
    const count = rule.data.find(query => query.refId === threshold.expression)
      .model.expr
    const context = rule.data.find(query => query.refId === 'B').model.expr
    const evaluator = threshold.conditions[0].evaluator
    expect(evaluator.type).toBe('gt')
    const [limit] = evaluator.params
    const alert = {
      alert: 'RequirementImportImpact',
      expr: `(${count}) > ${limit}`,
      for: rule.for,
      labels: rule.labels,
    }
    const specification = { operation: 'import.specification.execute' }
    const firing = [
      importPopulation,
      { ...importPopulation, ...specification },
    ].map(population => ({ exp_labels: { ...population, ...rule.labels } }))
    const checks = {
      rule_files: ['rules.yml'],
      evaluation_interval: group.interval,
      tests: [
        {
          name: 'the most frequent failure changes while two independent operations stay pending',
          interval: '1m',
          input_series: [
            observation('0+60x40'),
            attempt('10+0x19 12+0x20', {
              stage: 'validation',
              reason: 'import_lock_timeout',
            }),
            attempt('0+0x19 1+0x20', {
              instance: 'worker-2',
              stage: 'read',
              reason: 'operation_failed',
            }),
            attempt('0+0x22 3+0x17', {
              stage: 'write',
              reason: 'operation_failed',
            }),
            attempt('0+0x19 4+0x20', {
              ...specification,
              stage: 'receipt',
              reason: 'response_after_write',
            }),
          ],
          alert_rule_test: [
            { eval_time: '20m', alertname: alert.alert, exp_alerts: [] },
            { eval_time: '24m', alertname: alert.alert, exp_alerts: [] },
            { eval_time: '25m', alertname: alert.alert, exp_alerts: firing },
            { eval_time: '38m', alertname: alert.alert, exp_alerts: [] },
          ],
          promql_expr_test: [
            {
              expr: count,
              eval_time: '20m',
              exp_samples: [sample(3), sample(4, specification)],
            },
            {
              expr: context,
              eval_time: '20m',
              exp_samples: [
                sample(2, {
                  stage: 'validation',
                  reason: 'import_lock_timeout',
                }),
                sample(4, {
                  ...specification,
                  stage: 'receipt',
                  reason: 'response_after_write',
                }),
              ],
            },
            {
              expr: count,
              eval_time: '25m',
              exp_samples: [sample(6), sample(4, specification)],
            },
            {
              expr: context,
              eval_time: '25m',
              exp_samples: [
                sample(3, { stage: 'write', reason: 'operation_failed' }),
                sample(4, {
                  ...specification,
                  stage: 'receipt',
                  reason: 'response_after_write',
                }),
              ],
            },
            {
              expr: count,
              eval_time: '38m',
              exp_samples: [sample(0), sample(0, specification)],
            },
            { expr: context, eval_time: '38m', exp_samples: [] },
          ],
        },
        {
          name: 'normal outcomes and isolated failures for different entry points stay below the threshold',
          interval: '1m',
          input_series: [
            observation('0+60x30'),
            attempt('0+0x19 20+0x10', {
              response_outcome: 'success',
              reason: 'completed',
            }),
            attempt('0+0x19 8+0x10', {
              response_outcome: 'rejected',
              reason: 'import_quota_rejected',
            }),
            attempt('0+0x19 6+0x10', {
              response_outcome: 'rejected',
              reason: 'import_review_stale',
            }),
            attempt('0+0x19 1+0x10', {
              stage: 'write',
              reason: 'operation_failed',
            }),
            attempt('0+0x19 2+0x10', {
              source: 'rest',
              stage: 'write',
              reason: 'operation_failed',
            }),
          ],
          alert_rule_test: [
            { eval_time: '28m', alertname: alert.alert, exp_alerts: [] },
          ],
          promql_expr_test: [
            {
              expr: count,
              eval_time: '28m',
              exp_samples: [sample(1), sample(2, { source: 'rest' })],
            },
          ],
        },
        {
          name: 'stale receiver observations withhold the impact count',
          interval: '1m',
          input_series: [
            observation('0+60x19 1140+0x10'),
            attempt('0+0x19 4+0x10', {
              stage: 'write',
              reason: 'operation_failed',
            }),
          ],
          alert_rule_test: [
            { eval_time: '25m', alertname: alert.alert, exp_alerts: [] },
          ],
          promql_expr_test: [
            { expr: count, eval_time: '25m', exp_samples: [] },
          ],
        },
      ],
    }
    const prometheus = JSON.parse(
      readFileSync('containers/prometheus/image.lock.json', 'utf8'),
    )
    const fixtures = mkdtempSync(join(tmpdir(), 'krav-import-alert-'))
    try {
      writeFileSync(
        join(fixtures, 'rules.yml'),
        stringify({
          groups: [{ name: group.name, rules: [alert] }],
        }),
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
