import fs from 'node:fs'
import Ajv from 'ajv'
import { load as loadYaml } from 'js-yaml'
import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'
import { GET as readRequirement } from '@/app/api/requirements/[id]/route'
import { GET as readRequirementVersion } from '@/app/api/requirements/[id]/versions/[version]/route'
import { GET as readRequirements } from '@/app/api/requirements/route'
import { GET as readAgreement } from '@/app/api/requirements-specifications/[id]/agreement/route'
import { GET as readSpecificationItems } from '@/app/api/requirements-specifications/[id]/items/route'
import { GET as readSpecificationPackages } from '@/app/api/requirements-specifications/[id]/requirement-packages/route'
import { getRequestSqlServerDataSource } from '@/lib/db'
import {
  GeneratedOutputError,
  generatedOutputErrorResponse,
} from '@/lib/generated-output/errors'

vi.mock('@/lib/db', () => ({
  getRequestSqlServerDataSource: vi.fn(),
}))

const contract = loadYaml(
  fs.readFileSync('openapi/requirements-api.yaml', 'utf8'),
)

describe.each([
  ['/api/requirements', readRequirements, {}],
  ['/api/requirements/{id}', readRequirement, { id: '5' }],
  [
    '/api/requirements/{id}/versions/{version}',
    readRequirementVersion,
    { id: '5', version: '2' },
  ],
  [
    '/api/requirements-specifications/{id}/agreement',
    readAgreement,
    { id: '5' },
  ],
  [
    '/api/requirements-specifications/{id}/items',
    readSpecificationItems,
    { id: '5' },
  ],
  [
    '/api/requirements-specifications/{id}/requirement-packages',
    readSpecificationPackages,
    { id: '5' },
  ],
])('GET %s read failure contract', (path, read, params) => {
  it.each(['sql_failure', 'internal'])(
    'documents the JSON %s response',
    async code => {
      const failure = new Error('Test database failure')
      if (code === 'sql_failure') {
        Object.assign(failure, { name: 'ConnectionError', code: 'ETIMEOUT' })
      }
      getRequestSqlServerDataSource.mockRejectedValueOnce(failure)
      const pathname = Object.entries(params).reduce(
        (url, [key, value]) => url.replace(`{${key}}`, value),
        path,
      )
      const log = vi.spyOn(console, 'error').mockImplementation(() => {})
      let response
      try {
        response = await read(new NextRequest(`http://localhost${pathname}`), {
          params: Promise.resolve(params),
        })
      } finally {
        log.mockRestore()
      }
      expect(response.status).toBe(500)
      expect(response.headers.get('Content-Type')).toMatch(/^application\/json/)
      const body = await response.json()
      expect(body.code).toBe(code)
      if (code === 'sql_failure') {
        expect(body.correlationId).toEqual(expect.any(String))
        expect(body.timestamp).toBe(new Date(body.timestamp).toISOString())
      } else {
        expect(body).toEqual({
          code: 'internal',
          error: 'An internal error occurred',
        })
      }

      const documented = contract.paths[path].get.responses['500']
      expect(documented).toBeDefined()
      const component =
        contract.components.responses[documented.$ref.split('/').at(-1)]
      const ajv = new Ajv({ strict: false, validateFormats: false })
      const validate = ajv.compile({
        ...component.content['application/json'].schema,
        components: contract.components,
      })
      expect(validate(body), JSON.stringify(validate.errors)).toBe(true)
      if (code === 'sql_failure') {
        const { correlationId, timestamp, ...error } = body
        expect(validate({ ...error, timestamp })).toBe(false)
        expect(validate({ ...error, correlationId })).toBe(false)
        expect(validate({ ...body, code: 'write_failure' })).toBe(false)
      }

      const cacheControl = response.headers.get('Cache-Control')
      const documentedCacheControl = component.headers?.['Cache-Control']
      if (path.endsWith('/agreement')) {
        expect(cacheControl).toBe('no-store')
        expect(documentedCacheControl).toEqual({
          $ref: '#/components/headers/NoStore',
        })
      } else {
        expect(cacheControl).toBeNull()
        expect(documentedCacheControl).toBeUndefined()
      }
      expect(response.headers.get('Retry-After')).toBeNull()
      expect(component.headers?.['Retry-After']).toBeUndefined()
    },
  )
})

describe('requirements REST API contract', () => {
  it.each([
    ['actor_rate_limit', 'actor_rate_limit', { retryAfterSeconds: 59 }],
    ['actor_concurrency_limit', 'actor_concurrency_limit', { activeLimit: 1 }],
    ['capacity_busy', 'concurrency_limit', { retryAfterSeconds: 5 }],
    [
      'quota_check_unavailable',
      'quota_check_unavailable',
      { retryAfterSeconds: 5 },
    ],
    [
      'output_limit_exceeded',
      'item_limit_exceeded',
      { limit: 1000, limitKind: 'items' },
    ],
    ['generation_timeout', 'generation_timeout', { timeoutSeconds: 120 }],
    ['temporary_storage_unavailable', 'temporary_storage_unavailable', {}],
  ])(
    'accepts actual %s export failures and retry headers',
    async (code, reason, details) => {
      const response = generatedOutputErrorResponse(
        new GeneratedOutputError(code, reason, { output: 'csv', ...details }),
      )
      const documented =
        contract.paths['/api/requirements/export'].get.responses[
          response.status
        ]
      expect(documented).toBeDefined()
      const component =
        contract.components.responses[documented.$ref.split('/').at(-1)]
      const ajv = new Ajv({ strict: false })
      const validate = ajv.compile({
        ...component.content['application/json'].schema,
        components: contract.components,
      })
      expect(
        validate(await response.json()),
        JSON.stringify(validate.errors),
      ).toBe(true)
      const retry = response.headers.get('Retry-After')
      if (retry !== null) {
        expect(component.headers['Retry-After']).toBeDefined()
        expect(
          ajv.validate(component.headers['Retry-After'].schema, Number(retry)),
        ).toBe(true)
      }
    },
  )
  it.each([
    '/api/requirements/export',
    '/api/requirements-specifications/{id}/requirement-packages',
  ])('documents the HTTP runtime limit for oversized requests to %s', path => {
    expect(contract.paths[path].get.responses['431']).toEqual({
      $ref: '#/components/responses/RequestHeaderFieldsTooLarge',
    })
    expect(
      contract.components.responses.RequestHeaderFieldsTooLarge,
    ).toMatchObject({
      description: expect.stringContaining(
        'response can be generated before application routing',
      ),
    })
  })
})
