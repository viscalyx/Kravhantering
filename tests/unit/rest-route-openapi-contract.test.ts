import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import {
  REST_OPERATIONS,
  type RestAuthPolicy,
  type RestCachePolicy,
  type RestCsrfPolicy,
} from '@/lib/http/route-security-policy'

interface OpenApiResponse {
  $ref?: string
  content?: Record<string, { schema?: OpenApiSchema }>
  description?: string
  headers?: Record<string, { $ref?: string }>
}

interface OpenApiOperation {
  parameters?: Array<{ $ref?: string; name?: string }>
  responses?: Record<string, OpenApiResponse>
  security?: Array<Record<string, unknown>>
  tags?: string[]
  'x-auth'?: RestAuthPolicy
  'x-cache'?: RestCachePolicy
  'x-csrf'?: RestCsrfPolicy
}

interface OpenApiSchema {
  nullable?: boolean
  oneOf?: OpenApiSchema[]
  properties?: Record<string, OpenApiSchema>
}

interface OpenApiDocument {
  components?: {
    responses?: Record<string, OpenApiResponse>
    schemas?: Record<string, OpenApiSchema>
  }
  paths: Record<string, Record<string, OpenApiOperation>>
  security?: Array<Record<string, unknown>>
}

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const

async function openApiDocument(): Promise<OpenApiDocument> {
  const source = await readFile(
    path.join(process.cwd(), 'openapi/requirements-api.yaml'),
    'utf8',
  )
  return parse(source) as OpenApiDocument
}

function registryTemplate(openApiPath: string): string {
  return openApiPath.replace(/\{([^}]+)\}/g, '[$1]')
}

function openApiOperations(document: OpenApiDocument) {
  return Object.entries(document.paths).flatMap(([openApiPath, pathItem]) =>
    HTTP_METHODS.flatMap(method => {
      const operation = pathItem[method]
      return operation
        ? [
            {
              key: `${method.toUpperCase()} ${registryTemplate(openApiPath)}`,
              method,
              operation,
            },
          ]
        : []
    }),
  )
}

