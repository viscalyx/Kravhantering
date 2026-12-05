import { render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const confirmMock = vi.fn().mockResolvedValue(true)

vi.mock('next-intl', () => ({
  useLocale: () => 'en',
  useTranslations: (ns?: string) => (key: string) =>
    ns ? `${ns}.${key}` : key,
}))

vi.mock('@/i18n/routing', () => ({
  Link: ({ children, href, ...props }: Record<string, unknown>) => (
    <a href={href as string} {...props}>
      {children as React.ReactNode}
    </a>
  ),
}))

vi.mock('@/components/ConfirmModal', () => ({
  useConfirmModal: () => ({ confirm: confirmMock }),
}))

vi.mock('@/components/StatusBadge', () => ({
  default: ({ label }: { label: string }) => <span>{label}</span>,
}))

function okJson(body: unknown) {
  return { ok: true, json: async () => body }
}

interface ReferenceDataPage {
  expectedFetchCalls?: number
  factory: () => Promise<{ default: React.ComponentType }>
  fetchHandler?: (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => Promise<Response> | Response
  fetchResponse: () => ReturnType<typeof okJson> | ReturnType<typeof okJson>[]
  label: string
}

const pages: ReferenceDataPage[] = [
  {
    label: 'KravomradenClient (areas)',
    factory: () =>
      import(
        '@/app/[locale]/requirement-areas/requirement-areas-client'
      ) as Promise<{
        default: React.ComponentType
      }>,
    fetchResponse: () =>
      okJson({
        areas: [
          {
            coAuthors: [],
            id: 1,
            name: 'A',
            ownerDisplayName: 'Area Owner',
            prefix: 'A',
            description: null,
            nextSequence: 1,
            ownerHsaId: 'SE5560000001-area1',
          },
        ],
      }),
    fetchHandler: input => {
      const url = String(input)
      if (url === '/api/requirement-area-stewardship') {
        return okJson({
          areas: [
            {
              coAuthors: [],
              description: null,
              id: 1,
              name: 'A',
              nextSequence: 1,
              ownerDisplayName: 'Area Owner',
              ownerHsaId: 'SE5560000001-area1',
              prefix: 'A',
            },
          ],
        }) as Response
      }
      return okJson({}) as Response
    },
  },
  {
    label: 'RequirementPackagesClient (requirementPackages)',
    factory: () =>
      import(
        '@/app/[locale]/requirement-packages/requirement-packages-client'
      ) as Promise<{
        default: React.ComponentType
      }>,
    fetchResponse: () =>
      okJson({
        requirementPackages: [
          {
            description: null,
            id: 1,
            isArchived: false,
            leadDisplayName: 'Anna Owner',
            leadHsaId: 'SE5560000001-anna1',
            linkedRequirementCount: 0,
            name: 'S',
          },
        ],
      }),
    fetchHandler: input => {
      const url = String(input)
      if (
        url === '/api/requirement-packages' ||
        url.startsWith('/api/requirement-packages?')
      ) {
        return okJson({
          requirementPackages: [
            {
              description: null,
              id: 1,
              isArchived: false,
              leadDisplayName: 'Anna Owner',
              leadHsaId: 'SE5560000001-anna1',
              linkedRequirementCount: 0,
              name: 'S',
            },
          ],
        }) as Response
      }
      return okJson({}) as Response
    },
  },
  {
    label: 'KravversionsstatusarClient (requirement version statuses)',
    factory: () =>
      import(
        '@/app/[locale]/requirement-statuses/requirement-statuses-client'
      ) as Promise<{
        default: React.ComponentType
      }>,
    fetchResponse: () =>
      okJson({
        statuses: [
          {
            id: 1,
            nameSv: 'Draft',
            nameEn: 'Draft',
            color: '#3b82f6',
            sortOrder: 0,
            isSystem: true,
          },
        ],
      }),
  },
  {
    label: 'KravunderlagClient (specifications)',
    factory: () =>
      import('@/app/[locale]/specifications/specifications-client') as Promise<{
        default: React.ComponentType
      }>,
    fetchResponse: () => [
      okJson({
        specifications: [
          {
            id: 1,
            name: 'P',
            uniqueId: 'P',
            specificationGovernanceObjectTypeId: null,
            specificationImplementationTypeId: null,
            specificationLifecycleStatusId: null,
            governanceObjectType: null,
            implementationType: null,
            lifecycleStatus: null,
            itemCount: 0,
            requirementAreas: [],
            businessNeedsReference: null,
            responsibleDisplayName: 'Ada Admin',
            responsibleHsaId: 'SE5560000001-admin1',
          },
        ],
      }),
      okJson({ areas: [] }),
      okJson({ types: [] }),
      okJson({ statuses: [] }),
    ],
    fetchHandler: input => {
      const url = String(input)

      if (url === '/api/requirements-specifications') {
        return okJson({
          specifications: [
            {
              id: 1,
              name: 'P',
              uniqueId: 'P',
              specificationGovernanceObjectTypeId: null,
              specificationImplementationTypeId: null,
              specificationLifecycleStatusId: null,
              governanceObjectType: null,
              implementationType: null,
              lifecycleStatus: null,
              itemCount: 0,
              requirementAreas: [],
              businessNeedsReference: null,
              responsibleDisplayName: 'Ada Admin',
              responsibleHsaId: 'SE5560000001-admin1',
            },
          ],
        }) as Response
      }

      if (url === '/api/auth/me') {
        return okJson({
          authenticated: true,
          hsaId: 'SE5560000001-admin1',
          name: 'Ada Admin',
          roles: ['Admin'],
        }) as Response
      }

      if (url === '/api/specification-governance-object-types') {
        return okJson({ governanceObjectTypes: [] }) as Response
      }

      if (url === '/api/specification-implementation-types') {
        return okJson({ types: [] }) as Response
      }

      if (url === '/api/specification-lifecycle-statuses') {
        return okJson({ statuses: [] }) as Response
      }

      return okJson({}) as Response
    },
    expectedFetchCalls: 5,
  },
  {
    label: 'GovernanceObjectTypesClient (governance object types)',
    factory: () =>
      import(
        '@/app/[locale]/specifications/governance-object-types/governance-object-types-client'
      ) as Promise<{ default: React.ComponentType }>,
    fetchResponse: () =>
      okJson({
        governanceObjectTypes: [{ id: 1, nameSv: 'R', nameEn: 'R' }],
      }),
  },
  {
    label: 'GenomforandeformerClient (implementation types)',
    factory: () =>
      import(
        '@/app/[locale]/specifications/implementation-types/implementation-types-client'
      ) as Promise<{ default: React.ComponentType }>,
    fetchResponse: () =>
      okJson({
        types: [{ id: 1, nameSv: 'I', nameEn: 'I' }],
      }),
  },
]

describe.each(pages)('$label', spec => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads the reference data', async () => {
    const responses = spec.fetchResponse()
    const queue = Array.isArray(responses) ? [...responses] : [responses]
    let unmount: (() => void) | undefined
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(
        async (input, init) =>
          (spec.fetchHandler
            ? await spec.fetchHandler(input, init)
            : (queue.shift() ?? okJson({}))) as Response,
      )

    try {
      const mod = await spec.factory()
      const Component = mod.default
      const renderResult = render(<Component />)
      const { baseElement } = renderResult
      unmount = renderResult.unmount

      await waitFor(() =>
        expect(baseElement.querySelector('tbody tr')).toBeInTheDocument(),
      )
      const expectedFetchCalls = spec.expectedFetchCalls
      if (expectedFetchCalls !== undefined) {
        await waitFor(() => {
          expect(fetchSpy).toHaveBeenCalledTimes(expectedFetchCalls)
        })
      }
    } finally {
      unmount?.()
      fetchSpy.mockRestore()
    }
  })
})

