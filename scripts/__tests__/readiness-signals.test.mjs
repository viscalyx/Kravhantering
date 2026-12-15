import { hrTimeToMilliseconds } from '@opentelemetry/core'
import {
  InMemoryLogRecordExporter,
  LoggerProvider,
  SimpleLogRecordProcessor,
} from '@opentelemetry/sdk-logs'
import {
  DataPointType,
  MeterProvider,
  MetricReader,
} from '@opentelemetry/sdk-metrics'
import { afterEach, describe, expect, it } from 'vitest'
import { observeReadiness } from '../observability/readiness-probe.mjs'
import {
  createReadinessAttemptRecorder,
  registerReadinessMetrics,
} from '../observability/readiness-signals.mjs'

const config = {
  environment: 'development',
  pool: 'batch-readiness-review-1886',
}
const blue = {
  name: 'blue',
  readinessUrl: 'http://127.0.0.1:24986/api/ready',
  trafficUrl: 'http://127.0.0.1:24986/membership/blue/state',
  probeEnabled: true,
}
const blueLabels = {
  environment: 'development',
  readiness_pool: 'batch-readiness-review-1886',
  readiness_target: 'blue',
}

function point(target, value) {
  return {
    attributes: { ...blueLabels, readiness_target: target },
    value,
  }
}

class OnDemandMetricReader extends MetricReader {
  async onForceFlush() {}
  async onShutdown() {}
}

