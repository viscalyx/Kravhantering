import { describe, expect, it, vi } from 'vitest'
import {
  observeReadiness,
  parseMonitorConfig,
} from '../observability/readiness-probe.mjs'

function configuration() {
  return {
    environment: 'development',
    pool: 'application',
    targets: [
      {
        name: 'blue',
        readinessUrl: 'https://blue.example.test/api/ready',
        trafficUrl: 'https://balancer.example.test/members/blue',
      },
    ],
  }
}

function response(status, body, headers) {
  return new Response(JSON.stringify(body), { status, headers })
}

describe('readiness monitoring', () => {
  it.each([
    [200, { status: 'ready' }, {}, 'ready'],
    [503, { status: 'not_ready' }, {}, 'dependency_failure'],
    [503, { status: 'not_ready' }, { 'Retry-After': '1' }, 'edge_limited'],
    [503, { status: 'unavailable' }, {}, 'unexpected_response'],
    [200, { status: 'not_ready' }, {}, 'unexpected_response'],
    [403, {}, {}, 'unexpected_response'],
  ])(
    'records one terminal result for HTTP %s and %j',
    async (status, body, headers, outcome) => {
      const target = parseMonitorConfig(configuration()).targets[0]
      const fetch = vi.fn(async url =>
        url === target.readinessUrl
          ? response(status, body, headers)
          : response(200, { status: 'in_traffic' }),
      )
      const onAttempt = vi.fn()

      const observed = await observeReadiness(target, { fetch, onAttempt })

      expect(observed).toMatchObject({
        outcome,
        observedAt: expect.any(Number),
        traffic: 'in_traffic',
      })
      expect(onAttempt).toHaveBeenCalledExactlyOnceWith(
        target,
        outcome,
        observed.observedAt,
      )
      expect(fetch).toHaveBeenCalledTimes(2)
      expect(fetch).toHaveBeenCalledWith(
        target.readinessUrl,
        expect.objectContaining({ redirect: 'manual' }),
      )
    },
  )

  it('keeps traffic independent when a readiness request ends without a response', async () => {
    const target = parseMonitorConfig(configuration()).targets[0]
    const fetch = vi.fn(async url => {
      if (url === target.readinessUrl) throw new Error('Private details')
      return response(200, { status: 'out_of_traffic' })
    })

    const observed = await observeReadiness(target, { fetch })

    expect(observed).toMatchObject({
      outcome: 'transport_error',
      traffic: 'out_of_traffic',
    })
  })

  it('reports disabled readiness separately without counting a probe attempt', async () => {
    const target = parseMonitorConfig({
      ...configuration(),
      targets: [{ ...configuration().targets[0], probeEnabled: false }],
    }).targets[0]
    const fetch = vi.fn(async () => response(503, { status: 'in_traffic' }))
    const onAttempt = vi.fn()

    const observed = await observeReadiness(target, { fetch, onAttempt })

    expect(observed).toMatchObject({
      outcome: 'disabled',
      observedAt: null,
      traffic: 'unknown',
    })
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      target.trafficUrl,
      expect.any(Object),
    )
    expect(onAttempt).not.toHaveBeenCalled()
  })

  it('treats an unrecognized or oversized state response as unknown', async () => {
    const target = parseMonitorConfig(configuration()).targets[0]
    const fetch = vi.fn(async url =>
      url === target.readinessUrl
        ? response(200, { status: 'ready', padding: 'A'.repeat(1024) })
        : response(200, { status: 'other' }),
    )

    expect(await observeReadiness(target, { fetch })).toMatchObject({
      outcome: 'unexpected_response',
      traffic: 'unknown',
    })
  })

  it('preserves observed outcomes when a response stream cannot be cancelled', async () => {
    const target = parseMonitorConfig(configuration()).targets[0]
    const stream = () =>
      new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(1025))
        },
        cancel() {
          throw new Error('Response stream already ended')
        },
      })
    const fetch = vi.fn(async url =>
      url === target.readinessUrl
        ? new Response(stream(), {
            status: 503,
            headers: { 'Retry-After': '1' },
          })
        : new Response(stream(), { status: 503 }),
    )

    expect(await observeReadiness(target, { fetch })).toMatchObject({
      outcome: 'edge_limited',
      traffic: 'unknown',
    })

    fetch.mockImplementation(async () => new Response(stream()))
    expect(await observeReadiness(target, { fetch })).toMatchObject({
      outcome: 'unexpected_response',
      traffic: 'unknown',
    })
  })

  it('keeps malformed readiness and an unavailable traffic source unknown', async () => {
    const target = parseMonitorConfig(configuration()).targets[0]
    const fetch = vi.fn(async url => {
      if (url === target.trafficUrl)
        throw new Error('Traffic source unavailable')
      return new Response('{', { status: 503 })
    })

    expect(await observeReadiness(target, { fetch })).toMatchObject({
      outcome: 'unexpected_response',
      traffic: 'unknown',
    })
  })

  it('rejects unsafe labels and endpoints before starting the monitor', () => {
    const config = configuration()
    const target = config.targets[0]

    expect(() =>
      parseMonitorConfig({ ...config, environment: 'unexpected' }),
    ).toThrow('environment')
    expect(() => parseMonitorConfig({ ...config, targets: [] })).toThrow(
      'between 1 and 128',
    )
    expect(() =>
      parseMonitorConfig({
        ...config,
        targets: [{ ...target, probeEnabled: 'false' }],
      }),
    ).toThrow('probeEnabled')
    expect(() =>
      parseMonitorConfig({ ...config, pool: 'a URL or user identifier' }),
    ).toThrow('pool')
    expect(() =>
      parseMonitorConfig({ ...config, targets: [target, target] }),
    ).toThrow('unique')
    expect(() =>
      parseMonitorConfig({
        ...config,
        targets: [{ ...target, readinessUrl: 'https://blue.test/api/health' }],
      }),
    ).toThrow('readinessUrl')
    expect(() =>
      parseMonitorConfig({
        ...config,
        targets: [
          { ...target, trafficUrl: 'https://balancer.test/?key=value' },
        ],
      }),
    ).toThrow('trafficUrl')
  })
})
