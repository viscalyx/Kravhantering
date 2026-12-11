// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  generatedOutputIngressStartedAtHeader,
  readGeneratedOutputIngressStart,
} from '@/lib/generated-output/ingress'
import {
  accessIngressStartedAtHeader,
  readAccessIngressStart,
} from '@/lib/observability/access-observation'
import { parseIngressStartedAt } from '@/lib/observability/ingress-timestamp'
import {
  readWriteIngressStart,
  writeIngressStartedAtHeader,
} from '@/lib/observability/write-ingress'

describe('parseIngressStartedAt', () => {
  it.each([
    ['100.25', 100.25],
    ['200.5', 200.5],
  ])('accepts a positive epoch of %s up to now', (value, epoch) => {
    expect(parseIngressStartedAt(value, 200.5)).toBe(epoch)
  })

  it.each([null, '', 'malformed', 'Infinity', '0', '-1', '200.75'])(
    'rejects an invalid or future value of %s',
    value => {
      expect(parseIngressStartedAt(value, 200.5)).toBeUndefined()
    },
  )
})

describe('proxy ingress timestamp readers', () => {
  const now = performance.timeOrigin + 42.75

  beforeEach(() => {
    vi.spyOn(performance, 'now').mockReturnValue(42.75)
    vi.spyOn(Date, 'now').mockReturnValue(1)
  })

  afterEach(() => vi.restoreAllMocks())

  describe.each([
    {
      name: 'access',
      header: accessIngressStartedAtHeader,
      read: readAccessIngressStart,
      fallback: now,
    },
    {
      name: 'generated output',
      header: generatedOutputIngressStartedAtHeader,
      read: readGeneratedOutputIngressStart,
      fallback: undefined,
    },
    {
      name: 'write',
      header: writeIngressStartedAtHeader,
      read: readWriteIngressStart,
      fallback: undefined,
    },
  ])('$name', ({ header, read, fallback }) => {
    it('keeps a fractional epoch from the proxy clock', () => {
      const startedAt = now - 0.5
      const request = new Request('http://localhost', {
        headers: { [header]: String(startedAt) },
      })

      expect(read(request)).toBe(startedAt)
    })

    it('uses its fallback for a missing header', () => {
      expect(read(new Request('http://localhost'))).toBe(fallback)
    })

    it('uses its fallback for a future epoch', () => {
      const request = new Request('http://localhost', {
        headers: { [header]: String(now + 0.5) },
      })

      expect(read(request)).toBe(fallback)
    })
  })
})
