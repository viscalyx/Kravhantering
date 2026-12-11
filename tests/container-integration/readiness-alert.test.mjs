import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { it } from 'vitest'
import { parse, stringify } from 'yaml'

const containerEngine = process.env.KRAVHANTERING_PROMTOOL_ENGINE
const pool = { environment: 'development', readiness_pool: 'pool' }
const monitor = {
  ...pool,
  job: 'kravhantering-readiness-monitor',
  instance: 'development.pool',
}
const evaluationTime = 180

function labelSet(labels) {
  return `{${Object.entries(labels)
    .map(([key, value]) => `${key}="${value}"`)
    .join(',')}}`
}

function signal(target, metric, value, labels) {
  return {
    series: `kravhantering_readiness_${metric}${labelSet({
      ...monitor,
      readiness_target: target,
      ...labels,
    })}`,
    values: `_ _ _ ${value}`,
  }
}

function readiness(target, value, { age = 0, labels } = {}) {
  return [
    signal(target, 'result', value, labels),
    signal(target, 'observed_at_seconds', evaluationTime - age, labels),
  ]
}

function traffic(target, value, { age = 0, labels } = {}) {
  return [
    signal(target, 'traffic_state', value, labels),
    signal(target, 'checked_at_seconds', evaluationTime - age, labels),
  ]
}

it.skipIf(!containerEngine)(
  'bases the readiness page on fresh observations for the same pool member',
  () => {
    const alert = parse(
      readFileSync('dev/grafana/provisioning/alerting/readiness.yml', 'utf8'),
    ).groups[0].rules[0]
    const expr = alert.data[0].model.expr
    const activeBlue = [...readiness('blue', 1), ...traffic('blue', 1)]
    const unavailableGreen = [...readiness('green', 0), ...traffic('green', 1)]
    const heldOutGreen = [...readiness('green', 0), ...traffic('green', 0)]
    const parked = signal('parked', 'result', -2)
    const cases = [
      ['ready and admitted', activeBlue, 1],
      [
        'readiness and membership remain fresh at 119 seconds',
        [
          ...readiness('blue', 1, { age: 119 }),
          ...traffic('blue', 1, { age: 119 }),
        ],
        1,
      ],
      [
        'all held out even without a readiness result',
        [
          ...readiness('blue', 1),
          ...traffic('blue', 0),
          ...traffic('green', 0),
        ],
        0,
      ],
      ['all admitted and confirmed unavailable', unavailableGreen, 0],
      [
        'sole admitted target was edge limited',
        [
          ...readiness('blue', -1),
          ...traffic('blue', 1),
          ...heldOutGreen,
          parked,
          ...traffic('parked', -1),
        ],
      ],
      [
        'admitted target has no readiness result',
        [...traffic('blue', 1), ...heldOutGreen],
      ],
      [
        'admitted target readiness expires at the freshness limit',
        [
          ...readiness('blue', 0, { age: 120 }),
          ...traffic('blue', 1),
          ...heldOutGreen,
        ],
      ],
      [
        'an unknown admitted target makes a partial count unsafe',
        [...activeBlue, ...readiness('green', -3), ...traffic('green', 1)],
      ],
      [
        'active target has unknown membership and readiness',
        [...readiness('blue', -1), ...traffic('blue', -1), ...heldOutGreen],
      ],
      [
        'ready target has unknown membership',
        [...readiness('blue', 1), ...traffic('blue', -1), ...unavailableGreen],
      ],
      [
        'ready target has missing membership',
        [...readiness('blue', 1), ...unavailableGreen],
      ],
      [
        'stale held-out observation cannot establish zero',
        [
          ...readiness('blue', 1),
          ...traffic('blue', 0, { age: 120 }),
          ...heldOutGreen,
        ],
      ],
      [
        'recover with the deliberately paused target unconfirmed',
        [
          ...activeBlue,
          ...readiness('green', 1),
          ...traffic('green', 1),
          parked,
          ...traffic('parked', -1),
        ],
        2,
      ],
      [
        'admitted target has paused probing',
        [parked, ...traffic('parked', 1), ...heldOutGreen],
      ],
      [
        'the only evidence is a paused target with unknown membership',
        [parked, ...traffic('parked', -1)],
      ],
      [
        'a timestamp from another monitor cannot make readiness fresh',
        [
          signal('blue', 'result', 1),
          signal('blue', 'observed_at_seconds', evaluationTime, {
            instance: 'old-monitor',
          }),
          ...traffic('blue', 1),
          ...heldOutGreen,
        ],
      ],
      [
        'a ready result in another pool cannot confirm local readiness',
        [
          ...readiness('blue', 1, { labels: { readiness_pool: 'other' } }),
          ...traffic('blue', 1),
          ...heldOutGreen,
        ],
      ],
      [
        'admission from another service cannot confirm the local target',
        [
          ...readiness('blue', 1, { labels: { service_instance_id: 'one' } }),
          ...traffic('blue', 1, { labels: { service_instance_id: 'two' } }),
          ...heldOutGreen,
        ],
      ],
      [
        'count a confirmed target once when both monitors expose it',
        [
          ...activeBlue,
          ...readiness('blue', 1, { labels: { instance: 'replica' } }),
          ...traffic('blue', 1, { labels: { instance: 'replica' } }),
        ],
        1,
      ],
    ]
    const checks = {
      evaluation_interval: '1m',
      tests: cases.map(([name, inputSeries, count]) => ({
        name,
        interval: '1m',
        input_series: inputSeries,
        promql_expr_test: [
          {
            expr,
            eval_time: '3m',
            exp_samples:
              count === undefined
                ? []
                : [{ labels: labelSet(pool), value: count }],
          },
        ],
      })),
    }
    const prometheus = JSON.parse(
      readFileSync('containers/prometheus/image.lock.json', 'utf8'),
    )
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
      { input: stringify(checks), timeout: 45_000 },
    )
  },
  50_000,
)
