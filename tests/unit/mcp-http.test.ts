import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

const serviceState = vi.hoisted(() => ({
  getCachedMcpRuntimeSettings: vi.fn(async () => ({
    mcpImportMaxRows: 500,
    mcpImportValidationTtlMinutes: 60,
    mcpMaxRequestBytes: 1024 * 1024,
  })),
  getApplicationSettings: vi.fn(async () => ({
    requirementImportMaxJsonDepth: 8,
    requirementImportMaxNestedItems: 200,
    requirementImportMaxProposedNeedsReferences: 500,
    requirementImportMaxProposedNormReferences: 500,
    requirementImportMaxRows: 500,
  })),
  getService: vi.fn(),
}))

vi.mock('@/lib/requirements/service', async () => {
  const actual = await vi.importActual<
    typeof import('@/lib/requirements/service')
  >('@/lib/requirements/service')

  return {
    ...actual,
    createRequirementsService: serviceState.getService,
  }
})

vi.mock('@/lib/auth/mcp-token', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/auth/mcp-token')>()
  return {
    ...actual,
    verifyMcpBearerToken: vi.fn(async () => ({
      actor: {
        id: 'mcp-test-actor',
        displayName: 'MCP Test Actor',
        hsaId: 'SE5560000001-mcp1',
        isAuthenticated: true,
        roles: ['Admin'],
        source: 'mcp' as const,
      },
      expiresAt: null,
    })),
  }
})

vi.mock('@/lib/dal/ai-settings', () => ({
  getCachedMcpRuntimeSettings: serviceState.getCachedMcpRuntimeSettings,
}))

vi.mock('@/lib/dal/application-settings', () => ({
  getApplicationSettings: serviceState.getApplicationSettings,
}))

import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { addMcpMaxRequestBytesSteps } from '@/lib/ai/generation-availability'
import { McpAuthError, verifyMcpBearerToken } from '@/lib/auth/mcp-token'
import { ARRAY_INPUT_MAX_ITEMS } from '@/lib/http/validation'
import {
  handleRequirementsMcpRequest,
  MCP_DEFAULT_REQUEST_BYTES,
} from '@/lib/mcp/http'
import { createKravhanteringMcpServer } from '@/lib/mcp/server'
import { mcpTools } from '@/lib/mcp/tool-names'
import {
  type McpToolObservation,
  setMcpToolRecorder,
} from '@/lib/observability/mcp-tool-observation'
import {
  conflictError,
  importCapacityBusyError,
  RequirementsServiceError,
} from '@/lib/requirements/errors'
import {
  buildRequirementsImportJsonSchema,
  REQUIREMENTS_IMPORT_SCHEMA_VERSION,
} from '@/lib/requirements/import-schema'
import { createRequirementVersionDatabase } from '@/tests/helpers/requirement-version-visibility'

const getTestDatabase = async () => ({}) as never

function createFakeService(
  normReferences: Array<{
    normReference?: { name?: string; reference?: string; uri?: string | null }
  }> = [],
  verifiable = true,
) {
  return {
    addToSpecification: vi.fn().mockResolvedValue({
      addedCount: 1,
      message: 'Requirement added to specification',
      skippedCount: 0,
      skippedIds: [],
    }),
    getImportInstruction: vi.fn(
      async (_context: unknown, input: { locale: 'en' | 'sv' }) => ({
        importInstruction:
          input.locale === 'sv'
            ? '# Skapa JSON för kravimport'
            : '# Create JSON for requirements import',
      }),
    ),
    getImportSchema: vi.fn(
      async (_context: unknown, input: { locale: 'en' | 'sv' }) =>
        buildRequirementsImportJsonSchema(input.locale),
    ),
    getRequirement: vi.fn().mockResolvedValue({
      message: 'Requirement detail',
      requirement: {
        area: { id: 1, name: 'Integration' },
        createdAt: '2026-03-08T00:00:00.000Z',
        id: 1,
        isArchived: false,
        specificationCount: 2,
        uniqueId: 'INT0001',
        versions: [
          {
            acceptanceCriteria: 'Must respond in 2s',
            category: {
              id: 1,
              nameEn: 'Business requirement',
              nameSv: 'Verksamhetskrav',
            },
            description: 'Support secure integration',
            id: 10,
            revisionToken: '11111111-1111-4111-8111-111111111111',
            versionNormReferences: normReferences,
            verifiable,
            statusNameEn: 'Draft',
            statusNameSv: 'Utkast',
            type: {
              id: 1,
              nameEn: 'Functional',
              nameSv: 'Funktionellt',
            },
            qualityCharacteristic: {
              id: 9,
              nameEn: 'Security',
              nameSv: 'Sakerhet',
            },
            versionNumber: 2,
            versionRequirementPackages: [],
          },
        ],
      },
      requirementResourceUri: 'requirements://requirement/INT0001?version=2',
      requirementViewUri:
        'ui://requirements/requirement-detail/INT0001?version=2',
      version: {
        acceptanceCriteria: 'Must respond in 2s',
        category: {
          id: 1,
          nameEn: 'Business requirement',
          nameSv: 'Verksamhetskrav',
        },
        description: 'Support secure integration',
        id: 10,
        revisionToken: '11111111-1111-4111-8111-111111111111',
        versionNormReferences: normReferences,
        verifiable,
        statusNameEn: 'Draft',
        statusNameSv: 'Utkast',
        type: {
          id: 1,
          nameEn: 'Functional',
          nameSv: 'Funktionellt',
        },
        qualityCharacteristic: {
          id: 9,
          nameEn: 'Security',
          nameSv: 'Sakerhet',
        },
        versionNumber: 2,
        versionRequirementPackages: [],
      },
    }),
    manageRequirement: vi.fn().mockResolvedValue({
      detail: {
        uniqueId: 'INT0001',
        versions: [
          {
            id: 10,
            revisionToken: '22222222-2222-4222-8222-222222222222',
            versionNumber: 2,
          },
        ],
      },
      message: 'Requirement updated',
      operation: 'edit',
      result: {
        id: 10,
        versionNumber: 2,
      },
    }),
    queryCatalog: vi.fn().mockResolvedValue({
      pagination: { count: 1, hasMore: false, limit: 50, nextCursor: null },
      result: [
        {
          uniqueId: 'INT0001',
          version: {
            description: 'Support secure integration',
            revisionToken: '11111111-1111-4111-8111-111111111111',
            versionNumber: 2,
          },
        },
      ],
    }),
    getSpecificationItems: vi.fn().mockResolvedValue({
      items: [],
      message: 'Requirement applications',
      pagination: { count: 0, hasMore: false, limit: 50, nextCursor: null },
      specificationId: 7,
    }),
    graduateSpecificationLocalRequirement: vi.fn().mockResolvedValue({
      detail: {
        area: { id: 2, name: 'Security' },
        createdAt: '2026-03-08T00:00:00.000Z',
        id: 2,
        isArchived: false,
        specificationCount: 0,
        uniqueId: 'SEC0001',
        versions: [
          {
            id: 20,
            revisionToken: '33333333-3333-4333-8333-333333333333',
            versionNumber: 1,
          },
        ],
      },
      message: 'Requirement graduated',
      requirementResourceUri: 'requirements://requirement/SEC0001?version=1',
      requirementViewUri:
        'ui://requirements/requirement-detail/SEC0001?version=1',
      result: {
        requirement: {
          id: 2,
          requirementAreaId: 2,
          sequenceNumber: 1,
          uniqueId: 'SEC0001',
        },
        sourceLocalRequirement: {
          id: 12,
          specificationId: 7,
          uniqueId: 'KRAV0001',
        },
        version: {
          id: 20,
          requirementId: 2,
          statusId: 1,
          versionNumber: 1,
        },
      },
    }),
    listGraduationTargetAreas: vi.fn().mockResolvedValue({
      areas: [{ id: 2, name: 'Security', prefix: 'SEC' }],
      message: 'Target requirement areas',
    }),
    listSpecifications: vi.fn().mockResolvedValue({
      message: 'Specifications',
      specifications: [],
    }),
    manageImport: vi.fn().mockResolvedValue({
      result: [],
    }),
    manageNeedsReference: vi.fn().mockResolvedValue({
      needsReferences: [],
    }),
    manageNormReference: vi.fn().mockResolvedValue({
      result: [],
    }),
    removeFromSpecification: vi.fn().mockResolvedValue({
      message: 'Requirement removed from specification',
      removedCount: 1,
    }),
    transitionRequirement: vi.fn().mockResolvedValue({
      detail: {
        uniqueId: 'INT0001',
      },
      message: 'Requirement transitioned',
      version: {
        revisionToken: '11111111-1111-4111-8111-111111111111',
        versionNumber: 2,
      },
    }),
  }
}

async function createClient() {
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url
    const request =
      input instanceof Request ? input : new Request(url, init ?? undefined)
    return handleRequirementsMcpRequest(request, getTestDatabase)
  })

  const transport = new StreamableHTTPClientTransport(
    new URL('https://example.test/api/mcp'),
    { fetch },
  )
  const client = new Client({
    name: 'test-client',
    version: '1.0.0',
  })
  await client.connect(transport)

  return { client, fetch, transport }
}

async function createInMemoryClient(
  server: ReturnType<typeof createKravhanteringMcpServer>,
) {
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair()
  const client = new Client({
    name: 'test-client',
    version: '1.0.0',
  })

  await server.connect(serverTransport)
  await client.connect(clientTransport)

  return { client, server }
}