describe('readiness monitor signals', () => {
  let provider

  afterEach(async () => {
    await provider?.shutdown()
  })

  function startCollecting(snapshot) {
    const reader = new OnDemandMetricReader()
    provider = new MeterProvider({ readers: [reader] })
    registerReadinessMetrics(
      provider.getMeter('kravhantering.readiness'),
      config,
      snapshot,
    )
    return async () => {
      const { errors, resourceMetrics } = await reader.collect()
      expect(errors).toEqual([])
      return Object.fromEntries(
        resourceMetrics.scopeMetrics.flatMap(scope =>
          scope.metrics.map(({ descriptor, dataPointType, dataPoints }) => {
            expect(dataPointType).toBe(DataPointType.GAUGE)
            return [
              descriptor.name,
              dataPoints.map(({ attributes, value }) => ({
                attributes,
                value,
              })),
            ]
          }),
        ),
      )
    }
  }

  it('exports a ready instance with unknown traffic membership and separate timestamps in seconds', async () => {
    // The readiness time comes from the development Grafana capture.
    const collect = startCollecting(
      new Map([
        [
          blue,
          {
            outcome: 'ready',
            observedAt: 1_796_972_966_242,
            traffic: 'unknown',
            checkedAt: 1_796_972_967_486,
          },
        ],
      ]),
    )

    expect(await collect()).toEqual({
      kravhantering_readiness_result: [{ attributes: blueLabels, value: 1 }],
      kravhantering_readiness_observed_at_seconds: [
        { attributes: blueLabels, value: 1_796_972_966.242 },
      ],
      kravhantering_readiness_traffic_state: [
        { attributes: blueLabels, value: -1 },
      ],
      kravhantering_readiness_checked_at_seconds: [
        { attributes: blueLabels, value: 1_796_972_967.486 },
      ],
    })
  })

  it('exports edge-limited, dependency-failed, and paused instances as distinct outcomes', async () => {
    const snapshot = new Map([
      [
        blue,
        {
          outcome: 'edge_limited',
          observedAt: 1_796_935_433_101,
          traffic: 'in_traffic',
          checkedAt: 1_796_935_433_191,
        },
      ],
      [
        { name: 'green' },
        {
          outcome: 'dependency_failure',
          observedAt: 1_796_935_433_049,
          traffic: 'out_of_traffic',
          checkedAt: 1_796_935_433_089,
        },
      ],
      [
        { name: 'parked', probeEnabled: false },
        {
          outcome: 'disabled',
          observedAt: null,
          traffic: 'unknown',
          checkedAt: 1_796_935_433_066,
        },
      ],
    ])
    const collect = startCollecting(snapshot)

    expect(await collect()).toEqual({
      kravhantering_readiness_result: [
        point('blue', -1),
        point('green', 0),
        point('parked', -2),
      ],
      kravhantering_readiness_observed_at_seconds: [
        point('blue', 1_796_935_433.101),
        point('green', 1_796_935_433.049),
      ],
      kravhantering_readiness_traffic_state: [
        point('blue', 1),
        point('green', 0),
        point('parked', -1),
      ],
      kravhantering_readiness_checked_at_seconds: [
        point('blue', 1_796_935_433.191),
        point('green', 1_796_935_433.089),
        point('parked', 1_796_935_433.066),
      ],
    })
  })

  it.each([
    ['transport_error', -3],
    ['unexpected_response', -4],
  ])(
    'exports the unknown readiness outcome %s as %i',
    async (outcome, value) => {
      const collect = startCollecting(
        new Map([
          [
            blue,
            {
              outcome,
              observedAt: 1_796_935_433_101,
              traffic: 'in_traffic',
              checkedAt: 1_796_935_433_191,
            },
          ],
        ]),
      )

      expect((await collect()).kravhantering_readiness_result).toEqual([
        point('blue', value),
      ])
    },
  )

  it('starts with missing observations and updates paused traffic independently of completed probe times', async () => {
    const snapshot = new Map()
    const collect = startCollecting(snapshot)
    const parked = { name: 'parked', probeEnabled: false }

    expect(await collect()).toEqual({})

    snapshot.set(blue, {
      outcome: 'ready',
      observedAt: 1_796_935_494_195,
      traffic: 'in_traffic',
      checkedAt: 1_796_935_494_251,
    })
    snapshot.set(parked, {
      outcome: 'disabled',
      observedAt: null,
      traffic: 'in_traffic',
      checkedAt: 1_796_935_615_251,
    })
    const latest = await collect()
    expect(latest).toEqual({
      kravhantering_readiness_result: [point('blue', 1), point('parked', -2)],
      kravhantering_readiness_observed_at_seconds: [
        point('blue', 1_796_935_494.195),
      ],
      kravhantering_readiness_traffic_state: [
        point('blue', 1),
        point('parked', 1),
      ],
      kravhantering_readiness_checked_at_seconds: [
        point('blue', 1_796_935_494.251),
        point('parked', 1_796_935_615.251),
      ],
    })
    expect(await collect()).toEqual(latest)
  })

  it('exports one terminal log per completed probe for counting, including an edge limit', async () => {
    const exporter = new InMemoryLogRecordExporter()
    const logs = new LoggerProvider({
      processors: [new SimpleLogRecordProcessor({ exporter })],
    })
    const onAttempt = createReadinessAttemptRecorder(
      logs.getLogger('kravhantering.readiness'),
      config,
    )
    const parked = { ...blue, name: 'parked', probeEnabled: false }
    const fetch = async url => {
      if (url === blue.readinessUrl) {
        return new Response('{"status":"not_ready"}', {
          status: 503,
          headers: { 'Retry-After': '1' },
        })
      }
      return new Response('{"status":"in_traffic"}')
    }

    try {
      const edgeLimited = await observeReadiness(blue, { fetch, onAttempt })
      await observeReadiness(parked, { fetch, onAttempt })
      const ready = await observeReadiness(blue, {
        fetch: async url =>
          url === blue.readinessUrl
            ? new Response('{"status":"ready"}')
            : fetch(url),
        onAttempt,
      })
      await logs.forceFlush()

      expect(
        exporter.getFinishedLogRecords().map(record => ({
          attributes: record.attributes,
          body: record.body,
          timestamp: hrTimeToMilliseconds(record.hrTime),
        })),
      ).toEqual([
        {
          attributes: {
            ...blueLabels,
            operation: 'readiness',
            outcome: 'edge_limited',
          },
          body: 'Readiness probe completed',
          timestamp: edgeLimited.observedAt,
        },
        {
          attributes: {
            ...blueLabels,
            operation: 'readiness',
            outcome: 'ready',
          },
          body: 'Readiness probe completed',
          timestamp: ready.observedAt,
        },
      ])
    } finally {
      await logs.shutdown()
    }
  })
})
