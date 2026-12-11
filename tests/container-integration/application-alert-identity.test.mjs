import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { parse, stringify } from 'yaml'

const containerEngine = process.env.KRAVHANTERING_PROMTOOL_ENGINE
const environment = 'development'
const job = 'kravhantering'
const producer = { environment, job, instance: 'primary' }

function series(metric, values, dimensions = {}) {
  const labels = Object.entries({ ...producer, ...dimensions })
    .map(([key, value]) => `${key}="${value}"`)
    .join(',')
  return { series: `${metric}{${labels}}`, values }
}

const accessPath = { operation: 'rest' }
const report = { report_family: 'rfi_list', output_format: 'pdf' }
const profile = {
  control: 'profile_resolution',
  run_type: 'generate_without_images',
}

function accessFailure(values, stage, dimensions = {}) {
  return series('kravhantering_access_blocking_failures_total', values, {
    ...accessPath,
    stage,
    ...dimensions,
  })
}

function reportAttempt(values, stage, reason, dimensions = {}) {
  return series('kravhantering_report_attempts_total', values, {
    ...report,
    outcome: 'technical_error',
    stage,
    reason,
    ...dimensions,
  })
}

function profileObservation(values, instance, blocked = true) {
  return series('kravhantering_ai_control_last_completed_seconds', values, {
    ...profile,
    instance,
    outcome: blocked ? 'rejected' : 'success',
    result: blocked ? 'blocked' : 'available',
    active_profile_impact: blocked ? 'blocked' : 'none',
  })
}

const accessObservation = series(
  'kravhantering_access_observation_seconds',
  '0+1x2400',
)
const reportObservation = series(
  'kravhantering_report_telemetry_seconds',
  '0+1x2400',
  report,
)

it.skipIf(!containerEngine)(
  'keeps one alert for an affected population as failing stages and producers change',
  () => {
    const scenarios = [
      {
        filename: 'access',
        uid: 'access-blocking-technical-failures',
        receiver: 'application_on_call',
        population: accessPath,
        input: [
          accessObservation,
          accessFailure('0+0x1199 2+0x1200', 'permission'),
          accessFailure('0+0x1199 1+0x1200', 'session_validation'),
          accessFailure('0+0x1379 4+0x1020', 'configuration'),
          accessFailure('0+0x1199 2+0x1200', 'signing_keys', {
            operation: 'mcp_token',
          }),
        ],
        inactiveAt: ['24m', '39m'],
        activeAt: ['25m', '26m'],
      },
      {
        filename: 'generated-output',
        uid: 'generated-output-repeated-failures',
        receiver: 'application_on_call',
        population: report,
        input: [
          reportObservation,
          series('kravhantering_report_telemetry_seconds', '0+1x2400', {
            ...report,
            output_format: 'csv',
          }),
          reportAttempt('0+0x1199 2+0x1200', 'data', 'sql_lock_timeout'),
          reportAttempt(
            '0+0x1199 1+0x1200',
            'pdf_worker',
            'unexpected_failure',
          ),
          reportAttempt('0+0x1379 4+0x1020', 'transfer', 'transfer_failed'),
          reportAttempt('0+0x1199 2+0x1200', 'data', 'sql_lock_timeout', {
            output_format: 'csv',
          }),
          reportAttempt(
            '0+0x1199 5+0x1200',
            'admission',
            'quota_check_unavailable',
            { output_format: 'csv' },
          ),
        ],
        inactiveAt: ['24m', '39m'],
        activeAt: ['25m', '26m'],
      },
      {
        filename: 'generated-output',
        uid: 'generated-output-temporary-storage',
        receiver: 'operations',
        population: report,
        input: [
          reportObservation,
          reportAttempt(
            '0+0x1199 2+0x1200',
            'admission',
            'temporary_storage_unavailable',
          ),
          reportAttempt(
            '0+0x1379 4+0x1020',
            'generation',
            'temporary_storage_unavailable',
          ),
        ],
        inactiveAt: ['19m', '39m'],
        activeAt: ['20m', '24m'],
      },
      {
        filename: 'ai-controls',
        uid: 'ai-active-run-profile-blocked',
        population: profile,
        input: [
          profileObservation('0+1x1199 1200+0x1200', 'primary'),
          profileObservation('0+1x1199 1200+0x179 1380+0x1020', 'secondary'),
          profileObservation('_x1559 1560+0x840', 'tertiary', false),
        ],
        inactiveAt: ['26m', '40m'],
        activeAt: ['20m', '24m'],
      },
    ]
    const rules = []
    const tests = scenarios.map((scenario, index) => {
      const { groups } = parse(
        readFileSync(
          `dev/grafana/provisioning/alerting/${scenario.filename}.yml`,
          'utf8',
        ),
      )
      const rule = groups
        .flatMap(group => group.rules)
        .find(rule => rule.uid === scenario.uid)
      if (scenario.receiver)
        expect(rule.labels.receiver).toBe(scenario.receiver)
      const condition = rule.data.find(
        query => query.refId === rule.condition,
      ).model
      const evaluator = condition.conditions[0].evaluator
      expect(evaluator.type).toBe('gt')
      const query = rule.data.find(item => item.refId === condition.expression)
      const alert = `ApplicationAlertIdentity${index}`
      rules.push({
        name: alert,
        interval: groups[0].interval,
        rules: [
          {
            alert,
            expr: `(${query.model.expr}) > ${evaluator.params[0]}`,
            for: rule.for,
            labels: rule.labels,
          },
        ],
      })
      const labels = {
        environment,
        job,
        ...scenario.population,
        ...rule.labels,
      }
      return {
        name: scenario.uid,
        interval: '1s',
        input_series: scenario.input,
        alert_rule_test: [
          ...scenario.inactiveAt.map(eval_time => ({
            eval_time,
            alertname: alert,
            exp_alerts: [],
          })),
          ...scenario.activeAt.map(eval_time => ({
            eval_time,
            alertname: alert,
            exp_alerts: [{ exp_labels: labels }],
          })),
        ],
      }
    })
    const image = JSON.parse(
      readFileSync('containers/prometheus/image.lock.json', 'utf8'),
    )
    const fixtures = mkdtempSync(join(tmpdir(), 'krav-alert-identity-'))
    try {
      writeFileSync(join(fixtures, 'rules.yml'), stringify({ groups: rules }))
      writeFileSync(
        join(fixtures, 'test.yml'),
        stringify({
          rule_files: ['rules.yml'],
          evaluation_interval: '1m',
          tests,
        }),
      )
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
          `${image.image}:${image.tag}@${image.manifestDigest}`,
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