describe('handleRequirementsMcpRequest', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    serviceState.getCachedMcpRuntimeSettings.mockResolvedValue({
      mcpImportMaxRows: 500,
      mcpImportValidationTtlMinutes: 60,
      mcpMaxRequestBytes: MCP_DEFAULT_REQUEST_BYTES,
    })
    serviceState.getService.mockReturnValue(createFakeService())
  })

  it('serves discovery without reading the application import budget', async () => {
    serviceState.getApplicationSettings.mockRejectedValueOnce(
      new Error('Application settings unavailable'),
    )
    const { client, transport } = await createClient()
    try {
      const response = await client.listTools()
      expect(response.tools).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ name: 'requirements_manage_import' }),
        ]),
      )
      expect(serviceState.getApplicationSettings).not.toHaveBeenCalled()
    } finally {
      serviceState.getApplicationSettings.mockReset()
      await client.close()
      await transport.close()
    }
  })

  it('records one interpreted tool outcome per call on successful HTTP transport', async () => {
    const events: McpToolObservation[] = []
    setMcpToolRecorder(event => events.push(event))
    const service = createFakeService()
    serviceState.getService.mockReturnValue(service)
    const { client, fetch, transport } = await createClient()
    const name = mcpTools.queryCatalog
    const args = {
      catalog: 'areas',
      operation: 'search',
      search: 'private input marker',
    }
    try {
      const tools = await client.listTools()
      expect(tools.tools.map(tool => tool.name).sort()).toEqual(
        Object.values(mcpTools).sort(),
      )
      expect(events).toEqual([])
      const discoveryFetches = fetch.mock.results.length
      expect(
        (await client.callTool({ name, arguments: args })).isError,
      ).not.toBe(true)
      expect((await client.callTool({ name, arguments: {} })).isError).toBe(
        true,
      )

      service.queryCatalog.mockRejectedValueOnce(
        new Error('Dependent store unavailable'),
      )
      expect((await client.callTool({ name, arguments: args })).isError).toBe(
        true,
      )
      service.queryCatalog.mockRejectedValueOnce(
        new Error('Dependent store timeout', {
          cause: Object.assign(new Error(), { code: 'ETIMEOUT' }),
        }),
      )
      expect((await client.callTool({ name, arguments: args })).isError).toBe(
        true,
      )
      service.queryCatalog.mockResolvedValueOnce({ result: null } as never)
      expect((await client.callTool({ name, arguments: args })).isError).toBe(
        true,
      )

      expect(events.map(event => event.outcome)).toEqual([
        'success',
        'rejected',
        'technical_error',
        'timeout',
        'technical_error',
      ])
      expect(events.slice(1).map(event => event.stage)).toEqual([
        'validation',
        'service',
        'service',
        'result',
      ])
      expect(events[0].intervals).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            stage: 'service',
            operation: 'queryCatalog',
          }),
        ]),
      )
      expect(JSON.stringify(events)).not.toContain(args.search)
      expect(
        events.every(
          event => event.tool === name && event.endedAt >= event.startedAt,
        ),
      ).toBe(true)
      const responses = await Promise.all(
        fetch.mock.results.slice(discoveryFetches).map(result => result.value),
      )
      expect(responses.map(response => response.status)).toEqual([
        200, 200, 200, 200, 200,
      ])
    } finally {
      setMcpToolRecorder(undefined)
      await client.close()
      await transport.close()
    }
  })

  it('records SDK cancellation once while the dependent service is running', async () => {
    const events: McpToolObservation[] = []
    const service = createFakeService()
    const entered = Promise.withResolvers<void>()
    const release = Promise.withResolvers<{ result: [] }>()
    service.queryCatalog.mockImplementationOnce(async () => {
      entered.resolve()
      return release.promise
    })
    const request = new Request('https://example.test/api/mcp')
    const { client, server } = await createInMemoryClient(
      createKravhanteringMcpServer(service as never, request),
    )
    setMcpToolRecorder(event => events.push(event))
    try {
      const controller = new AbortController()
      const result = client.callTool(
        {
          name: mcpTools.queryCatalog,
          arguments: { catalog: 'areas', operation: 'list' },
        },
        undefined,
        { signal: controller.signal },
      )
      const cancelled = expect(result).rejects.toBeDefined()
      await entered.promise
      controller.abort()
      await cancelled
      release.resolve({ result: [] })
      await vi.waitFor(() => expect(events).toHaveLength(1))
      expect(events[0]).toMatchObject({
        tool: mcpTools.queryCatalog,
        outcome: 'cancelled',
        stage: 'service',
      })
    } finally {
      release.resolve({ result: [] })
      setMcpToolRecorder(undefined)
      await client.close()
      await server.close()
    }
  })

  describe('tool schemas', () => {
    let toolSchemaClient: Awaited<ReturnType<typeof createClient>> | undefined
    let tools: Awaited<ReturnType<Client['listTools']>>['tools'] = []

    beforeAll(async () => {
      serviceState.getService.mockReturnValue(createFakeService())
      toolSchemaClient = await createClient()
      const response = await toolSchemaClient.client.listTools()
      tools = response.tools
    })

    afterAll(async () => {
      if (!toolSchemaClient) {
        return
      }

      try {
        await toolSchemaClient.client.close()
      } finally {
        await toolSchemaClient.transport.close()
      }
    })

    function getTool(name: string) {
      return tools.find(tool => tool.name === name)
    }

    it('advertises the generic fail-closed error contract', () => {
      const instructions = toolSchemaClient?.client.getInstructions()

      expect(instructions).toContain('short-lived OAuth access token')
      expect(instructions).toContain('typ "at+jwt"')
      expect(instructions).toContain('configured issuer and audience')
      expect(instructions).toContain('exact configured client_id')
      expect(instructions).toContain('required employeeHsaId')
      expect(instructions).toContain(
        'configured current-age and declared-lifetime limits',
      )
      expect(instructions).toContain('configured MCP role claim')
      expect(instructions).toContain('isError: true')
      expect(instructions).toContain('failed call')
      expect(instructions).toContain('Error: An internal error occurred')
      expect(instructions).toContain('do not infer internal causes')
    })

    it('lists the exact documented MCP tool allowlist', async () => {
      expect(tools.map(tool => tool.name).sort()).toEqual(
        [
          'requirements_add_to_specification',
          'requirements_get_import_instruction',
          'requirements_get_import_schema',
          'requirements_get_requirement',
          'requirements_get_specification_items',
          'requirements_graduate_local_requirement',
          'requirements_list_improvement_suggestions',
          'requirements_list_graduation_target_areas',
          'requirements_list_specifications',
          'requirements_manage_import',
          'requirements_manage_needs_reference',
          'requirements_manage_requirement',
          'requirements_manage_improvement_suggestion',
          'requirements_manage_norm_reference',
          'requirements_query_catalog',
          'requirements_remove_from_specification',
          'requirements_transition_requirement',
        ].sort(),
      )
    })

    it('keeps AI provider egress client-owned by exposing no generation tool', () => {
      expect(
        tools
          .map(tool => tool.name)
          .filter(name => /(^ai_|_generate(?:_|$)|provider)/u.test(name)),
      ).toEqual([])
    })

    it('describes requirements_query_catalog filters and structured list/search output', async () => {
      const queryTool = getTool('requirements_query_catalog')

      expect(queryTool).toBeDefined()
      expect(queryTool?.description).toContain('priority_levels')
      expect(queryTool?.description).toContain('quality_characteristics')
      expect(queryTool?.description).toContain(
        `up to ${ARRAY_INPUT_MAX_ITEMS} unique IDs`,
      )
      const queryInputSchemaText = JSON.stringify(queryTool?.inputSchema)
      const queryInputSchema = JSON.parse(queryInputSchemaText) as {
        properties: {
          areaIds: { maxItems: number }
          categoryIds: { maxItems: number }
          cursor: { maxLength: number }
          limit: { maximum: number }
          normReferenceIds: { maxItems: number }
          priorityLevelIds: { maxItems: number }
          qualityCharacteristicIds: { maxItems: number }
          requirementPackageIds: { maxItems: number }
          statuses: { maxItems: number }
          typeIds: { maxItems: number }
        }
      }
      expect(queryInputSchemaText).toContain('priority_levels')
      expect(queryInputSchemaText).toContain('operation')
      expect(queryInputSchemaText).toContain('search')
      expect(queryInputSchemaText).toContain('normReferenceIds')
      expect(queryInputSchemaText).toContain('requirementPackageIds')
      expect(queryInputSchemaText).toContain('sortBy')
      expect(queryInputSchema.properties.cursor.maxLength).toBe(512)
      expect(queryInputSchema.properties.limit.maximum).toBe(100)
      for (const filter of [
        'areaIds',
        'categoryIds',
        'normReferenceIds',
        'priorityLevelIds',
        'qualityCharacteristicIds',
        'requirementPackageIds',
        'statuses',
        'typeIds',
      ] as const) {
        expect(queryInputSchema.properties[filter].maxItems).toBe(
          ARRAY_INPUT_MAX_ITEMS,
        )
      }
      expect(JSON.stringify(queryTool?.outputSchema)).toContain('result')
      expect(JSON.stringify(queryTool?.outputSchema)).toContain('pagination')
      expect(queryTool?.description).toContain('without match.quality')
      expect(queryTool?.description).toContain('invalid_cursor')
      expect(queryInputSchemaText).not.toContain('responseFormat')
    })

    it('describes bounded specification-item pagination and continuation', () => {
      const tool = getTool('requirements_get_specification_items')

      expect(tool).toBeDefined()
      expect(tool?.description).toContain('bounded')
      expect(tool?.description).toContain('pagination.nextCursor')
      expect(tool?.description).toContain('invalid_cursor')
      expect(tool?.description).toContain('kind === "library"')
      expect(tool?.description).toContain('Use itemRef for mixed-item actions')
      const inputSchema = JSON.stringify(tool?.inputSchema)
      const outputSchema = JSON.stringify(tool?.outputSchema)
      expect(inputSchema).toContain('cursor')
      expect(inputSchema).toContain('maximum":100')
      expect(inputSchema).toContain('specificationItemStatusIds')
      expect(inputSchema).toContain('requirementPackageIds')
      expect(inputSchema).toContain('qualityCharacteristicIds')
      expect(outputSchema).toContain('pagination')
      expect(outputSchema).toContain('nextCursor')
      expect(outputSchema).toContain('itemRef')
      expect(outputSchema).not.toContain('total')
    })

    it('describes import schema and instruction artifacts', async () => {
      const schemaTool = getTool('requirements_get_import_schema')
      const instructionTool = getTool('requirements_get_import_instruction')

      expect(schemaTool).toBeDefined()
      expect(schemaTool?.description).toContain('mandatory machine contract')
      expect(schemaTool?.description).toContain('Kravimportfil')
      expect(JSON.stringify(schemaTool?.inputSchema)).not.toContain('locale')
      expect(JSON.stringify(schemaTool?.outputSchema)).toContain(
        'Canonical requirement import JSON Schema object',
      )

      expect(instructionTool).toBeDefined()
      expect(instructionTool?.description).toContain('Importinstruktion')
      expect(instructionTool?.description).toContain(
        'does not override or replace the schema',
      )
      expect(instructionTool?.description).toContain('destination is required')
      const instructionInputSchemaText = JSON.stringify(
        instructionTool?.inputSchema,
      )
      expect(instructionInputSchemaText).toContain('destination')
      expect(instructionInputSchemaText).toContain('requirements_library')
      expect(instructionInputSchemaText).toContain('requirements_specification')
      expect(instructionInputSchemaText).not.toContain('areaId')
      expect(JSON.stringify(instructionTool?.outputSchema)).toContain(
        'importInstruction',
      )
    })

    it('describes MCP import and reference management workflows', async () => {
      const importTool = getTool('requirements_manage_import')
      const needsTool = getTool('requirements_manage_needs_reference')
      const normTool = getTool('requirements_manage_norm_reference')

      expect(importTool).toBeDefined()
      expect(importTool?.description).toContain('list_destinations')
      expect(importTool?.description).toContain(
        'requirements_manage_needs_reference',
      )
      expect(importTool?.description).toContain('needsReferenceId')
      expect(importTool?.description).toContain(
        'Ask the user before creating missing needs references',
      )
      expect(importTool?.description).toContain(
        'MCP has no human import-review step',
      )
      expect(importTool?.description).toContain('validationToken')
      expect(importTool?.description).toContain(
        'Validation sessions are immutable after validate',
      )
      expect(importTool?.description).toContain('principal-bound')
      expect(importTool?.description).toContain(
        'from the same authenticated principal',
      )
      expect(importTool?.description).toContain(
        'successful creations per fixed 10-minute principal window',
      )
      expect(importTool?.description).toContain('globally reserved storage')
      expect(importTool?.description).toContain('corrected Kravimportfil')
      expect(importTool?.description).toContain(
        'does not do generic duplicate detection',
      )
      expect(importTool?.description).toContain('warning rows are importable')
      expect(JSON.stringify(importTool?.inputSchema)).toContain(
        'search_destinations',
      )
      expect(JSON.stringify(importTool?.inputSchema)).toContain(
        'inspect_validation',
      )
      const importOutputSchemaText = JSON.stringify(importTool?.outputSchema)
      expect(importOutputSchemaText).toContain('validationToken')
      expect(importOutputSchemaText).toContain('specificationCode')
      expect(importOutputSchemaText).toContain('needsReferenceProposals')

      expect(needsTool).toBeDefined()
      expect(needsTool?.description).toContain('specificationId')
      expect(needsTool?.description).toContain(
        'requirements[].needsReferenceId',
      )
      expect(needsTool?.description).toContain(
        'Ask the user before calling create',
      )
      expect(needsTool?.description).toContain(
        'importing without the needs-reference link',
      )
      const needsInputSchemaText = JSON.stringify(needsTool?.inputSchema)
      expect(needsInputSchemaText).toContain('create')
      expect(needsInputSchemaText).toContain('get')
      expect(needsInputSchemaText).toContain('needsReferenceId')
      expect(needsInputSchemaText).toContain('specificationId')
      const needsOutputSchemaText = JSON.stringify(needsTool?.outputSchema)
      expect(needsOutputSchemaText).toContain('description')
      expect(needsOutputSchemaText).toContain('linkedItemCount')
      expect(needsOutputSchemaText).toContain('match')

      expect(normTool).toBeDefined()
      expect(normTool?.description).toContain('list_connected_requirement_ids')
      expect(normTool?.description).toContain('no connected krav rows')
      expect(normTool?.description).toContain('Archived norm references')
      const normInputSchemaText = JSON.stringify(normTool?.inputSchema)
      expect(normInputSchemaText).toContain('create')
      expect(normInputSchemaText).toContain('get')
      expect(normInputSchemaText).toContain('list_connected_requirement_ids')
      expect(normInputSchemaText).toContain('normReferenceId')
      const normOutputSchemaText = JSON.stringify(normTool?.outputSchema)
      expect(normOutputSchemaText).toContain('match')
      expect(normOutputSchemaText).toContain('requirements')
      expect(normOutputSchemaText).toContain('uniqueId')
      expect(normOutputSchemaText).toContain('norm_reference_id_exists')
      expect(normOutputSchemaText).toContain(
        'norm_reference_id_generation_exhausted',
      )
    })

    it('describes specification copy paths for MCP clients', async () => {
      const specificationIdCopyPath =
        'requirements_list_specifications.specifications[].specificationId -> specificationId'
      const addRequirementIdsCopyPath =
        'requirements_query_catalog.result[].id -> requirementIds'
      const removeRequirementIdsCopyPath =
        'requirements_get_specification_items.items[] where kind'
      const needsReferenceIdText = 'needsReferenceId'
      const needsReferenceDescriptionText = 'needsReferenceDescription'

      const listSpecificationsTool = getTool('requirements_list_specifications')
      const getSpecificationItemsTool = getTool(
        'requirements_get_specification_items',
      )
      const addToSpecificationTool = getTool(
        'requirements_add_to_specification',
      )
      const removeFromSpecificationTool = getTool(
        'requirements_remove_from_specification',
      )

      expect(listSpecificationsTool?.description).toContain(
        specificationIdCopyPath,
      )
      expect(getSpecificationItemsTool?.description).toContain(
        specificationIdCopyPath,
      )
      expect(addToSpecificationTool?.description).toContain(
        specificationIdCopyPath,
      )
      expect(addToSpecificationTool?.description).toContain(
        addRequirementIdsCopyPath,
      )
      expect(addToSpecificationTool?.description).toContain(
        needsReferenceIdText,
      )
      expect(addToSpecificationTool?.description).toContain(
        needsReferenceDescriptionText,
      )
      expect(removeFromSpecificationTool?.description).toContain(
        specificationIdCopyPath,
      )
      expect(removeFromSpecificationTool?.description).toContain(
        removeRequirementIdsCopyPath,
      )

      const getSpecificationItemsInputSchemaText = JSON.stringify(
        getSpecificationItemsTool?.inputSchema,
      )
      const addToSpecificationInputSchemaText = JSON.stringify(
        addToSpecificationTool?.inputSchema,
      )
      const removeFromSpecificationInputSchemaText = JSON.stringify(
        removeFromSpecificationTool?.inputSchema,
      )

      expect(getSpecificationItemsInputSchemaText).toContain(
        specificationIdCopyPath,
      )
      expect(addToSpecificationInputSchemaText).toContain(
        specificationIdCopyPath,
      )
      expect(addToSpecificationInputSchemaText).toContain(
        addRequirementIdsCopyPath,
      )
      expect(addToSpecificationInputSchemaText).toContain(needsReferenceIdText)
      expect(addToSpecificationInputSchemaText).toContain(
        needsReferenceDescriptionText,
      )
      expect(removeFromSpecificationInputSchemaText).toContain(
        specificationIdCopyPath,
      )
      expect(removeFromSpecificationInputSchemaText).toContain(
        removeRequirementIdsCopyPath,
      )
    })

    it('describes requirements_get_requirement history edit tokens', async () => {
      const getRequirementTool = getTool('requirements_get_requirement')

      expect(getRequirementTool).toBeDefined()
      expect(getRequirementTool?.description).toContain('view: "history"')
      const getRequirementInputSchemaText = JSON.stringify(
        getRequirementTool?.inputSchema,
      )
      expect(getRequirementInputSchemaText).toContain('history')
      expect(getRequirementInputSchemaText).toContain('before editing')
      const getRequirementOutputSchemaText = JSON.stringify(
        getRequirementTool?.outputSchema,
      )
      expect(getRequirementOutputSchemaText).toContain('revisionToken')
      expect(getRequirementOutputSchemaText).toContain('baseRevisionToken')
    })

    it('describes requirements_manage_requirement create and edit inputs', async () => {
      const manageTool = getTool('requirements_manage_requirement')

      expect(manageTool).toBeDefined()
      expect(manageTool?.description).toContain('requirement.baseVersionId')
      expect(manageTool?.description).toContain('requirement.baseRevisionToken')
      expect(manageTool?.description).toContain('operation "create"')
      expect(manageTool?.description).toContain('requirement.areaId')
      expect(manageTool?.description).toContain('requirement.description')
      expect(manageTool?.description).toContain('view: "history"')
      expect(manageTool?.description).toContain(
        `up to ${ARRAY_INPUT_MAX_ITEMS} unique IDs`,
      )
      const manageInputSchemaText = JSON.stringify(manageTool?.inputSchema)
      expect(manageInputSchemaText).toContain('For create')
      expect(manageInputSchemaText).toContain('acceptanceCriteria')
      expect(manageInputSchemaText).toContain('requirement.versions[0].id')
      expect(manageInputSchemaText).toContain(
        'requirement.versions[0].revisionToken',
      )
      const manageInputSchema = JSON.parse(manageInputSchemaText) as {
        properties: {
          requirement: {
            properties: {
              normReferenceIds: { maxItems: number }
              requirementPackageIds: { maxItems: number }
            }
          }
        }
      }
      expect(
        manageInputSchema.properties.requirement.properties.normReferenceIds
          .maxItems,
      ).toBe(ARRAY_INPUT_MAX_ITEMS)
      expect(
        manageInputSchema.properties.requirement.properties
          .requirementPackageIds.maxItems,
      ).toBe(ARRAY_INPUT_MAX_ITEMS)
      const manageOutputSchemaText = JSON.stringify(manageTool?.outputSchema)
      expect(manageOutputSchemaText).toContain('draftRequirementVersion')
      expect(manageOutputSchemaText).toContain('requirement')
      expect(manageOutputSchemaText).toContain('requirementUniqueId')
      expect(manageOutputSchemaText).toContain('versionNumber')
    })

    it('describes requirements_transition_requirement revision output', async () => {
      const transitionTool = getTool('requirements_transition_requirement')

      expect(transitionTool).toBeDefined()
      expect(transitionTool?.description).toContain('rotates the version')
      expect(transitionTool?.description).toContain(
        'support reference and UTC timestamp',
      )
      expect(JSON.stringify(transitionTool?.outputSchema)).toContain(
        'revisionToken',
      )
    })

    it('describes requirements_graduate_local_requirement copy-only behavior', async () => {
      const graduateTool = getTool('requirements_graduate_local_requirement')

      expect(graduateTool).toBeDefined()
      expect(graduateTool?.description).toContain('Copy a unique requirement')
      expect(graduateTool?.description).toContain(
        'regardless of its usage status',
      )
      expect(graduateTool?.description).toContain(
        'source unique requirement remains unchanged',
      )
      expect(graduateTool?.description).toContain(
        'requirements_list_graduation_target_areas',
      )
      const graduateInputSchemaText = JSON.stringify(graduateTool?.inputSchema)
      expect(graduateInputSchemaText).toContain('localRequirementId')
      expect(graduateInputSchemaText).toContain('requirementAreaId')
      expect(JSON.stringify(graduateTool?.outputSchema)).toContain(
        'requirementViewUri',
      )
    })

    it('describes requirements_list_graduation_target_areas output', async () => {
      const tool = getTool('requirements_list_graduation_target_areas')

      expect(tool).toBeDefined()
      expect(tool?.description).toContain('areas[].id')
      expect(tool?.description).toContain(
        'requirements_graduate_local_requirement',
      )
      expect(JSON.stringify(tool?.inputSchema)).toContain('localRequirementId')
      expect(JSON.stringify(tool?.outputSchema)).toContain('prefix')
    })

    it('describes requirements_list_improvement_suggestions output', async () => {
      const listSuggestionsTool = getTool(
        'requirements_list_improvement_suggestions',
      )

      expect(listSuggestionsTool).toBeDefined()
      expect(JSON.stringify(listSuggestionsTool?.outputSchema)).toContain(
        'suggestions',
      )
      expect(JSON.stringify(listSuggestionsTool?.outputSchema)).toContain(
        'implementation',
      )
      expect(JSON.stringify(listSuggestionsTool?.outputSchema)).toContain(
        'statusNameEn',
      )
    })

    it('describes requirements_manage_improvement_suggestion resolution input', async () => {
      const manageSuggestionTool = getTool(
        'requirements_manage_improvement_suggestion',
      )

      expect(manageSuggestionTool).toBeDefined()
      const manageSuggestionInputSchemaText = JSON.stringify(
        manageSuggestionTool?.inputSchema,
      )
      expect(manageSuggestionInputSchemaText).toContain('resolutionMotivation')
      expect(manageSuggestionInputSchemaText).toContain(
        'implementingRequirementVersionId',
      )
      expect(manageSuggestionInputSchemaText).toContain('attach_implementation')
      expect(JSON.stringify(manageSuggestionTool?.outputSchema)).toContain(
        'result',
      )
    })
  })

  it('serves the requirement detail resource', async () => {
    const { client, transport } = await createClient()
    const resource = await client.readResource({
      uri: 'requirements://requirement/INT0001?version=2',
    })
    const fakeService = serviceState.getService.mock.results[0]?.value
    const firstResource =
      'contents' in resource ? resource.contents[0] : undefined
    const text =
      firstResource && 'text' in firstResource ? firstResource.text : undefined
    expect(text).toContain('"uniqueId": "INT0001"')
    expect(fakeService.getRequirement).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        uniqueId: 'INT0001',
        versionNumber: 2,
        view: 'version',
      }),
    )

    const viewResource = await client.readResource({
      uri: 'ui://requirements/requirement-detail/INT0001?version=2',
    })
    const firstViewResource =
      'contents' in viewResource ? viewResource.contents[0] : undefined
    const viewText =
      firstViewResource && 'text' in firstViewResource
        ? firstViewResource.text
        : undefined
    expect(viewText).toContain('<!doctype html>')
    expect(viewText).toContain('MCP Requirement View')
    expect(viewText).toContain('Requirement text')
    expect(viewText).toContain('References')
    expect(viewText).toContain('Used in specification')
    expect(viewText).toContain('>2<')
    expect(fakeService.getRequirement).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        uniqueId: 'INT0001',
        versionNumber: 2,
        view: 'version',
      }),
    )

    await client.close()
    await transport.close()
  })

  it('enforces requested-version visibility through MCP HTTP and the shared service', async () => {
    const { createRequirementsService } = await vi.importActual<
      typeof import('@/lib/requirements/service')
    >('@/lib/requirements/service')
    serviceState.getService.mockReturnValue(
      createRequirementsService(createRequirementVersionDatabase(), {
        logger: { info: vi.fn(), error: vi.fn() },
      }),
    )
    const verifyToken = vi.mocked(verifyMcpBearerToken)
    const originalVerification = verifyToken.getMockImplementation()
    if (!originalVerification)
      throw new Error('Token verification fixture is required')
    verifyToken.mockImplementation(async (...args) => {
      const verified = await originalVerification(...args)
      return { ...verified, actor: { ...verified.actor, roles: [] } }
    })
    const { client, transport } = await createClient()
    try {
      const draft = await client.callTool({
        name: 'requirements_get_requirement',
        arguments: { id: 11, view: 'version', versionNumber: 2 },
      })
      expect(draft.isError).toBe(true)
      expect(draft.content).toEqual([
        {
          type: 'text',
          text: 'Error: Requirement area author assignment is required',
        },
      ])
      expect(JSON.stringify(draft)).not.toContain('Confidential')

      const published = await client.callTool({
        name: 'requirements_get_requirement',
        arguments: { id: 11, view: 'version', versionNumber: 1 },
      })
      expect(published.isError).not.toBe(true)
      expect(published.structuredContent).toMatchObject({
        requirement: {
          versions: [{ versionNumber: 1, description: 'Published baseline' }],
        },
      })
      expect(JSON.stringify(published)).not.toContain('Confidential')
    } finally {
      verifyToken.mockImplementation(originalVerification)
      await client.close()
      await transport.close()
    }
  })

  it('returns app metadata and resource links on get_requirement', async () => {
    const { client, transport } = await createClient()

    const result = await client.callTool({
      arguments: {
        uniqueId: 'INT0001',
        view: 'detail',
      },
      name: 'requirements_get_requirement',
    })

    expect(result.isError).not.toBe(true)
    expect(result._meta).toMatchObject({
      'openai/outputTemplate':
        'ui://requirements/requirement-detail/INT0001?version=2',
    })
    const content = result.content as Array<{
      type: string
      uri?: string
    }>
    expect(content).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'resource_link',
          uri: 'ui://requirements/requirement-detail/INT0001?version=2',
        }),
      ]),
    )

    await client.close()
    await transport.close()
  })

  it('returns unversioned resource links when requirement detail has no version', async () => {
    const fakeService = createFakeService()
    const payload = await fakeService.getRequirement()
    fakeService.getRequirement.mockResolvedValue({
      ...payload,
      requirement: { ...payload.requirement, versions: [] },
      requirementResourceUri: 'requirements://requirement/EMPTY001',
      requirementViewUri: 'ui://requirements/requirement-detail/EMPTY001',
      version: undefined,
    } as never)
    const server = createKravhanteringMcpServer(
      fakeService as never,
      new Request('https://example.test/api/mcp'),
    )
    const { client } = await createInMemoryClient(server)

    const result = await client.callTool({
      arguments: { uniqueId: 'EMPTY001', view: 'detail' },
      name: 'requirements_get_requirement',
    })

    expect(result.content).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'resource_link',
          uri: 'requirements://requirement/INT0001',
        }),
        expect.objectContaining({
          type: 'resource_link',
          uri: 'ui://requirements/requirement-detail/INT0001',
        }),
      ]),
    )

    await Promise.allSettled([client.close(), server.close()])
  })

  it('passes requirements filters and sorting through the MCP catalog schema', async () => {
    const { client, transport } = await createClient()
    const fakeService = serviceState.getService.mock.results[0]?.value

    const result = await client.callTool({
      arguments: {
        catalog: 'requirements',
        normReferenceIds: [4],
        operation: 'list',
        priorityLevelIds: [2],
        locale: 'en',
        limit: 25,
        sortBy: 'priorityLevel',
        sortDirection: 'desc',
        requirementPackageIds: [3],
      },
      name: 'requirements_query_catalog',
    })

    expect(result.isError).not.toBe(true)
    expect(fakeService.queryCatalog).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        normReferenceIds: [4],
        limit: 25,
        operation: 'list',
        priorityLevelIds: [2],
        sortBy: 'priorityLevel',
        sortDirection: 'desc',
        requirementPackageIds: [3],
      }),
    )

    await client.close()
    await transport.close()
  })

  it('bounds requirements catalog filter IDs before query delegation', async () => {
    const { client, transport } = await createClient()
    const fakeService = serviceState.getService.mock.results[0]?.value
    const maximumFilterIds = Array.from(
      { length: ARRAY_INPUT_MAX_ITEMS },
      (_, index) => index + 1,
    )

    const maximumResult = await client.callTool({
      arguments: {
        areaIds: maximumFilterIds,
        catalog: 'requirements',
        categoryIds: maximumFilterIds,
        normReferenceIds: maximumFilterIds,
        operation: 'list',
        priorityLevelIds: maximumFilterIds,
        qualityCharacteristicIds: maximumFilterIds,
        requirementPackageIds: maximumFilterIds,
        statuses: maximumFilterIds,
        typeIds: maximumFilterIds,
      },
      name: 'requirements_query_catalog',
    })
    const overMaximumResult = await client.callTool({
      arguments: {
        areaIds: [...maximumFilterIds, ARRAY_INPUT_MAX_ITEMS + 1],
        catalog: 'requirements',
        operation: 'list',
      },
      name: 'requirements_query_catalog',
    })
    const duplicateResult = await client.callTool({
      arguments: {
        catalog: 'requirements',
        operation: 'list',
        statuses: [1, 1],
      },
      name: 'requirements_query_catalog',
    })

    expect(maximumResult.isError).not.toBe(true)
    expect(overMaximumResult.isError).toBe(true)
    expect(duplicateResult.isError).toBe(true)
    expect(fakeService.queryCatalog).toHaveBeenCalledTimes(1)
    expect(fakeService.queryCatalog).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ areaIds: maximumFilterIds }),
    )

    await client.close()
    await transport.close()
  })

  it('returns the canonical import schema as structured content', async () => {
    const { client, transport } = await createClient()
    const fakeService = serviceState.getService.mock.results[0]?.value

    const result = await client.callTool({
      arguments: {},
      name: 'requirements_get_import_schema',
    })

    expect(result.isError).not.toBe(true)
    expect(result.content).toEqual([
      expect.objectContaining({
        text: 'Requirement import JSON Schema returned in structuredContent.',
        type: 'text',
      }),
    ])
    expect(result.structuredContent).toMatchObject({
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      properties: {
        schemaVersion: {
          const: REQUIREMENTS_IMPORT_SCHEMA_VERSION,
        },
      },
      required: ['schemaVersion', 'requirements'],
      title: 'Requirements import',
    })
    const schemaProperties = (
      result.structuredContent as { properties?: Record<string, unknown> }
    ).properties
    expect(schemaProperties).not.toHaveProperty('areaId')
    expect(schemaProperties).not.toHaveProperty('specificationId')
    expect(fakeService.getImportSchema).toHaveBeenCalledWith(
      expect.anything(),
      { locale: 'en' },
    )

    await client.close()
    await transport.close()
  })

  it('returns the canonical import instruction as structured content', async () => {
    const { client, transport } = await createClient()
    const fakeService = serviceState.getService.mock.results[0]?.value

    const result = await client.callTool({
      arguments: {
        destination: {
          kind: 'requirements_library',
        },
      },
      name: 'requirements_get_import_instruction',
    })

    expect(result.isError).not.toBe(true)
    expect(result.content).toEqual([
      expect.objectContaining({
        text: 'Requirement import instruction returned in structuredContent.importInstruction.',
        type: 'text',
      }),
    ])
    expect(result.structuredContent).toEqual({
      importInstruction: '# Create JSON for requirements import',
    })
    expect(fakeService.getImportInstruction).toHaveBeenCalledWith(
      expect.anything(),
      {
        destination: {
          kind: 'requirements_library',
        },
        locale: 'en',
      },
    )

    await client.close()
    await transport.close()
  })

  it('rejects import instruction calls without destination before service delegation', async () => {
    const { client, transport } = await createClient()
    const fakeService = serviceState.getService.mock.results[0]?.value

    const result = await client.callTool({
      arguments: {},
      name: 'requirements_get_import_instruction',
    })

    expect(result.isError).toBe(true)
    expect(JSON.stringify(result.content)).toContain('destination')
    expect(fakeService.getImportInstruction).not.toHaveBeenCalled()

    await client.close()
    await transport.close()
  })

  it('passes destination to the canonical import instruction tool', async () => {
    const { client, transport } = await createClient()
    const fakeService = serviceState.getService.mock.results[0]?.value

    const result = await client.callTool({
      arguments: {
        destination: {
          kind: 'requirements_specification',
          specificationId: 8,
        },
        locale: 'sv',
      },
      name: 'requirements_get_import_instruction',
    })

    expect(result.isError).not.toBe(true)
    expect(fakeService.getImportInstruction).toHaveBeenCalledWith(
      expect.anything(),
      {
        destination: {
          kind: 'requirements_specification',
          specificationId: 8,
        },
        locale: 'sv',
      },
    )

    await client.close()
    await transport.close()
  })

  it('gets a norm reference through MCP by numeric id', async () => {
    const { client, transport } = await createClient()
    const fakeService = serviceState.getService.mock.results[0]?.value
    fakeService.manageNormReference.mockResolvedValueOnce({
      normReference: {
        createdAt: '2026-01-01T00:00:00.000Z',
        id: 7,
        isArchived: true,
        issuer: 'ISO',
        name: 'ISO 27001',
        normReferenceId: 'ISO-27001',
        reference: 'ISO/IEC 27001:2022',
        type: 'Standard',
        updatedAt: '2026-01-02T00:00:00.000Z',
        uri: null,
        version: '2022',
      },
    })

    const result = await client.callTool({
      arguments: {
        id: 7,
        operation: 'get',
      },
      name: 'requirements_manage_norm_reference',
    })

    expect(result.isError).not.toBe(true)
    expect(result.content).toEqual([
      expect.objectContaining({
        text: 'Norm reference returned in structuredContent.normReference.',
        type: 'text',
      }),
    ])
    expect(result.structuredContent).toMatchObject({
      normReference: {
        id: 7,
        isArchived: true,
        normReferenceId: 'ISO-27001',
      },
    })
    expect(fakeService.manageNormReference).toHaveBeenCalledWith(
      expect.anything(),
      {
        id: 7,
        operation: 'get',
      },
    )

    await client.close()
    await transport.close()
  })

  it('returns a structured conflict for an explicit duplicate norm-reference ID', async () => {
    const { client, transport } = await createClient()
    const fakeService = serviceState.getService.mock.results[0]?.value
    fakeService.manageNormReference.mockRejectedValueOnce(
      new RequirementsServiceError(
        'conflict',
        'Norm reference ID already exists',
        { reason: 'norm_reference_id_exists' },
      ),
    )

    const result = await client.callTool({
      arguments: {
        issuer: 'ISO',
        name: 'ISO 27001',
        normReferenceId: 'ISO-27001',
        operation: 'create',
        reference: 'ISO/IEC 27001:2022',
        type: 'Standard',
      },
      name: 'requirements_manage_norm_reference',
    })

    expect(result.isError).toBe(true)
    expect(result.content).toEqual([
      expect.objectContaining({
        text: 'Error: Norm reference ID already exists',
        type: 'text',
      }),
    ])
    expect(result.structuredContent).toEqual({
      error: {
        code: 'conflict',
        reason: 'norm_reference_id_exists',
      },
    })

    await client.close()
    await transport.close()
  })

  it('lists connected library requirement IDs through MCP', async () => {
    const { client, transport } = await createClient()
    const fakeService = serviceState.getService.mock.results[0]?.value
    fakeService.manageNormReference.mockResolvedValueOnce({
      requirements: [
        { id: 2, uniqueId: 'REQ-0002' },
        { id: 10, uniqueId: 'REQ-0010' },
      ],
    })

    const result = await client.callTool({
      arguments: {
        normReferenceId: 'ISO-27001',
        operation: 'list_connected_requirement_ids',
      },
      name: 'requirements_manage_norm_reference',
    })

    expect(result.isError).not.toBe(true)
    expect(result.content).toEqual([
      expect.objectContaining({
        text: 'Connected requirement IDs returned in structuredContent.requirements.',
        type: 'text',
      }),
    ])
    expect(result.structuredContent).toEqual({
      requirements: [
        { id: 2, uniqueId: 'REQ-0002' },
        { id: 10, uniqueId: 'REQ-0010' },
      ],
    })
    expect(fakeService.manageNormReference).toHaveBeenCalledWith(
      expect.anything(),
      {
        normReferenceId: 'ISO-27001',
        operation: 'list_connected_requirement_ids',
      },
    )

    await client.close()
    await transport.close()
  })

  it('rejects ambiguous norm-reference selectors before service delegation', async () => {
    const { client, transport } = await createClient()
    const fakeService = serviceState.getService.mock.results[0]?.value

    const result = await client.callTool({
      arguments: {
        id: 7,
        normReferenceId: 'ISO-27001',
        operation: 'get',
      },
      name: 'requirements_manage_norm_reference',
    })

    expect(result.isError).toBe(true)
    expect(result.content).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: expect.stringContaining(
            'Provide exactly one of id or normReferenceId',
          ),
        }),
      ]),
    )
    expect(fakeService.manageNormReference).not.toHaveBeenCalled()

    await client.close()
    await transport.close()
  })

  it('creates a needs reference through MCP for a specification', async () => {
    const { client, transport } = await createClient()
    const fakeService = serviceState.getService.mock.results[0]?.value
    fakeService.manageNeedsReference.mockResolvedValueOnce({
      needsReference: {
        createdAt: '2026-07-05T10:00:00.000Z',
        description: 'Access management work',
        id: 12,
        libraryItemCount: 0,
        linkedItemCount: 0,
        specificationLocalRequirementCount: 0,
        text: 'IAM-42',
        updatedAt: '2026-07-05T10:00:00.000Z',
      },
    })

    const result = await client.callTool({
      arguments: {
        description: 'Access management work',
        operation: 'create',
        specificationId: 7,
        text: 'IAM-42',
      },
      name: 'requirements_manage_needs_reference',
    })

    expect(result.isError).not.toBe(true)
    expect(result.structuredContent).toMatchObject({
      needsReference: {
        description: 'Access management work',
        id: 12,
        text: 'IAM-42',
      },
    })
    expect(fakeService.manageNeedsReference).toHaveBeenCalledWith(
      expect.anything(),
      {
        description: 'Access management work',
        operation: 'create',
        specificationId: 7,
        text: 'IAM-42',
      },
    )

    await client.close()
    await transport.close()
  })

  it('passes existing or new needs-reference inputs through add-to-specification', async () => {
    const { client, transport } = await createClient()
    const fakeService = serviceState.getService.mock.results[0]?.value

    const result = await client.callTool({
      arguments: {
        needsReferenceDescription: 'Access management work',
        needsReferenceText: 'IAM-42',
        requirementIds: [1],
        responseFormat: 'json',
        specificationId: 7,
      },
      name: 'requirements_add_to_specification',
    })

    expect(result.isError).not.toBe(true)
    expect(fakeService.addToSpecification).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        needsReferenceDescription: 'Access management work',
        needsReferenceId: undefined,
        needsReferenceText: 'IAM-42',
        requirementIds: [1],
        responseFormat: 'json',
        specificationId: 7,
      }),
    )

    await client.close()
    await transport.close()
  })

  it('documents Included-only removal and reports a service status conflict as a failed tool call', async () => {
    const { client, transport } = await createClient()
    const fakeService = serviceState.getService.mock.results[0]?.value
    fakeService.removeFromSpecification.mockRejectedValueOnce(
      conflictError(
        'Requirements can only be removed when usage status is Included',
        { reason: 'removal_requires_included' },
      ),
    )
    const inventory = await client.listTools()
    expect(
      inventory.tools.find(
        tool => tool.name === 'requirements_remove_from_specification',
      )?.description,
    ).toContain('usage status Included (specificationItemStatusId 1)')
    const result = await client.callTool({
      name: 'requirements_remove_from_specification',
      arguments: { specificationId: 7, requirementIds: [1] },
    })
    expect(result.isError).toBe(true)
    expect(JSON.stringify(result)).toContain('Included')
    await client.close()
    await transport.close()
  })

  it('rejects empty requirement IDs and unsupported locales before specification mutation delegation', async () => {
    const { client, transport } = await createClient()
    const fakeService = serviceState.getService.mock.results[0]?.value

    for (const name of [
      'requirements_add_to_specification',
      'requirements_remove_from_specification',
    ]) {
      const emptyIds = await client.callTool({
        arguments: {
          requirementIds: [],
          specificationId: 7,
        },
        name,
      })
      expect(emptyIds.isError).toBe(true)

      const unsupportedLocale = await client.callTool({
        arguments: {
          locale: 'da',
          requirementIds: [1],
          specificationId: 7,
        },
        name,
      })
      expect(unsupportedLocale.isError).toBe(true)
    }

    expect(fakeService.addToSpecification).not.toHaveBeenCalled()
    expect(fakeService.removeFromSpecification).not.toHaveBeenCalled()

    await client.close()
    await transport.close()
  })

  it.each([
    {
      serviceMethod: 'addToSpecification',
      toolName: 'requirements_add_to_specification',
    },
    {
      serviceMethod: 'removeFromSpecification',
      toolName: 'requirements_remove_from_specification',
    },
  ] as const)(
    'bounds unique requirement IDs before $toolName mutation delegation',
    async ({ serviceMethod, toolName }) => {
      const { client, transport } = await createClient()
      const fakeService = serviceState.getService.mock.results[0]?.value
      const maximumRequirementIds = Array.from(
        { length: ARRAY_INPUT_MAX_ITEMS },
        (_, index) => index + 1,
      )

      const maximumResult = await client.callTool({
        arguments: {
          requirementIds: maximumRequirementIds,
          specificationId: 7,
        },
        name: toolName,
      })
      const overMaximumResult = await client.callTool({
        arguments: {
          requirementIds: [...maximumRequirementIds, ARRAY_INPUT_MAX_ITEMS + 1],
          specificationId: 7,
        },
        name: toolName,
      })
      const duplicateResult = await client.callTool({
        arguments: {
          requirementIds: [1, 1],
          specificationId: 7,
        },
        name: toolName,
      })

      expect(maximumResult.isError).not.toBe(true)
      expect(overMaximumResult.isError).toBe(true)
      expect(duplicateResult.isError).toBe(true)
      expect(fakeService[serviceMethod]).toHaveBeenCalledTimes(1)
      expect(fakeService[serviceMethod]).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ requirementIds: maximumRequirementIds }),
      )

      await client.close()
      await transport.close()
    },
  )

  it('returns skipped unpublished requirement IDs from add-to-specification', async () => {
    const { client, transport } = await createClient()
    const fakeService = serviceState.getService.mock.results[0]?.value
    fakeService.addToSpecification.mockResolvedValueOnce({
      addedCount: 1,
      message: 'Requirement added to specification',
      skippedCount: 1,
      skippedIds: [2],
    })

    const result = await client.callTool({
      arguments: {
        requirementIds: [1, 2],
        responseFormat: 'json',
        specificationId: 7,
      },
      name: 'requirements_add_to_specification',
    })

    expect(result.isError).not.toBe(true)
    expect(result.structuredContent).toMatchObject({
      addedCount: 1,
      skippedCount: 1,
      skippedIds: [2],
    })

    await client.close()
    await transport.close()
  })

  it('graduates a specification-local requirement through MCP and returns links', async () => {
    const { client, transport } = await createClient()
    const fakeService = serviceState.getService.mock.results[0]?.value

    const result = await client.callTool({
      arguments: {
        localRequirementId: 12,
        requirementAreaId: 2,
        specificationId: 7,
      },
      name: 'requirements_graduate_local_requirement',
    })

    expect(result.isError).not.toBe(true)
    expect(result._meta).toMatchObject({
      'openai/outputTemplate':
        'ui://requirements/requirement-detail/SEC0001?version=1',
    })
    expect(
      fakeService.graduateSpecificationLocalRequirement,
    ).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        localRequirementId: 12,
        requirementAreaId: 2,
        specificationId: 7,
      }),
    )
    expect(result.content).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'resource_link',
          uri: 'requirements://requirement/SEC0001?version=1',
        }),
        expect.objectContaining({
          type: 'resource_link',
          uri: 'ui://requirements/requirement-detail/SEC0001?version=1',
        }),
      ]),
    )

    await client.close()
    await transport.close()
  })

  it('lists graduation target requirement areas through MCP', async () => {
    const { client, transport } = await createClient()
    const fakeService = serviceState.getService.mock.results[0]?.value

    const result = await client.callTool({
      arguments: {
        localRequirementId: 12,
        responseFormat: 'json',
        specificationId: 7,
      },
      name: 'requirements_list_graduation_target_areas',
    })

    expect(result.isError).not.toBe(true)
    expect(fakeService.listGraduationTargetAreas).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        localRequirementId: 12,
        responseFormat: 'json',
        specificationId: 7,
      }),
    )
    expect(result.structuredContent).toMatchObject({
      areas: [{ id: 2, name: 'Security', prefix: 'SEC' }],
    })

    await client.close()
    await transport.close()
  })

  it('returns unexpected tool errors as generic isError results', async () => {
    const fakeService = createFakeService()
    fakeService.getRequirement.mockRejectedValueOnce(
      new Error(
        'SELECT * FROM users; Authorization: Bearer secret-token; stack trace',
      ),
    )
    serviceState.getService.mockReturnValue(fakeService)

    const { client, transport } = await createClient()
    const result = await client.callTool({
      arguments: {
        uniqueId: 'INT0001',
      },
      name: 'requirements_get_requirement',
    })

    expect(result.isError).toBe(true)
    const content = result.content as Array<{
      text?: string
      type: string
    }>
    expect(content[0]).toMatchObject({
      text: 'Error: An internal error occurred',
      type: 'text',
    })
    expect(content[0]?.text).not.toContain('secret-token')
    expect(content[0]?.text).not.toContain('SELECT')

    await client.close()
    await transport.close()
  })

  it('returns SQL failures with the reference that locates restricted diagnostics', async () => {
    const fakeService = createFakeService()
    fakeService.getRequirement.mockRejectedValueOnce(
      Object.assign(new Error('Invalid object name missing_requirements'), {
        name: 'QueryFailedError',
        driverError: { number: 208 },
      }),
    )
    serviceState.getService.mockReturnValue(fakeService)
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { client, transport } = await createClient()
    try {
      await client.listTools()
      const result = await client.callTool({
        arguments: { uniqueId: 'INT0001' },
        name: 'requirements_get_requirement',
      })
      expect(result.isError).toBe(true)
      const diagnostic = JSON.parse(log.mock.calls[0][0])
      expect(result.content).toEqual([
        { type: 'text', text: expect.stringContaining('Error [sql_failure]:') },
      ])
      expect(JSON.stringify(result.content)).toContain(
        diagnostic.correlation_id,
      )
      expect(JSON.stringify(result.content)).toContain(diagnostic.timestamp)
      expect(result.structuredContent).toBeUndefined()
      expect(JSON.stringify(result)).not.toContain('missing_requirements')
      expect(diagnostic).toMatchObject({
        correlation_id: expect.any(String),
        timestamp: expect.any(String),
        error: { sql: { number: 208 } },
      })
    } finally {
      log.mockRestore()
      await client.close()
      await transport.close()
    }
  })

  it('returns denial-audit persistence failures as generic isError results', async () => {
    const fakeService = createFakeService()
    fakeService.getRequirement.mockRejectedValueOnce(
      new RequirementsServiceError(
        'internal',
        'DATABASE_URL password=supersecret rejected the audit insert',
      ),
    )
    serviceState.getService.mockReturnValue(fakeService)

    const { client, transport } = await createClient()
    const result = await client.callTool({
      arguments: {
        uniqueId: 'INT0001',
      },
      name: 'requirements_get_requirement',
    })

    expect(result.isError).toBe(true)
    expect(result.content).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: 'Error: An internal error occurred',
          type: 'text',
        }),
      ]),
    )
    expect(JSON.stringify(result)).not.toContain('supersecret')
    expect(JSON.stringify(result)).not.toContain('DATABASE_URL')

    await client.close()
    await transport.close()
  })

  it('sanitizes service unavailable errors as generic isError results', async () => {
    const fakeService = createFakeService()
    fakeService.getRequirement.mockRejectedValueOnce(
      new RequirementsServiceError(
        'service_unavailable',
        'AI provider is unavailable',
      ),
    )
    serviceState.getService.mockReturnValue(fakeService)

    const { client, transport } = await createClient()
    const result = await client.callTool({
      arguments: {
        uniqueId: 'INT0001',
      },
      name: 'requirements_get_requirement',
    })

    expect(result.isError).toBe(true)
    expect(result.content).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: 'Error: An internal error occurred',
          type: 'text',
        }),
      ]),
    )

    await client.close()
    await transport.close()
  })

  it('keeps domain service errors readable as isError results', async () => {
    const fakeService = createFakeService()
    fakeService.manageRequirement.mockRejectedValueOnce(
      new RequirementsServiceError('conflict', 'Requirement has changed'),
    )
    serviceState.getService.mockReturnValue(fakeService)

    const { client, transport } = await createClient()
    const result = await client.callTool({
      arguments: {
        operation: 'edit',
        uniqueId: 'INT0001',
        requirement: {
          baseRevisionToken: '11111111-1111-4111-8111-111111111111',
          baseVersionId: 10,
          description: 'Updated description',
        },
      },
      name: 'requirements_manage_requirement',
    })

    expect(result.isError).toBe(true)
    expect(result.content).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: 'Error: Requirement has changed',
          type: 'text',
        }),
      ]),
    )

    await client.close()
    await transport.close()
  })

  it('returns stable MCP capacity retry guidance', async () => {
    const fakeService = createFakeService()
    fakeService.manageImport.mockRejectedValueOnce(importCapacityBusyError())
    serviceState.getService.mockReturnValue(fakeService)

    const { client, transport } = await createClient()
    const result = await client.callTool({
      arguments: {
        destination: { areaId: 7, kind: 'requirements_library' },
        operation: 'validate',
        payload: {
          requirements: [{ description: 'Requirement' }],
          schemaVersion: REQUIREMENTS_IMPORT_SCHEMA_VERSION,
        },
      },
      name: 'requirements_manage_import',
    })

    expect(result.isError).toBe(true)
    expect(result.content).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: expect.stringContaining('Error [import_capacity_busy]:'),
          type: 'text',
        }),
      ]),
    )

    await client.close()
    await transport.close()
  })

  it('returns invalid_cursor explicitly for specification continuation', async () => {
    const fakeService = createFakeService()
    fakeService.getSpecificationItems.mockRejectedValueOnce(
      new RequirementsServiceError(
        'invalid_cursor',
        'Invalid requirement list cursor',
      ),
    )
    serviceState.getService.mockReturnValue(fakeService)

    const { client, transport } = await createClient()
    const result = await client.callTool({
      arguments: {
        cursor: 'stale-cursor',
        specificationId: 7,
      },
      name: 'requirements_get_specification_items',
    })

    expect(result.isError).toBe(true)
    expect(result.content).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: 'Error [invalid_cursor]: Invalid requirement list cursor. Restart without cursor while retaining the normalized filters, locale, and sort.',
          type: 'text',
        }),
      ]),
    )

    await client.close()
    await transport.close()
  })

  it('omits specification items with incomplete mixed-item identity', async () => {
    const fakeService = createFakeService()
    fakeService.getSpecificationItems.mockResolvedValueOnce({
      items: [
        {
          area: null,
          id: 1,
          isArchived: false,
          uniqueId: 'INT0001',
          version: null,
        },
      ],
      message: 'Requirement applications',
      pagination: { count: 1, hasMore: false, limit: 50, nextCursor: null },
      specificationId: 7,
    })
    serviceState.getService.mockReturnValue(fakeService)

    const { client, transport } = await createClient()
    const result = await client.callTool({
      arguments: { specificationId: 7 },
      name: 'requirements_get_specification_items',
    })

    expect(result.structuredContent).toMatchObject({
      items: [],
      pagination: { count: 0 },
    })

    await client.close()
    await transport.close()
  })

  it('returns a bearer challenge and skips service creation when MCP auth fails', async () => {
    const getDatabase = vi.fn(getTestDatabase)
    vi.mocked(verifyMcpBearerToken).mockRejectedValueOnce(
      new McpAuthError('bearer_missing'),
    )

    const response = await handleRequirementsMcpRequest(
      new Request('https://example.test/api/mcp', {
        body: JSON.stringify({
          id: 1,
          jsonrpc: '2.0',
          method: 'tools/list',
        }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
      }),
      getDatabase,
    )

    expect(response.status).toBe(401)
    expect(response.headers.get('WWW-Authenticate')).toBe('Bearer')
    expect(await response.json()).toEqual({
      error: { code: -32000, message: 'Missing Bearer token.' },
      id: null,
      jsonrpc: '2.0',
    })
    expect(serviceState.getService).not.toHaveBeenCalled()
    expect(getDatabase).not.toHaveBeenCalled()
  })

  it.each([
    'hsa_id_invalid',
    'hsa_id_missing',
    'token_audience_invalid',
    'token_class_invalid',
    'token_client_invalid',
    'token_exp_invalid',
    'token_iat_invalid',
    'token_issuer_invalid',
    'token_lifetime_invalid',
    'token_scope_invalid',
    'token_subject_invalid',
    'token_verification_failed',
  ] as const)('keeps the public response stable for %s', async reason => {
    const getDatabase = vi.fn(getTestDatabase)
    vi.mocked(verifyMcpBearerToken).mockRejectedValueOnce(
      new McpAuthError(reason),
    )

    const response = await handleRequirementsMcpRequest(
      new Request('https://example.test/api/mcp'),
      getDatabase,
    )

    expect(response.status).toBe(401)
    expect(response.headers.get('WWW-Authenticate')).toBe('Bearer')
    expect(await response.json()).toEqual({
      error: { code: -32000, message: 'Invalid Bearer token.' },
      id: null,
      jsonrpc: '2.0',
    })
    expect(getDatabase).not.toHaveBeenCalled()
  })

  it('rejects unsupported HTTP methods before authentication', async () => {
    const response = await handleRequirementsMcpRequest(
      new Request('https://example.test/api/mcp', { method: 'PATCH' }),
      getTestDatabase,
    )

    expect(response.status).toBe(405)
    expect(await response.json()).toEqual({
      error: { code: -32000, message: 'Method not allowed.' },
      id: null,
      jsonrpc: '2.0',
    })
    expect(verifyMcpBearerToken).not.toHaveBeenCalled()
    expect(serviceState.getService).not.toHaveBeenCalled()
  })

  it('contains unexpected authentication failures behind a stable response', async () => {
    vi.mocked(verifyMcpBearerToken).mockRejectedValueOnce(
      new Error(
        'OIDC discovery unavailable at https://private.issuer for secret-token',
      ),
    )

    const response = await handleRequirementsMcpRequest(
      new Request('https://example.test/api/mcp'),
      getTestDatabase,
    )

    expect(response.status).toBe(500)
    expect(response.headers.get('WWW-Authenticate')).toBe('Bearer')
    const serializedResponse = JSON.stringify(await response.json())
    expect(serializedResponse).toContain('Authentication failed.')
    expect(serializedResponse).not.toMatch(
      /private\.issuer|secret-token|OIDC discovery unavailable/,
    )
    expect(serviceState.getCachedMcpRuntimeSettings).not.toHaveBeenCalled()
    expect(serviceState.getService).not.toHaveBeenCalled()
  })

  it('ignores invalid content-length values and measures the request body', async () => {
    const response = await handleRequirementsMcpRequest(
      new Request('https://example.test/api/mcp', {
        body: JSON.stringify({ id: 1, jsonrpc: '2.0', method: 'tools/list' }),
        headers: {
          accept: 'application/json, text/event-stream',
          'content-length': 'not-a-number',
          'content-type': 'application/json',
        },
        method: 'POST',
      }),
      getTestDatabase,
    )

    expect(response.status).toBe(200)
    expect(serviceState.getService).toHaveBeenCalledOnce()
  })

  it('returns 401 before payload size inspection when MCP auth fails', async () => {
    vi.mocked(verifyMcpBearerToken).mockRejectedValueOnce(
      new McpAuthError('bearer_missing'),
    )

    const response = await handleRequirementsMcpRequest(
      new Request('https://example.test/api/mcp', {
        body: JSON.stringify({
          id: 1,
          jsonrpc: '2.0',
          method: 'tools/list',
        }),
        headers: {
          'content-length': String(MCP_DEFAULT_REQUEST_BYTES + 1),
          'content-type': 'application/json',
        },
        method: 'POST',
      }),
      getTestDatabase,
    )

    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({
      error: { code: -32000, message: 'Missing Bearer token.' },
      id: null,
      jsonrpc: '2.0',
    })
    expect(serviceState.getCachedMcpRuntimeSettings).not.toHaveBeenCalled()
    expect(verifyMcpBearerToken).toHaveBeenCalledOnce()
    expect(serviceState.getService).not.toHaveBeenCalled()
  })

  it('returns 413 after auth for oversized MCP request payloads', async () => {
    const response = await handleRequirementsMcpRequest(
      new Request('https://example.test/api/mcp', {
        body: JSON.stringify({
          id: 1,
          jsonrpc: '2.0',
          method: 'tools/list',
        }),
        headers: {
          'content-length': String(MCP_DEFAULT_REQUEST_BYTES + 1),
          'content-type': 'application/json',
        },
        method: 'POST',
      }),
      getTestDatabase,
    )

    expect(response.status).toBe(413)
    expect(await response.json()).toEqual({
      error: {
        code: -32000,
        message: 'MCP request payload exceeds the 10240 KiB size limit.',
      },
      id: null,
      jsonrpc: '2.0',
    })
    expect(serviceState.getCachedMcpRuntimeSettings).toHaveBeenCalledOnce()
    expect(verifyMcpBearerToken).toHaveBeenCalledOnce()
    expect(serviceState.getService).not.toHaveBeenCalled()
  })

  it('stops measuring streamed MCP request payloads once the configured limit is exceeded', async () => {
    const limitBytes = 1024
    let pullCount = 0
    serviceState.getCachedMcpRuntimeSettings.mockResolvedValueOnce({
      mcpImportMaxRows: 500,
      mcpImportValidationTtlMinutes: 60,
      mcpMaxRequestBytes: limitBytes,
    })
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pullCount += 1
        if (pullCount > 50) {
          throw new Error('Payload reader drained past the configured limit')
        }
        controller.enqueue(new Uint8Array(600))
      },
    })

    const response = await handleRequirementsMcpRequest(
      new Request('https://example.test/api/mcp', {
        body,
        duplex: 'half',
        headers: {
          'content-type': 'application/json',
        },
        method: 'POST',
      } as RequestInit & { duplex: 'half' }),
      getTestDatabase,
    )

    expect(response.status).toBe(413)
    expect(await response.json()).toEqual({
      error: {
        code: -32000,
        message: 'MCP request payload exceeds the 1 KiB size limit.',
      },
      id: null,
      jsonrpc: '2.0',
    })
    expect(pullCount).toBeLessThan(50)
    expect(serviceState.getCachedMcpRuntimeSettings).toHaveBeenCalledOnce()
    expect(verifyMcpBearerToken).toHaveBeenCalledOnce()
    expect(serviceState.getService).not.toHaveBeenCalled()
  })

  it('rejects an understated Content-Length using measured MCP body bytes', async () => {
    serviceState.getCachedMcpRuntimeSettings.mockResolvedValueOnce({
      mcpImportMaxRows: 500,
      mcpImportValidationTtlMinutes: 60,
      mcpMaxRequestBytes: 1024,
    })

    const response = await handleRequirementsMcpRequest(
      new Request('https://example.test/api/mcp', {
        body: JSON.stringify({
          id: 1,
          jsonrpc: '2.0',
          method: 'tools/list',
          padding: 'x'.repeat(1024),
        }),
        headers: {
          'content-length': '1',
          'content-type': 'application/json',
        },
        method: 'POST',
      }),
      getTestDatabase,
    )

    expect(response.status).toBe(413)
    expect(serviceState.getService).not.toHaveBeenCalled()
  })

  it('uses a lowered configured MCP request payload limit after auth', async () => {
    const loweredLimit = addMcpMaxRequestBytesSteps(
      MCP_DEFAULT_REQUEST_BYTES,
      -1,
    )
    serviceState.getCachedMcpRuntimeSettings.mockResolvedValueOnce({
      mcpImportMaxRows: 500,
      mcpImportValidationTtlMinutes: 60,
      mcpMaxRequestBytes: loweredLimit,
    })

    const response = await handleRequirementsMcpRequest(
      new Request('https://example.test/api/mcp', {
        body: JSON.stringify({
          id: 1,
          jsonrpc: '2.0',
          method: 'tools/list',
        }),
        headers: {
          'content-length': String(MCP_DEFAULT_REQUEST_BYTES),
          'content-type': 'application/json',
        },
        method: 'POST',
      }),
      getTestDatabase,
    )

    expect(response.status).toBe(413)
    expect(await response.json()).toEqual({
      error: {
        code: -32000,
        message: 'MCP request payload exceeds the 9216 KiB size limit.',
      },
      id: null,
      jsonrpc: '2.0',
    })
    expect(serviceState.getCachedMcpRuntimeSettings).toHaveBeenCalledOnce()
    expect(verifyMcpBearerToken).toHaveBeenCalledOnce()
    expect(serviceState.getService).not.toHaveBeenCalled()
  })

  it('allows payloads under the configured MCP request payload limit', async () => {
    const response = await handleRequirementsMcpRequest(
      new Request('https://example.test/api/mcp', {
        body: JSON.stringify({
          id: 1,
          jsonrpc: '2.0',
          method: 'tools/list',
        }),
        headers: {
          accept: 'application/json, text/event-stream',
          'content-length': String(MCP_DEFAULT_REQUEST_BYTES - 1),
          'content-type': 'application/json',
        },
        method: 'POST',
      }),
      getTestDatabase,
    )

    expect(response.status).toBe(200)
    expect(serviceState.getCachedMcpRuntimeSettings).toHaveBeenCalledOnce()
    expect(verifyMcpBearerToken).toHaveBeenCalledOnce()
    expect(serviceState.getService).toHaveBeenCalledOnce()
  })

  it('rejects specification tools without a numeric specification id', async () => {
    const { client, transport } = await createClient()

    const missingIdentifier = await client.callTool({
      arguments: {},
      name: 'requirements_get_specification_items',
    })
    expect(missingIdentifier.isError).toBe(true)
    expect(missingIdentifier.content).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: expect.stringContaining(
            'Invalid input: expected number, received undefined',
          ),
        }),
      ]),
    )

    const nonNumericIdentifier = await client.callTool({
      arguments: {
        specificationId: 'IAM-SPECIFICATION',
      },
      name: 'requirements_get_specification_items',
    })
    expect(nonNumericIdentifier.isError).toBe(true)
    expect(nonNumericIdentifier.content).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: expect.stringContaining(
            'Invalid input: expected number, received string',
          ),
        }),
      ]),
    )

    await client.close()
    await transport.close()
  })

  it('renders static English labels for the HTML resource', async () => {
    const server = createKravhanteringMcpServer(
      createFakeService() as never,
      new Request('https://example.test/api/mcp'),
    )

    const { client } = await createInMemoryClient(server)
    const viewResource = await client.readResource({
      uri: 'ui://requirements/requirement-detail/INT0001?version=2',
    })
    const firstViewResource =
      'contents' in viewResource ? viewResource.contents[0] : undefined
    const viewText =
      firstViewResource && 'text' in firstViewResource
        ? firstViewResource.text
        : undefined

    expect(viewText).toContain('<!doctype html>')
    expect(viewText).toContain('MCP Requirement View')
    expect(viewText).toContain('Requirement text')
    expect(viewText).toContain('References')

    await Promise.allSettled([client.close(), server.close()])
  })

  it('localizes empty reference and requirementPackage sections in Swedish HTML resources', async () => {
    const { client, transport } = await createClient()
    const viewResource = await client.readResource({
      uri: 'ui://requirements/requirement-detail/INT0001?version=2&locale=sv',
    })
    const firstViewResource =
      'contents' in viewResource ? viewResource.contents[0] : undefined
    const viewText =
      firstViewResource && 'text' in firstViewResource
        ? firstViewResource.text
        : undefined

    expect(viewText).toContain('<h2>Referenser</h2><p>Inga</p>')
    expect(viewText).toContain('<h2>Kravpaket</h2><p>Inga</p>')

    await client.close()
    await transport.close()
  })

  it('localizes unnamed references in Swedish HTML resources', async () => {
    serviceState.getService.mockReturnValue(
      createFakeService([{ normReference: {} }]),
    )

    const { client, transport } = await createClient()
    const viewResource = await client.readResource({
      uri: 'ui://requirements/requirement-detail/INT0001?version=2&locale=sv',
    })
    const firstViewResource =
      'contents' in viewResource ? viewResource.contents[0] : undefined
    const viewText =
      firstViewResource && 'text' in firstViewResource
        ? firstViewResource.text
        : undefined

    expect(viewText).toContain('<li>Referens</li>')
    expect(viewText).toContain('<h2>Kravpaket</h2><p>Inga</p>')

    await client.close()
    await transport.close()
  })

  it('uses the static false-state label in Swedish HTML resources', async () => {
    const server = createKravhanteringMcpServer(
      createFakeService([], false) as never,
      new Request('https://example.test/api/mcp'),
    )

    const { client } = await createInMemoryClient(server)
    const viewResource = await client.readResource({
      uri: 'ui://requirements/requirement-detail/INT0001?version=2&locale=sv',
    })
    const firstViewResource =
      'contents' in viewResource ? viewResource.contents[0] : undefined
    const viewText =
      firstViewResource && 'text' in firstViewResource
        ? firstViewResource.text
        : undefined

    expect(viewText).toContain('<span class="pill">Inte verifierbar</span>')
    expect(viewText).not.toContain('<span class="pill">Not verifiable</span>')

    await Promise.allSettled([client.close(), server.close()])
  })

  it('renders unsafe reference URIs as plain text instead of clickable links', async () => {
    serviceState.getService.mockReturnValue(
      createFakeService([
        {
          normReference: {
            name: 'Dangerous reference',
            uri: 'javascript:alert(1)',
          },
        },
      ]),
    )

    const { client, transport } = await createClient()
    const viewResource = await client.readResource({
      uri: 'ui://requirements/requirement-detail/INT0001?version=2',
    })
    const firstViewResource =
      'contents' in viewResource ? viewResource.contents[0] : undefined
    const viewText =
      firstViewResource && 'text' in firstViewResource
        ? firstViewResource.text
        : undefined

    expect(viewText).toContain('Dangerous reference: javascript:alert(1)')
    expect(viewText).not.toContain('href="javascript:alert(1)"')

    await client.close()
    await transport.close()
  })

  it('renders safe, malformed, and URI-less references with named packages', async () => {
    const fakeService = createFakeService([
      {
        normReference: {
          name: 'Linked & trusted',
          uri: 'https://example.test/standard?x=1&y=2',
        },
      },
      {
        normReference: {
          reference: 'Malformed URI reference',
          uri: 'not a valid URL',
        },
      },
      {
        normReference: {
          name: 'Reference without URI',
          uri: null,
        },
      },
    ])
    const payload = await fakeService.getRequirement()
    Object.assign(payload.version, {
      verificationMethod: 'Automated verification',
    })
    payload.version.versionRequirementPackages.push(
      { requirementPackage: { name: null } } as never,
      { requirementPackage: { name: 'Package & One' } } as never,
    )
    fakeService.getRequirement.mockResolvedValue(payload)
    const server = createKravhanteringMcpServer(
      fakeService as never,
      new Request('https://example.test/api/mcp'),
    )
    const { client } = await createInMemoryClient(server)

    const result = await client.readResource({
      uri: 'ui://requirements/requirement-detail/INT0001?version=2',
    })
    const content = result.contents[0]
    const html = content && 'text' in content ? content.text : ''

    expect(html).toContain(
      '<a href="https://example.test/standard?x=1&amp;y=2">Linked &amp; trusted</a>',
    )
    expect(html).toContain('Malformed URI reference: not a valid URL')
    expect(html).toContain('<li>Reference without URI</li>')
    expect(html).toContain('<li>Package &amp; One</li>')

    await Promise.allSettled([client.close(), server.close()])
  })

  it('renders stable HTML fallbacks when a requirement has no selected version', async () => {
    const fakeService = createFakeService()
    fakeService.getRequirement.mockResolvedValue({
      message: 'Requirement detail',
      requirement: {
        area: null,
        createdAt: '2026-03-08T00:00:00.000Z',
        id: 1,
        isArchived: false,
        specificationCount: 0,
        uniqueId: 'EMPTY001',
        versions: [],
      },
      requirementResourceUri: 'requirements://requirement/EMPTY001',
      requirementViewUri: 'ui://requirements/requirement-detail/EMPTY001',
      version: undefined,
    })
    const server = createKravhanteringMcpServer(
      fakeService as never,
      new Request('https://example.test/api/mcp'),
    )
    const { client } = await createInMemoryClient(server)

    const result = await client.readResource({
      uri: 'ui://requirements/requirement-detail/EMPTY001?locale=en',
    })
    const content = result.contents[0]
    expect(content && 'text' in content).toBe(true)
    const html = content && 'text' in content ? content.text : ''

    expect(html).toContain('<title>EMPTY001</title>')
    expect(html).toContain('Unknown')
    expect(html).toContain('No area')
    expect(html).toContain('Not verifiable')

    await Promise.allSettled([client.close(), server.close()])
  })

  it('accepts normReferenceIds in manage_requirement', async () => {
    const { client, transport } = await createClient()
    const fakeService = serviceState.getService.mock.results[0]?.value

    const result = await client.callTool({
      arguments: {
        operation: 'edit',
        uniqueId: 'INT0001',
        requirement: {
          baseRevisionToken: '11111111-1111-4111-8111-111111111111',
          baseVersionId: 10,
          description: 'Updated description',
          normReferenceIds: [1, 2],
        },
      },
      name: 'requirements_manage_requirement',
    })

    expect(result.isError).not.toBe(true)
    expect(result.structuredContent).toMatchObject({
      detail: {
        versions: [
          expect.objectContaining({
            revisionToken: '22222222-2222-4222-8222-222222222222',
          }),
        ],
      },
    })
    expect(fakeService.manageRequirement).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        requirement: expect.objectContaining({
          baseRevisionToken: '11111111-1111-4111-8111-111111111111',
          baseVersionId: 10,
          normReferenceIds: [1, 2],
        }),
      }),
    )

    await client.close()
    await transport.close()
  })

  it('bounds manage_requirement taxonomy IDs before service delegation', async () => {
    const { client, transport } = await createClient()
    const fakeService = serviceState.getService.mock.results[0]?.value
    const maximumIds = Array.from(
      { length: ARRAY_INPUT_MAX_ITEMS },
      (_, index) => index + 1,
    )

    const maximumResult = await client.callTool({
      arguments: {
        operation: 'edit',
        requirement: {
          baseRevisionToken: '11111111-1111-4111-8111-111111111111',
          baseVersionId: 10,
          description: 'Updated description',
          normReferenceIds: maximumIds,
          requirementPackageIds: maximumIds,
        },
        uniqueId: 'INT0001',
      },
      name: 'requirements_manage_requirement',
    })
    const overMaximumResult = await client.callTool({
      arguments: {
        operation: 'edit',
        requirement: {
          baseRevisionToken: '11111111-1111-4111-8111-111111111111',
          baseVersionId: 10,
          description: 'Updated description',
          normReferenceIds: [...maximumIds, ARRAY_INPUT_MAX_ITEMS + 1],
        },
        uniqueId: 'INT0001',
      },
      name: 'requirements_manage_requirement',
    })
    const duplicateResult = await client.callTool({
      arguments: {
        operation: 'edit',
        requirement: {
          baseRevisionToken: '11111111-1111-4111-8111-111111111111',
          baseVersionId: 10,
          description: 'Updated description',
          requirementPackageIds: [1, 1],
        },
        uniqueId: 'INT0001',
      },
      name: 'requirements_manage_requirement',
    })

    expect(maximumResult.isError).not.toBe(true)
    expect(overMaximumResult.isError).toBe(true)
    expect(duplicateResult.isError).toBe(true)
    expect(fakeService.manageRequirement).toHaveBeenCalledTimes(1)
    expect(fakeService.manageRequirement).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        requirement: expect.objectContaining({
          normReferenceIds: maximumIds,
          requirementPackageIds: maximumIds,
        }),
      }),
    )

    await client.close()
    await transport.close()
  })

  it('returns the canonical delete-draft result from manage_requirement', async () => {
    const fakeService = createFakeService()
    fakeService.manageRequirement.mockResolvedValueOnce({
      message: 'Draft Deleted',
      operation: 'delete_draft',
      result: {
        deleted: [
          {
            requirementUniqueId: 'BEH0024',
            type: 'draftRequirementVersion',
            versionNumber: 10,
          },
          { requirementUniqueId: 'BEH0024', type: 'requirement' },
        ],
      },
    })
    serviceState.getService.mockReturnValue(fakeService)

    const { client, transport } = await createClient()

    const result = await client.callTool({
      arguments: {
        operation: 'delete_draft',
        uniqueId: 'BEH0024',
      },
      name: 'requirements_manage_requirement',
    })

    expect(result.isError).not.toBe(true)
    expect(result.structuredContent).toMatchObject({
      operation: 'delete_draft',
      result: {
        deleted: [
          {
            requirementUniqueId: 'BEH0024',
            type: 'draftRequirementVersion',
            versionNumber: 10,
          },
          { requirementUniqueId: 'BEH0024', type: 'requirement' },
        ],
      },
    })

    await client.close()
    await transport.close()
  })

  it('returns each documented MCP import response shape', async () => {
    const fakeService = createFakeService()
    const destination = { areaId: 2, kind: 'requirements_library' as const }
    const outputDestination = {
      ...destination,
      name: 'Security',
      prefix: 'SEC',
    }
    fakeService.manageImport
      .mockResolvedValueOnce({
        expiresAt: '2026-08-05T01:00:00.000Z',
        hasErrors: false,
        hasWarnings: false,
        issues: [],
        validationToken: 'validation-token',
      })
      .mockResolvedValueOnce({
        destination: outputDestination,
        expiresAt: '2026-08-05T01:00:00.000Z',
        needsReferenceProposals: [],
        payloadHash: 'sha256:payload',
        proposals: [],
        referenceData: {},
        rows: [],
        submittedPayload: {},
      })
      .mockResolvedValueOnce({
        destination: outputDestination,
        importedRows: [],
        notImportedRows: [],
        summary: { importedCount: 0, notImportedCount: 0, totalRowCount: 0 },
      })
    serviceState.getService.mockReturnValue(fakeService)

    const { client, transport } = await createClient()
    const callAndExpectShape = async (
      request: Parameters<typeof client.callTool>[0],
      expected: unknown,
    ) => {
      const response = await client.callTool(request)
      expect(response.isError).not.toBe(true)
      expect(response.structuredContent).toEqual(expected)
    }

    await callAndExpectShape(
      {
        arguments: { destination, operation: 'validate', payload: {} },
        name: 'requirements_manage_import',
      },
      {
        expiresAt: '2026-08-05T01:00:00.000Z',
        hasErrors: false,
        hasWarnings: false,
        issues: [],
        validationToken: 'validation-token',
      },
    )
    await callAndExpectShape(
      {
        arguments: {
          operation: 'inspect_validation',
          validationToken: 'validation-token',
        },
        name: 'requirements_manage_import',
      },
      {
        destination: outputDestination,
        expiresAt: '2026-08-05T01:00:00.000Z',
        needsReferenceProposals: [],
        payloadHash: 'sha256:payload',
        proposals: [],
        referenceData: {},
        rows: [],
        submittedPayload: {},
      },
    )
    await callAndExpectShape(
      {
        arguments: {
          operation: 'execute',
          validationToken: 'validation-token',
        },
        name: 'requirements_manage_import',
      },
      {
        destination: outputDestination,
        importedRows: [],
        notImportedRows: [],
        summary: { importedCount: 0, notImportedCount: 0, totalRowCount: 0 },
      },
    )
    await client.close()
    await transport.close()
  })

  it('returns each documented MCP needs-reference response shape', async () => {
    const fakeService = createFakeService()
    const needsReference = {
      createdAt: '2026-08-05T00:00:00.000Z',
      description: null,
      id: 4,
      libraryItemCount: 1,
      linkedItemCount: 2,
      specificationLocalRequirementCount: 1,
      text: 'Protect health data',
      updatedAt: '2026-08-05T00:00:00.000Z',
    }
    fakeService.manageNeedsReference
      .mockResolvedValueOnce({ needsReferences: [needsReference] })
      .mockResolvedValueOnce({
        needsReferenceMatches: [
          {
            match: { matchedFields: ['text'], quality: 'contains' },
            needsReference,
          },
        ],
      })
      .mockResolvedValueOnce({ needsReference })
    serviceState.getService.mockReturnValue(fakeService)
    const { client, transport } = await createClient()

    const listResponse = await client.callTool({
      arguments: { operation: 'list', specificationId: 7 },
      name: 'requirements_manage_needs_reference',
    })
    expect(listResponse.isError).not.toBe(true)
    expect(listResponse.structuredContent).toEqual({
      result: [needsReference],
    })

    const searchResponse = await client.callTool({
      arguments: {
        operation: 'search',
        search: 'health',
        specificationId: 7,
      },
      name: 'requirements_manage_needs_reference',
    })
    expect(searchResponse.isError).not.toBe(true)
    expect(searchResponse.structuredContent).toEqual({
      result: [
        {
          ...needsReference,
          match: { matchedFields: ['text'], quality: 'contains' },
        },
      ],
    })

    const getResponse = await client.callTool({
      arguments: {
        needsReferenceId: 4,
        operation: 'get',
        specificationId: 7,
      },
      name: 'requirements_manage_needs_reference',
    })
    expect(getResponse.isError).not.toBe(true)
    expect(getResponse.structuredContent).toEqual({ needsReference })

    await client.close()
    await transport.close()
  })

  it('returns each documented MCP norm-reference response shape', async () => {
    const fakeService = createFakeService()
    const normReference = {
      createdAt: '2026-08-05T00:00:00.000Z',
      id: 5,
      isArchived: false,
      issuer: 'ISO',
      name: 'Information security',
      normReferenceId: 'ISO-27001',
      reference: '27001',
      type: 'standard',
      updatedAt: '2026-08-05T00:00:00.000Z',
      uri: null,
      version: null,
    }
    fakeService.manageNormReference
      .mockResolvedValueOnce({ result: [normReference] })
      .mockResolvedValueOnce({ normReference })
      .mockResolvedValueOnce({ requirements: [{ id: 1, uniqueId: 'INT0001' }] })
    serviceState.getService.mockReturnValue(fakeService)
    const { client, transport } = await createClient()

    const listResponse = await client.callTool({
      arguments: { operation: 'list' },
      name: 'requirements_manage_norm_reference',
    })
    expect(listResponse.isError).not.toBe(true)
    expect(listResponse.structuredContent).toEqual({ result: [normReference] })

    const getResponse = await client.callTool({
      arguments: { id: 5, operation: 'get' },
      name: 'requirements_manage_norm_reference',
    })
    expect(getResponse.isError).not.toBe(true)
    expect(getResponse.structuredContent).toEqual({ normReference })

    const connectedResponse = await client.callTool({
      arguments: { id: 5, operation: 'list_connected_requirement_ids' },
      name: 'requirements_manage_norm_reference',
    })
    expect(connectedResponse.isError).not.toBe(true)
    expect(connectedResponse.structuredContent).toEqual({
      requirements: [{ id: 1, uniqueId: 'INT0001' }],
    })

    await client.close()
    await transport.close()
  })

  it('maps localized mixed requirement applications into the public tool response', async () => {
    const fakeService = createFakeService()
    fakeService.getSpecificationItems.mockResolvedValue({
      items: [
        {
          area: { name: 'Säkerhet' },
          id: 11,
          itemRef: 'library:11',
          kind: 'library',
          needsReference: 'Skydda uppgifter',
          uniqueId: 'SEC0011',
          version: {
            categoryNameEn: 'Business',
            categoryNameSv: 'Verksamhet',
            description: 'Skydda patientuppgifter',
            statusNameEn: 'Published',
            statusNameSv: 'Publicerad',
            typeNameEn: 'Functional',
            typeNameSv: 'Funktionellt',
          },
        },
      ],
      message: 'Kravtillämpningar',
      pagination: { count: 1, hasMore: false, limit: 50, nextCursor: null },
      specificationId: 7,
    })
    serviceState.getService.mockReturnValue(fakeService)
    const { client, transport } = await createClient()

    const result = await client.callTool({
      arguments: {
        locale: 'sv',
        specificationId: 7,
        verifiable: [true, false],
      },
      name: 'requirements_get_specification_items',
    })

    expect(result.structuredContent).toMatchObject({
      items: [
        {
          area: 'Säkerhet',
          category: 'Verksamhet',
          needsReference: 'Skydda uppgifter',
          status: 'Publicerad',
          type: 'Funktionellt',
        },
      ],
    })
    expect(fakeService.getSpecificationItems).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ verifiable: ['true', 'false'] }),
    )

    await client.close()
    await transport.close()
  })

  it('leaves transition-only operations unclassified for the manage requirement tool', async () => {
    const fakeService = createFakeService()
    serviceState.getService.mockReturnValue(fakeService)
    const { client, transport } = await createClient()
    const log = vi.spyOn(console, 'info').mockImplementation(() => {})

    try {
      const result = await client.callTool({
        arguments: { operation: 'publish' },
        name: 'requirements_manage_requirement',
      })

      expect(result.isError).toBe(true)
      expect(log.mock.calls.map(([entry]) => JSON.parse(entry))).toContainEqual(
        expect.objectContaining({
          event: 'write.attempt.completed',
          operation: 'requirement.manage_unclassified',
          response_outcome: 'rejected',
          source: 'mcp',
          write_outcome: 'not_started',
        }),
      )
    } finally {
      log.mockRestore()
      await client.close()
      await transport.close()
    }
  })

  it('returns observable validation errors for operation-specific tool contracts', async () => {
    const fakeService = createFakeService()
    serviceState.getService.mockReturnValue(fakeService)
    const { client, transport } = await createClient()
    const invalidCalls = [
      {
        arguments: { catalog: 'areas', operation: 'search' },
        name: 'requirements_query_catalog',
      },
      {
        arguments: { catalog: 'areas', operation: 'list', search: 'security' },
        name: 'requirements_query_catalog',
      },
      {
        arguments: { catalog: 'areas', limit: 2, operation: 'list' },
        name: 'requirements_query_catalog',
      },
      {
        arguments: { operation: 'search_destinations' },
        name: 'requirements_manage_import',
      },
      {
        arguments: { operation: 'validate' },
        name: 'requirements_manage_import',
      },
      {
        arguments: { operation: 'execute' },
        name: 'requirements_manage_import',
      },
      {
        arguments: { operation: 'search', specificationId: 7 },
        name: 'requirements_manage_needs_reference',
      },
      {
        arguments: { operation: 'get', specificationId: 7 },
        name: 'requirements_manage_needs_reference',
      },
      {
        arguments: { operation: 'create', specificationId: 7 },
        name: 'requirements_manage_needs_reference',
      },
      {
        arguments: { operation: 'search' },
        name: 'requirements_manage_norm_reference',
      },
      {
        arguments: { id: 1, normReferenceId: 'ISO-1', operation: 'get' },
        name: 'requirements_manage_norm_reference',
      },
      {
        arguments: { operation: 'create' },
        name: 'requirements_manage_norm_reference',
      },
      {
        arguments: { id: 1, uniqueId: 'INT0001' },
        name: 'requirements_get_requirement',
      },
      {
        arguments: { uniqueId: 'INT0001', view: 'version' },
        name: 'requirements_get_requirement',
      },
      {
        arguments: { operation: 'create', requirement: {} },
        name: 'requirements_manage_requirement',
      },
      {
        arguments: { operation: 'edit', uniqueId: 'INT0001', requirement: {} },
        name: 'requirements_manage_requirement',
      },
      {
        arguments: { operation: 'restore_version', uniqueId: 'INT0001' },
        name: 'requirements_manage_requirement',
      },
      {
        arguments: { id: 1, toStatusId: 2, uniqueId: 'INT0001' },
        name: 'requirements_transition_requirement',
      },
      { arguments: {}, name: 'requirements_list_improvement_suggestions' },
      {
        arguments: { operation: 'create' },
        name: 'requirements_manage_improvement_suggestion',
      },
      {
        arguments: { operation: 'edit' },
        name: 'requirements_manage_improvement_suggestion',
      },
      {
        arguments: { operation: 'resolve' },
        name: 'requirements_manage_improvement_suggestion',
      },
      {
        arguments: { operation: 'dismiss' },
        name: 'requirements_manage_improvement_suggestion',
      },
      {
        arguments: { operation: 'delete' },
        name: 'requirements_manage_improvement_suggestion',
      },
      {
        arguments: { operation: 'request_review' },
        name: 'requirements_manage_improvement_suggestion',
      },
      {
        arguments: { operation: 'revert_to_draft' },
        name: 'requirements_manage_improvement_suggestion',
      },
    ] as const

    for (const invalidCall of invalidCalls) {
      const response = await client.callTool(invalidCall)
      expect(response.isError, invalidCall.name).toBe(true)
      expect(response.content, invalidCall.name).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ text: expect.stringContaining('Invalid') }),
        ]),
      )
    }
    expect(
      Object.values(fakeService).every(mock => mock.mock.calls.length === 0),
    ).toBe(true)

    await client.close()
    await transport.close()
  })
})