describe('RequirementPackagesClient error banner', () => {
  beforeEach(() => vi.clearAllMocks())

  it('renders error banner on delete failure', async () => {
    confirmMock.mockResolvedValue(true)
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = typeof input === 'string' ? input : (input as Request).url
        const method =
          init?.method ??
          (typeof input !== 'string' ? (input as Request).method : 'GET')
        if (method === 'DELETE') {
          return {
            ok: false,
            json: async () => ({ error: 'Has linked requirements' }),
          } as Response
        }
        if (
          url === '/api/requirement-packages' ||
          url.includes('/api/requirement-packages?')
        ) {
          return okJson({
            requirementPackages: [
              {
                description: null,
                id: 1,
                isArchived: false,
                leadDisplayName: 'Anna Owner',
                leadHsaId: 'SE5560000001-anna1',
                linkedRequirementCount: 0,
                name: 'S',
              },
            ],
          }) as Response
        }
        return okJson({}) as Response
      })

    try {
      const mod = await import(
        '@/app/[locale]/requirement-packages/requirement-packages-client'
      )
      const Component = mod.default
      const { container } = render(<Component />)

      await waitFor(() => {
        expect(container.querySelector('table')).toBeInTheDocument()
      })

      // Click delete button
      const deleteBtn = container.querySelector(
        'button[title="common.delete"]',
      ) as HTMLButtonElement
      expect(deleteBtn).toBeInTheDocument()
      deleteBtn.click()

      await waitFor(() => {
        const banner = container.querySelector('[role="alert"]')
        expect(banner).toBeInTheDocument()
      })
    } finally {
      fetchSpy.mockRestore()
    }
  })
})