describe('REST registry and OpenAPI contract', () => {
  it.each(['get', 'post'])(
    'documents no-store on agreement %s responses',
    async method => {
      const document = await openApiDocument()
      const responses =
        document.paths['/api/requirements-specifications/{id}/agreement'][
          method
        ].responses
      const statuses = ['200', '400', '401', '403', '404', '409', '500']
      if (method === 'post') statuses.push('413')
      expect(Object.keys(responses ?? {}).sort()).toEqual([...statuses].sort())
      for (const status of statuses) {
        if (method === 'post' && status === '404') continue
        const response = responses?.[status]
        const resolved = response?.$ref
          ? document.components?.responses?.[
              response.$ref.split('/').at(-1) ?? ''
            ]
          : response
        expect(resolved?.headers?.['Cache-Control'], status).toEqual({
          $ref: '#/components/headers/NoStore',
        })
      }
    },
  )

  it('documents support references for covered observed write failures', async () => {
    const document = await openApiDocument()
    const failures = document.components?.responses
    const schema = document.components?.schemas?.ObservedWriteError
    const writeOperations = [
      ['post', '/api/requirements'],
      ['put', '/api/requirements/{id}'],
      ['delete', '/api/requirements/{id}'],
      ['post', '/api/requirements/{id}/delete-draft'],
      ['post', '/api/requirements/{id}/restore'],
      ['post', '/api/requirements/{id}/reactivate'],
      ['post', '/api/requirement-transitions/{id}'],
      ['post', '/api/requirements-specifications/{id}/agreement'],
      ['post', '/api/improvement-suggestions/{id}/implementation'],
      ['post', '/api/norm-reference-actions/{id}/archive'],
      ['post', '/api/norm-references/{id}/reactivate'],
    ] as const
    expect(schema).toEqual({
      type: 'object',
      additionalProperties: false,
      required: ['code', 'correlationId', 'error', 'timestamp'],
      properties: {
        code: { type: 'string', enum: ['sql_failure', 'write_failure'] },
        correlationId: { type: 'string' },
        error: { type: 'string' },
        timestamp: { type: 'string', format: 'date-time' },
      },
    })
    for (const [method, route] of writeOperations) {
      const response = document.paths[route]?.[method]?.responses?.['500']
      const component = response?.$ref?.split('/').at(-1) ?? ''
      expect(failures?.[component]?.content, `${method} ${route}`).toEqual({
        'application/json': {
          schema: { $ref: '#/components/schemas/ObservedWriteError' },
        },
      })
    }
  })

  it('keeps the 33-operation OpenAPI scope exactly synchronized', async () => {
    const document = await openApiDocument()
    const contractOperations = openApiOperations(document)
    const registryOpenApi = REST_OPERATIONS.filter(
      operation => operation.contract === 'openapi',
    )

    expect(contractOperations).toHaveLength(33)
    expect(contractOperations.map(({ key }) => key).sort()).toEqual(
      registryOpenApi
        .map(operation => `${operation.method} ${operation.template}`)
        .sort(),
    )
  })

  it('documents SQL JSON and framework 500 responses for catalog reads', async () => {
    const document = await openApiDocument()
    const catalogReads = openApiOperations(document).filter(
      ({ method, operation }) =>
        method === 'get' && operation.tags?.includes('catalogs'),
    )

    expect(catalogReads).toHaveLength(10)
    for (const { key, operation } of catalogReads) {
      const response = operation.responses?.['500']
      const resolved = response?.$ref
        ? document.components?.responses?.[
            response.$ref.split('/').at(-1) ?? ''
          ]
        : response
      expect(resolved?.description, key).toContain('empty response')
      expect(resolved?.content, key).toEqual({
        'application/json': {
          schema: {
            type: 'object',
            required: ['code', 'correlationId', 'error', 'timestamp'],
            properties: {
              code: { type: 'string', enum: ['sql_failure'] },
              correlationId: { type: 'string' },
              error: { type: 'string' },
              timestamp: { type: 'string', format: 'date-time' },
            },
          },
        },
        '*/*': {},
      })
    }
  })

  it('agrees on explicit auth, CSRF, and cache declarations', async () => {
    const document = await openApiDocument()
    const registry = new Map(
      REST_OPERATIONS.map(operation => [
        `${operation.method} ${operation.template}`,
        operation,
      ]),
    )

    for (const { key, method, operation } of openApiOperations(document)) {
      const registered = registry.get(key)
      expect(registered, key).toBeDefined()
      expect(operation['x-auth'], `${key} auth`).toBe(registered?.auth)
      expect(operation['x-csrf'], `${key} CSRF`).toBe(registered?.csrf)
      expect(operation['x-cache'], `${key} cache`).toBe(registered?.cache)

      const effectiveSecurity = operation.security ?? document.security ?? []
      expect(effectiveSecurity.length === 0 ? 'public' : 'session').toBe(
        registered?.auth,
      )

      const parameterRefs = (operation.parameters ?? []).map(
        parameter => parameter.$ref ?? parameter.name ?? '',
      )
      if (registered?.csrf === 'same-origin') {
        expect(parameterRefs, `${key} Origin`).toContain(
          '#/components/parameters/Origin',
        )
        expect(parameterRefs, `${key} X-Requested-With`).toContain(
          '#/components/parameters/XRequestedWith',
        )
      } else {
        expect(
          parameterRefs.some(reference =>
            /Origin|XRequestedWith/.test(reference),
          ),
          `${method.toUpperCase()} ${key} safe-method CSRF parameters`,
        ).toBe(false)
      }
    }
  })

  it('keeps focused operations outside OpenAPI', async () => {
    const document = await openApiDocument()
    const contractKeys = new Set(
      openApiOperations(document).map(({ key }) => key),
    )

    for (const operation of REST_OPERATIONS) {
      if (operation.contract !== 'focused') continue
      expect(
        contractKeys.has(`${operation.method} ${operation.template}`),
      ).toBe(false)
    }
  })

  it('accepts null through exactly one data-subject value branch', async () => {
    const document = await openApiDocument()
    const value =
      document.components?.schemas?.DataSubjectExportItem?.properties?.value

    expect(value?.nullable).not.toBe(true)
    expect(value?.oneOf?.filter(branch => branch.nullable)).toHaveLength(1)
  })
})
