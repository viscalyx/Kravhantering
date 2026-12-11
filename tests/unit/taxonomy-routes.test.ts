import { NextRequest } from 'next/server'
import { QueryFailedError } from 'typeorm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  HsaVerificationQuotaDecision,
  HsaVerificationQuotaInput,
} from '@/lib/dal/hsa-verification-quota'
import { setHsaVerificationRecorder } from '@/lib/observability/hsa-verification'
import type { ActorContext } from '@/lib/requirements/auth'
import {
  conflictError,
  serviceUnavailableError,
  validationError,
} from '@/lib/requirements/errors'
import {
  createRequirementResponsibilityPersonVerificationEvidence,
  type RequirementResponsibilityPersonVerificationPurpose,
} from '@/lib/requirements/responsibility-person-verification'
import { ProtectedSpecificationLifecycleStatusError } from '@/lib/specifications/lifecycle-status-policy'

/* ── shared request DB mocks ─────────────────────────────────────── */

const routeState = vi.hoisted(() => {
  const query = vi.fn(async () => [{ id: 1 }])
  const transactionDb = { query: vi.fn() }
  const transaction = vi.fn(async (callback: (manager: unknown) => unknown) =>
    callback(transactionDb),
  )
  return {
    getRequestSqlServerDataSource: vi.fn(() => ({ query, transaction })),
    query,
    transaction,
    transactionDb,
  }
})

const hsaLookupState = vi.hoisted(() => ({
  lookupHsaPersonStrict: vi.fn(async (hsaId: string) => ({
    email: `${hsaId.toLowerCase()}@example.test`,
    givenName: 'Test',
    hsaId,
    middleName: null,
    surname: 'Person',
  })),
}))

const responsibilityPersonState = vi.hoisted(() => ({
  getRequirementResponsibilityPerson: vi.fn(
    async (..._args: unknown[]) => null as unknown,
  ),
  upsertRequirementResponsibilityPerson: vi.fn(async () => undefined),
}))

const auditState = vi.hoisted(() => ({
  createAdminPrivilegedAuditContext: vi.fn(async () => ({
    actor: {
      displayName: 'Ada Admin',
      hsaId: 'SE5560000001-admin1',
      id: 'admin-sub',
      isAuthenticated: true,
      roles: ['Admin'],
      source: 'oidc',
    },
    request: {
      method: 'POST',
      path: '/api/taxonomy',
      requestId: 'request-taxonomy',
    },
    correlationId: 'correlation-taxonomy',
    requestId: 'request-taxonomy',
    source: 'rest',
  })),
  recordAdminPrivilegedActionSucceeded: vi.fn(),
  recordDelegatedPrivilegedActionSucceeded: vi.fn(),
}))

const actionAuditState = vi.hoisted(() => ({
  recordActionAuditEvent: vi.fn(async () => undefined),
  recordAllowedActionAuditEvent: vi.fn(async () => undefined),
  recordDeniedActionAuditEvent: vi.fn(async () => undefined),
}))

const securityAuditState = vi.hoisted(() => ({
  recordSecurityEvent: vi.fn(),
}))

const capacityState = vi.hoisted(() => ({
  recordCapacityEvent: vi.fn(),
}))

const hsaVerificationQuotaState = vi.hoisted(() => ({
  consumeHsaVerificationQuota: vi.fn(
    async (
      _db: unknown,
      _input: HsaVerificationQuotaInput,
    ): Promise<HsaVerificationQuotaDecision> => ({ allowed: true }),
  ),
}))

const requirementsRuntimeState = vi.hoisted(() => {
  const listSpecifications = vi.fn(async () => ({
    message: 'ok',
    specifications: [{ id: 1 }],
  }))
  return {
    createRequirementsRestRuntime: vi.fn(async () => ({
      context: {
        actor: {
          displayName: 'Route Tester',
          hsaId: 'SE5560000001-route',
          id: 'route-test',
          isAuthenticated: true,
          roles: [],
          source: 'oidc',
        },
        correlationId: 'correlation-taxonomy',
        requestId: 'request-taxonomy',
        source: 'rest',
      },
      service: { listSpecifications },
    })),
    listSpecifications,
  }
})

const authState = vi.hoisted(() => ({
  assertAuthorized: vi.fn(),
  context: {
    actor: {
      displayName: 'Route Tester',
      hsaId: 'SE5560000001-route',
      id: 'route-test',
      isAuthenticated: true,
      roles: ['RequirementsEditor'],
      source: 'oidc',
    },
    correlationId: 'correlation-taxonomy',
    requestId: 'request-taxonomy',
    source: 'rest',
  },
}))

const cleanupAuditState = vi.hoisted(() => ({
  recordRequirementSelectionCleanupAudit: vi.fn(),
}))

const requirementAreaPermissionState = vi.hoisted(() => ({
  canAuthorAnyArea: vi.fn(async (..._args: unknown[]) => true),
  canAuthorArea: vi.fn(async (..._args: unknown[]) => true),
  canManageAreaCoAuthors: vi.fn(async (..._args: unknown[]) => true),
}))

const specificationPermissionState = vi.hoisted(() => ({
  canAuthorSpecification: vi.fn(async (..._args: unknown[]) => true),
  canManageSpecificationAssignments: vi.fn(async (..._args: unknown[]) => true),
}))

vi.mock('@/lib/db', () => ({
  getRequestSqlServerDataSource: routeState.getRequestSqlServerDataSource,
}))

vi.mock('@/lib/hsa/strict-person-lookup', () => ({
  lookupHsaPersonStrict: hsaLookupState.lookupHsaPersonStrict,
}))

vi.mock('@/lib/dal/requirement-responsibility-people', () => ({
  getRequirementResponsibilityPerson:
    responsibilityPersonState.getRequirementResponsibilityPerson,
  upsertRequirementResponsibilityPerson:
    responsibilityPersonState.upsertRequirementResponsibilityPerson,
}))

vi.mock('@/lib/admin/privileged-audit', () => ({
  withPrivilegedMutationAudit: async (
    context: unknown,
    commit: (
      audit: (
        executor: unknown,
        detail: Record<string, unknown>,
      ) => Promise<void>,
    ) => Promise<unknown>,
  ) =>
    commit(async (_executor, detail) => {
      await Reflect.apply(
        'actorRole' in detail
          ? auditState.recordDelegatedPrivilegedActionSucceeded
          : auditState.recordAdminPrivilegedActionSucceeded,
        undefined,
        [context, detail],
      )
    }),
  runPrivilegedMutation: async (
    db: unknown,
    context: unknown,
    mutation: (
      manager: unknown,
      audit: (
        executor: unknown,
        detail: Record<string, unknown>,
      ) => Promise<void>,
    ) => Promise<unknown>,
  ) =>
    mutation(db, async (_executor, detail) => {
      await Reflect.apply(
        auditState.recordAdminPrivilegedActionSucceeded,
        undefined,
        [context, detail],
      )
    }),

  createAdminPrivilegedAuditContext:
    auditState.createAdminPrivilegedAuditContext,
  recordAdminPrivilegedActionSucceeded:
    auditState.recordAdminPrivilegedActionSucceeded,
  recordDelegatedPrivilegedActionSucceeded:
    auditState.recordDelegatedPrivilegedActionSucceeded,
}))

vi.mock('@/lib/audit/action-audit', () => ({
  recordActionAuditEvent: actionAuditState.recordActionAuditEvent,
  recordAllowedActionAuditEvent: actionAuditState.recordAllowedActionAuditEvent,
  recordDeniedActionAuditEvent: actionAuditState.recordDeniedActionAuditEvent,
}))

vi.mock('@/lib/auth/audit', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/auth/audit')>()
  return {
    ...actual,
    recordSecurityEvent: securityAuditState.recordSecurityEvent,
  }
})

vi.mock('@/lib/observability/capacity', () => ({
  recordCapacityEvent: capacityState.recordCapacityEvent,
}))

vi.mock('@/lib/dal/hsa-verification-quota', () => ({
  consumeHsaVerificationQuota:
    hsaVerificationQuotaState.consumeHsaVerificationQuota,
}))

vi.mock('@/lib/audit/requirement-selection-cleanup-audit', () => ({
  recordRequirementSelectionCleanupAudit:
    cleanupAuditState.recordRequirementSelectionCleanupAudit,
}))

vi.mock('@/lib/requirements/auth', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@/lib/requirements/auth')>()
  return {
    ...actual,
    createDefaultAuthorizationService: () => ({
      assertAuthorized: authState.assertAuthorized,
    }),
    createRequestContext: vi.fn(async () => authState.context),
  }
})

vi.mock('@/lib/requirements/server', () => ({
  createRequirementsRestRuntime:
    requirementsRuntimeState.createRequirementsRestRuntime,
}))

/* ── DAL mocks ───────────────────────────────────────────────────── */

const mockUpdateImpl = vi.fn()
const mockDeleteImpl = vi.fn()
vi.mock('@/lib/dal/specification-implementation-types', () => ({
  listSpecificationImplementationTypes: async () => [{ id: 1 }],
  createSpecificationImplementationType: async () => ({ id: 2 }),
  updateSpecificationImplementationType: (...a: unknown[]) =>
    mockUpdateImpl(...a),
  deleteSpecificationImplementationType: (...a: unknown[]) =>
    mockDeleteImpl(...a),
}))

const mockUpdateLifecycle = vi.fn()
const mockDeleteLifecycle = vi.fn()
vi.mock('@/lib/dal/specification-lifecycle-statuses', () => ({
  listSpecificationLifecycleStatuses: async () => [{ id: 1 }],
  createSpecificationLifecycleStatus: async () => ({ id: 2 }),
  updateSpecificationLifecycleStatus: (...a: unknown[]) =>
    mockUpdateLifecycle(...a),
  deleteSpecificationLifecycleStatus: (...a: unknown[]) =>
    mockDeleteLifecycle(...a),
}))

const mockUpdateGovernanceObjectType = vi.fn()
const mockDeleteGovernanceObjectType = vi.fn()
vi.mock('@/lib/dal/specification-governance-object-types', () => ({
  listSpecificationGovernanceObjectTypes: async () => [{ id: 1 }],
  createSpecificationGovernanceObjectType: async () => ({ id: 2 }),
  updateSpecificationGovernanceObjectType: (...a: unknown[]) =>
    mockUpdateGovernanceObjectType(...a),
  deleteSpecificationGovernanceObjectType: (...a: unknown[]) =>
    mockDeleteGovernanceObjectType(...a),
}))

const mockUpdateReqArea = vi.fn()
const mockDeleteReqArea = vi.fn()
const mockListRequirementAreaCoAuthors = vi.fn(
  async (..._args: unknown[]) =>
    [] as Array<{ displayName: string; email: string | null; hsaId: string }>,
)
const mockReplaceRequirementAreaCoAuthors = vi.fn()
vi.mock('@/lib/dal/requirement-areas', () => ({
  listAreas: async () => [{ id: 1, ownerHsaId: 'SE5560000001-route' }],
  listAreaIdsActorCanAuthor: async () => [1],
  canAuthorAnyArea: (...a: unknown[]) =>
    requirementAreaPermissionState.canAuthorAnyArea(...a),
  canAuthorArea: (...a: unknown[]) =>
    requirementAreaPermissionState.canAuthorArea(...a),
  canManageAreaCoAuthors: (...a: unknown[]) =>
    requirementAreaPermissionState.canManageAreaCoAuthors(...a),
  createArea: async () => ({ id: 2 }),
  getAreaById: async (_db: unknown, id: number) => (id === 404 ? null : { id }),
  listRequirementAreaCoAuthors: (...a: unknown[]) =>
    mockListRequirementAreaCoAuthors(...a),
  replaceRequirementAreaCoAuthors: (...a: unknown[]) =>
    mockReplaceRequirementAreaCoAuthors(...a),
  updateArea: (...a: unknown[]) => mockUpdateReqArea(...a),
  updateAreaWithOwnerCheck: (...a: unknown[]) => mockUpdateReqArea(...a),
  deleteArea: (...a: unknown[]) => mockDeleteReqArea(...a),
}))

const mockListSpecItemStatuses = vi.fn(async (..._args: unknown[]) => [
  { id: 5, nameEn: 'Deviated', nameSv: 'Avviken' },
])
const mockCountLinkedSpecificationItems = vi.fn(
  async (..._args: unknown[]) => ({
    5: 3,
  }),
)
const mockCreateSpecItemStatus = vi.fn(async (..._args: unknown[]) => ({
  id: 6,
}))
const mockGetSpecItemStatus = vi.fn(
  async (..._args: unknown[]) => ({ id: 5 }) as { id: number } | null,
)
const mockGetLinkedSpecificationItems = vi.fn(async (..._args: unknown[]) => [])
const mockUpdateSpecItemStatus = vi.fn()
const mockDeleteSpecItemStatus = vi.fn()
vi.mock('@/lib/dal/specification-item-statuses', () => ({
  countLinkedSpecificationItems: (...a: unknown[]) =>
    mockCountLinkedSpecificationItems(...a),
  createSpecificationItemStatus: (...a: unknown[]) =>
    mockCreateSpecItemStatus(...a),
  deleteSpecificationItemStatus: (...a: unknown[]) =>
    mockDeleteSpecItemStatus(...a),
  getLinkedSpecificationItems: (...a: unknown[]) =>
    mockGetLinkedSpecificationItems(...a),
  getSpecificationItemStatusById: (...a: unknown[]) =>
    mockGetSpecItemStatus(...a),
  listSpecificationItemStatuses: (...a: unknown[]) =>
    mockListSpecItemStatuses(...a),
  updateSpecificationItemStatus: (...a: unknown[]) =>
    mockUpdateSpecItemStatus(...a),
}))

const mockCreatePkg = vi.fn(async (..._args: unknown[]) => ({ id: 2 }))
const mockUpdatePkg = vi.fn()
const mockUpdateSpecResponsible = vi.fn()
const mockReplaceSpecificationCoAuthors = vi.fn()
const mockGetSpecificationById = vi.fn(
  async (
    _db: unknown,
    id: number,
  ): Promise<{ id: number; responsibleHsaId?: string } | null> =>
    id === 404
      ? null
      : {
          id,
          responsibleHsaId: 'SE5560000001-route',
        },
)
const mockListSpecificationCoAuthorHsaIds = vi.fn(async () => [
  'SE5560000001-coa1',
])
const mockListSpecificationCoAuthors = vi.fn(
  async (): Promise<
    Array<{ displayName: string; email: string | null; hsaId: string }>
  > => [
    {
      displayName: 'Co Author',
      email: 'co.author@example.test',
      hsaId: 'SE5560000001-coa1',
    },
  ],
)
const mockDeletePkg = vi.fn()
vi.mock('@/lib/dal/requirements-specifications', () => ({
  listSpecifications: async () => [{ id: 1 }],
  canAuthorSpecification: (...a: unknown[]) =>
    specificationPermissionState.canAuthorSpecification(...a),
  canManageSpecificationAssignments: (...a: unknown[]) =>
    specificationPermissionState.canManageSpecificationAssignments(...a),
  createSpecification: (...a: unknown[]) =>
    (mockCreatePkg as (...args: unknown[]) => unknown)(...a),
  updateSpecification: (...a: unknown[]) =>
    (mockUpdatePkg as (...args: unknown[]) => unknown)(...a),
  updateSpecificationResponsible: (...a: unknown[]) =>
    mockUpdateSpecResponsible(...a),
  replaceSpecificationCoAuthors: (...a: unknown[]) =>
    mockReplaceSpecificationCoAuthors(...a),
  deleteSpecification: (...a: unknown[]) =>
    (mockDeletePkg as (...args: unknown[]) => unknown)(...a),
  getSpecificationById: (...a: unknown[]) =>
    (mockGetSpecificationById as (...args: unknown[]) => unknown)(...a),
  listSpecificationCoAuthorHsaIds: (...a: unknown[]) =>
    (mockListSpecificationCoAuthorHsaIds as (...args: unknown[]) => unknown)(
      ...a,
    ),
  listSpecificationCoAuthors: (...a: unknown[]) =>
    (mockListSpecificationCoAuthors as (...args: unknown[]) => unknown)(...a),
  isSpecificationCodeTaken: async () => false,
}))

vi.mock('@/lib/requirements/specification-mutations', async importOriginal => ({
  ...(await importOriginal()),
  createSpecificationWithAudit: (...a: unknown[]) =>
    (mockCreatePkg as (...args: unknown[]) => unknown)(...a),
  deleteSpecificationWithAudit: (...a: unknown[]) =>
    (mockDeletePkg as (...args: unknown[]) => unknown)(...a),
  updateSpecificationWithAudit: (...a: unknown[]) =>
    (mockUpdatePkg as (...args: unknown[]) => unknown)(...a),
}))

const mockCreateRequirementPackage = vi.fn(async (..._args: unknown[]) => ({
  id: 2,
}))
const mockUpdateRequirementPackage = vi.fn()
const mockDeleteRequirementPackage = vi.fn()
const mockArchiveRequirementPackage = vi.fn()
const mockListRequirementPackageCoAuthors = vi.fn<
  (
    ..._args: unknown[]
  ) => Promise<
    Array<{ displayName: string; email: string | null; hsaId: string }>
  >
>(async () => [])
const mockReplaceRequirementPackageCoAuthors = vi.fn()
const mockListRequirementPackages = vi.fn(async (..._args: unknown[]) => [
  { id: 1 },
])
const mockGetRequirementPackageById = vi.fn(
  async (
    ..._args: unknown[]
  ): Promise<{
    coAuthors?: Array<{
      createdAt: string
      displayName: string
      email: string | null
      hsaId: string
    }>
    id: number
    leadHsaId: string
  } | null> => ({
    id: 1,
    leadHsaId: 'SE5560000001-route',
  }),
)
vi.mock('@/lib/dal/requirement-packages', () => ({
  listRequirementPackages: (...args: unknown[]) =>
    mockListRequirementPackages(...args),
  countLinkedRequirementsByPackage: async () => ({}),
  createRequirementPackage: (...a: unknown[]) =>
    mockCreateRequirementPackage(...a),
  getLinkedRequirementsForPackage: async () => [],
  getRequirementPackageById: (...a: unknown[]) =>
    mockGetRequirementPackageById(...a),
  listRequirementPackageCoAuthors: (...a: unknown[]) =>
    mockListRequirementPackageCoAuthors(...a),
  getRequirementPackageUsage: async () => ({
    answerLinkCount: 0,
    libraryRequirementCount: 0,
  }),
  updateRequirementPackage: (...a: unknown[]) =>
    mockUpdateRequirementPackage(...a),
  deleteRequirementPackage: (...a: unknown[]) =>
    mockDeleteRequirementPackage(...a),
  archiveRequirementPackage: (...a: unknown[]) =>
    mockArchiveRequirementPackage(...a),
  replaceRequirementPackageCoAuthors: (...a: unknown[]) =>
    mockReplaceRequirementPackageCoAuthors(...a),
}))

const mockListNormReferences = vi.fn(async (..._args: unknown[]) => [{ id: 1 }])
const mockCreateNormReference = vi.fn(async (..._args: unknown[]) => ({
  id: 2,
}))
const mockUpdateNormReference = vi.fn()
const mockDeleteNormReference = vi.fn()
const mockGetNormReferenceById = vi.fn()
const mockGetNormReferenceUsage = vi.fn(async (..._args: unknown[]) => ({
  libraryRequirementCount: 1,
  localRequirementCount: 2,
}))
const mockArchiveNormReference = vi.fn()
const mockReactivateNormReference = vi.fn()
vi.mock('@/lib/dal/norm-references', () => ({
  archiveNormReference: (...a: unknown[]) => mockArchiveNormReference(...a),
  countLinkedRequirements: async () => ({}),
  createNormReference: (...a: unknown[]) => mockCreateNormReference(...a),
  deleteNormReference: (...a: unknown[]) => mockDeleteNormReference(...a),
  getLinkedRequirements: async () => [],
  getNormReferenceById: (...a: unknown[]) => mockGetNormReferenceById(...a),
  getNormReferenceUsage: (...a: unknown[]) => mockGetNormReferenceUsage(...a),
  listNormReferences: (...a: unknown[]) => mockListNormReferences(...a),
  MAX_GENERATED_NORM_REFERENCE_ID_ATTEMPTS: 999,
  reactivateNormReference: (...a: unknown[]) =>
    mockReactivateNormReference(...a),
  updateNormReference: (...a: unknown[]) => mockUpdateNormReference(...a),
}))

vi.mock('@/lib/dal/requirement-types', () => ({
  listTypes: async () => [{ id: 1 }],
  listQualityCharacteristics: async () => [{ id: 10 }],
  createQualityCharacteristic: async () => ({ id: 20 }),
}))

vi.mock('@/lib/dal/requirement-categories', () => ({
  listCategories: async () => [{ id: 1 }],
}))

/* ── imports ─────────────────────────────────────────────────────── */

import {
  GET as getSpecItemStatus,
  PUT as putSpecItemStatus,
} from '@/app/api/catalog/specification-item-statuses/[id]/route'
import { GET as getSpecItemStatuses } from '@/app/api/catalog/specification-item-statuses/route'
import { POST as archiveNormReference } from '@/app/api/norm-reference-actions/[id]/archive/route'
import { POST as reactivateNormReference } from '@/app/api/norm-references/[id]/reactivate/route'
import {
  DELETE as deleteNormReference,
  PUT as putNormReference,
} from '@/app/api/norm-references/[id]/route'
import {
  GET as getNormReferences,
  POST as postNormReference,
} from '@/app/api/norm-references/route'
import {
  GET as getTypeCats,
  POST as postTypeCat,
} from '@/app/api/quality-characteristics/route'
import {
  GET as getRequirementAreaCoAuthors,
  PUT as putRequirementAreaCoAuthors,
} from '@/app/api/requirement-areas/[id]/co-authors/route'
import {
  DELETE as deleteReqArea,
  PUT as putReqArea,
} from '@/app/api/requirement-areas/[id]/route'
import {
  GET as getReqAreas,
  POST as postReqArea,
} from '@/app/api/requirement-areas/route'
import { GET as getCats } from '@/app/api/requirement-categories/route'
import { POST as archiveRequirementPackage } from '@/app/api/requirement-packages/[id]/archive/route'
import {
  GET as getRequirementPackageCoAuthors,
  PUT as putRequirementPackageCoAuthors,
} from '@/app/api/requirement-packages/[id]/co-authors/route'
import {
  DELETE as deleteRequirementPackage,
  PUT as putRequirementPackage,
} from '@/app/api/requirement-packages/[id]/route'
import {
  GET as getRequirementPackages,
  POST as postRequirementPackage,
} from '@/app/api/requirement-packages/route'
import { POST as postRequirementResponsibilityPersonVerify } from '@/app/api/requirement-responsibility-people/verify/route'
import { GET as getTypes } from '@/app/api/requirement-types/route'
import {
  GET as getSpecCoAuthors,
  PUT as putSpecCoAuthors,
} from '@/app/api/requirements-specifications/[id]/co-authors/route'
import { PUT as putSpecResponsible } from '@/app/api/requirements-specifications/[id]/responsible/route'
import {
  DELETE as deletePkg,
  GET as getPkg,
  PATCH as patchPkg,
  PUT as putPkg,
} from '@/app/api/requirements-specifications/[id]/route'
import {
  GET as getPkgs,
  POST as postPkg,
} from '@/app/api/requirements-specifications/route'
import {
  DELETE as deleteGovernanceObjectType,
  PUT as putGovernanceObjectType,
} from '@/app/api/specification-governance-object-types/[id]/route'
import {
  GET as getGovernanceObjectTypes,
  POST as postGovernanceObjectType,
} from '@/app/api/specification-governance-object-types/route'
import {
  DELETE as deleteImplType,
  PUT as putImplType,
} from '@/app/api/specification-implementation-types/[id]/route'
import {
  GET as getImplTypes,
  POST as postImplType,
} from '@/app/api/specification-implementation-types/route'
import {
  DELETE as deleteLifecycle,
  PUT as putLifecycle,
} from '@/app/api/specification-lifecycle-statuses/[id]/route'
import {
  GET as getLifecycleStatuses,
  POST as postLifecycle,
} from '@/app/api/specification-lifecycle-statuses/route'

/* ── helpers ─────────────────────────────────────────────────────── */

function makeParams(id: string) {
  return { params: Promise.resolve({ id }) }
}

function jsonReq(method: string, body: Record<string, unknown>): NextRequest {
  return new NextRequest('http://localhost', {
    method,
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  })
}

function specificationCreateBody(overrides: Record<string, unknown> = {}) {
  return {
    name: 'A',
    specificationLifecycleStatusId: 4,
    specificationCode: 'A',
    ...overrides,
  }
}

function verificationEvidence(
  hsaId: string,
  purpose: RequirementResponsibilityPersonVerificationPurpose,
  scopeId?: number,
) {
  return createRequirementResponsibilityPersonVerificationEvidence({
    actor: authState.context.actor as ActorContext,
    person: {
      email: `${hsaId.toLowerCase()}@example.test`,
      givenName: 'Verified',
      hasProtectedPersonalData: false,
      hsaId,
      middleName: null,
      surname: 'Person',
    },
    purpose,
    scopeId,
  }).evidence
}

function coAuthorAssignmentBody(
  coAuthorHsaIds: string[],
  purpose: RequirementResponsibilityPersonVerificationPurpose,
  scopeId: number,
) {
  return {
    coAuthorHsaIds,
    verificationEvidence: coAuthorHsaIds.map(hsaId =>
      verificationEvidence(hsaId, purpose, scopeId),
    ),
  }
}

async function expectInvalidRequest(
  response: Response,
  path?: string,
): Promise<void> {
  const body = (await response.json()) as {
    error: string
    issues: Array<{ path: string }>
  }
  expect(body.error).toBe('Invalid request')
  expect(body.issues.length).toBeGreaterThan(0)
  if (path) {
    expect(body.issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ path })]),
    )
  }
}

describe('responsibility assignment evidence contract', () => {
  it.each([
    [
      'requirement area lead',
      () =>
        postReqArea(
          jsonReq('POST', {
            name: 'Evidence area',
            ownerHsaId: 'SE5560000001-owner1',
            prefix: 'EVI',
          }),
        ),
    ],
    [
      'requirement area co-author',
      () =>
        putRequirementAreaCoAuthors(
          jsonReq('PUT', { coAuthorHsaIds: ['SE5560000001-coa1'] }),
          makeParams('1'),
        ),
    ],
    [
      'requirement package lead',
      () =>
        putRequirementPackage(
          jsonReq('PUT', { leadHsaId: 'SE5560000001-lead1' }),
          makeParams('1'),
        ),
    ],
    [
      'requirement package co-author',
      () =>
        putRequirementPackageCoAuthors(
          jsonReq('PUT', { coAuthorHsaIds: ['SE5560000001-coa1'] }),
          makeParams('1'),
        ),
    ],
    [
      'specification responsible',
      () =>
        putSpecResponsible(
          jsonReq('PUT', { responsibleHsaId: 'SE5560000001-resp1' }),
          makeParams('1'),
        ),
    ],
    [
      'specification co-author',
      () =>
        putSpecCoAuthors(
          jsonReq('PUT', { coAuthorHsaIds: ['SE5560000001-coa1'] }),
          makeParams('1'),
        ),
    ],
  ] as const)(
    'requires verification evidence for %s assignment',
    async (_label, request) => {
      const response = await request()

      expect(response.status).toBe(400)
      await expectInvalidRequest(response, 'verificationEvidence')
    },
  )
})

/* ── tests ───────────────────────────────────────────────────────── */

describe('requirement responsibility person verify route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    hsaVerificationQuotaState.consumeHsaVerificationQuota.mockResolvedValue({
      allowed: true,
    })
    authState.context.actor = {
      displayName: 'Route Tester',
      hsaId: 'SE5560000001-route',
      id: 'route-test',
      isAuthenticated: true,
      roles: ['RequirementsEditor'],
      source: 'oidc',
    }
    routeState.query.mockResolvedValue([{ id: 1 }])
    responsibilityPersonState.getRequirementResponsibilityPerson.mockImplementation(
      async (_db: unknown, hsaId: unknown) => {
        const value = String(hsaId)
        return {
          email: `${value.toLowerCase()}@example.test`,
          givenName: 'Verified',
          hsaId: value,
          middleName: null,
          surname: 'Person',
        }
      },
    )
    responsibilityPersonState.upsertRequirementResponsibilityPerson.mockResolvedValue(
      undefined,
    )
    requirementAreaPermissionState.canAuthorAnyArea.mockResolvedValue(true)
    requirementAreaPermissionState.canAuthorArea.mockResolvedValue(true)
    requirementAreaPermissionState.canManageAreaCoAuthors.mockResolvedValue(
      true,
    )
    specificationPermissionState.canAuthorSpecification.mockResolvedValue(true)
    specificationPermissionState.canManageSpecificationAssignments.mockResolvedValue(
      true,
    )
    mockGetSpecificationById.mockImplementation(async (_db, id) =>
      id === 404
        ? null
        : {
            id,
            responsibleHsaId: 'SE5560000001-route',
          },
    )
    mockListSpecificationCoAuthorHsaIds.mockResolvedValue(['SE5560000001-coa1'])
    mockListSpecificationCoAuthors.mockResolvedValue([
      {
        displayName: 'Co Author',
        email: 'co.author@example.test',
        hsaId: 'SE5560000001-coa1',
      },
    ])
  })

  it('returns short-lived evidence without storing a refreshed area lead', async () => {
    authState.context.actor.roles = ['Admin']

    const r = await postRequirementResponsibilityPersonVerify(
      jsonReq('POST', {
        hsaId: 'SE5560000001-owner1',
        mode: 'refresh',
        purpose: 'requirement_area_owner',
      }),
    )

    expect(r.status).toBe(200)
    await expect(r.json()).resolves.toEqual({
      evidence: expect.any(String),
      expiresAt: expect.stringMatching(/Z$/u),
      person: expect.objectContaining({
        displayName: 'Test Person',
        hsaId: 'SE5560000001-owner1',
      }),
    })
    expect(hsaLookupState.lookupHsaPersonStrict).toHaveBeenCalledWith(
      'SE5560000001-owner1',
      expect.objectContaining({ attempt: expect.any(Object) }),
    )
    expect(
      responsibilityPersonState.upsertRequirementResponsibilityPerson,
    ).not.toHaveBeenCalled()
  })

  it('reuses a local responsibility person without HSA lookup on blur mode', async () => {
    authState.context.actor.roles = ['Admin']
    responsibilityPersonState.getRequirementResponsibilityPerson.mockResolvedValueOnce(
      {
        email: 'local.owner@example.test',
        givenName: 'Local',
        hsaId: 'SE5560000001-owner1',
        middleName: null,
        surname: 'Owner',
      },
    )

    const r = await postRequirementResponsibilityPersonVerify(
      jsonReq('POST', {
        hsaId: 'SE5560000001-owner1',
        mode: 'reuse_local',
        purpose: 'requirement_area_owner',
      }),
    )

    expect(r.status).toBe(200)
    await expect(r.json()).resolves.toEqual({
      evidence: expect.any(String),
      expiresAt: expect.stringMatching(/Z$/u),
      person: expect.objectContaining({
        displayName: 'Local Owner',
        email: 'local.owner@example.test',
        hsaId: 'SE5560000001-owner1',
      }),
    })
    expect(hsaLookupState.lookupHsaPersonStrict).not.toHaveBeenCalled()
    expect(
      responsibilityPersonState.upsertRequirementResponsibilityPerson,
    ).not.toHaveBeenCalled()
  })

  it('returns the stable throttle contract without downstream work', async () => {
    authState.context.actor.roles = ['Admin']
    hsaVerificationQuotaState.consumeHsaVerificationQuota.mockResolvedValueOnce(
      {
        allowed: false,
        bucket: 'target',
        retryAfterSeconds: 17,
      },
    )

    const targetThrottled = await postRequirementResponsibilityPersonVerify(
      jsonReq('POST', {
        hsaId: 'SE5560000001-owner1',
        mode: 'refresh',
        purpose: 'requirement_area_owner',
      }),
    )
    expect(targetThrottled.status).toBe(429)
    expect(targetThrottled.headers.get('Retry-After')).toBe('17')
    expect(targetThrottled.headers.get('Cache-Control')).toBe('no-store')
    const targetBody = await targetThrottled.json()
    expect(targetBody).toEqual({
      code: 'hsa_verification_throttled',
      error: 'Too many HSA verification requests.',
      retryAfterSeconds: 17,
    })
    expect(hsaLookupState.lookupHsaPersonStrict).not.toHaveBeenCalled()
    expect(
      responsibilityPersonState.getRequirementResponsibilityPerson,
    ).not.toHaveBeenCalled()
    expect(actionAuditState.recordActionAuditEvent).not.toHaveBeenCalled()
    expect(securityAuditState.recordSecurityEvent).toHaveBeenLastCalledWith(
      expect.objectContaining({
        detail: expect.objectContaining({ outcome: 'throttled' }),
      }),
    )
    expect(capacityState.recordCapacityEvent).toHaveBeenCalledWith({
      event: 'capacity.throttled',
      level: 'warn',
      metrics: { throttled: true },
      operation: 'requirements.hsa_verification',
      outcome: 'throttled',
      request: expect.any(Request),
      retryAfterSeconds: 17,
      source: 'rest',
      statusCode: 429,
    })
  })

  it.each([
    ['quota_rejected', 429],
    ['quota_coordination_error', 503],
  ] as const)(
    'observes one local %s and no external lookup',
    async (outcome, status) => {
      authState.context.actor.roles = ['Admin']
      if (status === 429) {
        hsaVerificationQuotaState.consumeHsaVerificationQuota.mockResolvedValueOnce(
          {
            allowed: false,
            bucket: 'target',
            retryAfterSeconds: 17,
          },
        )
      } else {
        hsaVerificationQuotaState.consumeHsaVerificationQuota.mockRejectedValueOnce(
          new Error('SQL coordination unavailable'),
        )
      }
      const record = vi.fn()
      setHsaVerificationRecorder(record)
      try {
        const reply = await postRequirementResponsibilityPersonVerify(
          jsonReq('POST', {
            hsaId: 'SE5560000001-owner1',
            mode: 'refresh',
            purpose: 'requirement_area_owner',
          }),
        )
        expect(reply.status).toBe(status)
        expect(record).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({
            operation: 'local_verification',
            outcome,
            stage: 'quota',
          }),
          [expect.objectContaining({ stage: 'quota' })],
        )
        expect(JSON.stringify(record.mock.calls)).not.toContain('SE5560000001')
        expect(hsaLookupState.lookupHsaPersonStrict).not.toHaveBeenCalled()
      } finally {
        setHsaVerificationRecorder(undefined)
      }
    },
  )

  it('uses one target bucket across HSA-id case variants', async () => {
    authState.context.actor.roles = ['Admin']
    const requestVerification = (hsaId: string) =>
      postRequirementResponsibilityPersonVerify(
        jsonReq('POST', {
          hsaId,
          mode: 'refresh',
          purpose: 'requirement_area_owner',
        }),
      )

    expect((await requestVerification('SE5560000001-Target1')).status).toBe(200)
    expect((await requestVerification('SE5560000001-target1')).status).toBe(200)

    const calls =
      hsaVerificationQuotaState.consumeHsaVerificationQuota.mock.calls
    expect(calls[0]?.[1].targetFingerprint).toBe(
      calls[1]?.[1].targetFingerprint,
    )
  })

  it('shares quota buckets across purpose, scope, and verification mode', async () => {
    authState.context.actor.roles = ['Admin']
    const targetHsaId = 'SE5560000001-shared1'

    const responses = await Promise.all([
      postRequirementResponsibilityPersonVerify(
        jsonReq('POST', {
          hsaId: targetHsaId,
          mode: 'refresh',
          purpose: 'requirement_area_owner',
        }),
      ),
      postRequirementResponsibilityPersonVerify(
        jsonReq('POST', {
          hsaId: targetHsaId,
          mode: 'reuse_local',
          purpose: 'requirement_area_owner',
          scopeId: 7,
        }),
      ),
      postRequirementResponsibilityPersonVerify(
        jsonReq('POST', {
          hsaId: targetHsaId,
          mode: 'refresh',
          purpose: 'requirement_area_co_author',
          scopeId: 7,
        }),
      ),
    ])

    expect(responses.map(response => response.status)).toEqual([200, 200, 200])
    const quotaInputs =
      hsaVerificationQuotaState.consumeHsaVerificationQuota.mock.calls.map(
        call => call[1],
      )
    expect(quotaInputs).toHaveLength(3)
    expect(quotaInputs[1]).toEqual(quotaInputs[0])
    expect(quotaInputs[2]).toEqual(quotaInputs[0])
  })

  it('separates quota actors by authenticated identity', async () => {
    authState.context.actor.roles = ['Admin']
    const verify = () =>
      postRequirementResponsibilityPersonVerify(
        jsonReq('POST', {
          hsaId: 'SE5560000001-shared1',
          mode: 'refresh',
          purpose: 'requirement_area_owner',
        }),
      )

    expect((await verify()).status).toBe(200)
    authState.context.actor.hsaId = 'SE5560000001-erikl'
    authState.context.actor.id = 'other-actor'
    expect((await verify()).status).toBe(200)

    const [first, second] =
      hsaVerificationQuotaState.consumeHsaVerificationQuota.mock.calls.map(
        call => call[1],
      )
    expect(first?.targetFingerprint).toBe(second?.targetFingerprint)
    expect(first?.actorFingerprint).not.toBe(second?.actorFingerprint)
    expect(first?.actorSubjectFingerprint).not.toBe(
      second?.actorSubjectFingerprint,
    )
  })

  it.each([
    [
      'database connection',
      () =>
        routeState.getRequestSqlServerDataSource.mockRejectedValueOnce(
          new Error('SQL connection secret'),
        ),
    ],
    [
      'quota transaction',
      () =>
        hsaVerificationQuotaState.consumeHsaVerificationQuota.mockRejectedValueOnce(
          new Error('SQL quota secret'),
        ),
    ],
  ])('fails closed when the %s is unavailable', async (_failure, fail) => {
    authState.context.actor.roles = ['Admin']
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    fail()

    const response = await postRequirementResponsibilityPersonVerify(
      jsonReq('POST', {
        hsaId: 'SE5560000001-sensitive1',
        mode: 'refresh',
        purpose: 'requirement_area_owner',
      }),
    )

    expect(response.status).toBe(503)
    expect(response.headers.get('Retry-After')).toBe('5')
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    await expect(response.json()).resolves.toEqual({
      code: 'service_unavailable',
      error: 'Service unavailable.',
      retryAfterSeconds: 5,
    })
    expect(hsaLookupState.lookupHsaPersonStrict).not.toHaveBeenCalled()
    expect(
      responsibilityPersonState.getRequirementResponsibilityPerson,
    ).not.toHaveBeenCalled()
    expect(actionAuditState.recordActionAuditEvent).not.toHaveBeenCalled()
    expect(securityAuditState.recordSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        detail: expect.objectContaining({ outcome: 'quota_unavailable' }),
      }),
    )
    expect(capacityState.recordCapacityEvent).toHaveBeenCalledWith({
      event: 'capacity.operation.failed',
      level: 'error',
      operation: 'requirements.hsa_verification',
      outcome: 'failure',
      request: expect.any(Request),
      source: 'rest',
      statusCode: 503,
    })
    const capacityPayload = JSON.stringify(
      capacityState.recordCapacityEvent.mock.calls.at(-1),
    )
    expect(capacityPayload).not.toMatch(/SE5560000001|afp_|hfp_/u)
    expect(consoleError).toHaveBeenCalledWith(
      'Failed to enforce HSA verification quota',
      expect.objectContaining({
        error: expect.objectContaining({
          message: expect.stringContaining('SQL'),
        }),
      }),
    )
    consoleError.mockRestore()
  })

  it('retains the quota retry contract and adds a SQL reference without starting identity lookup', async () => {
    authState.context.actor.roles = ['Admin']
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    hsaVerificationQuotaState.consumeHsaVerificationQuota.mockRejectedValueOnce(
      new QueryFailedError(
        'SELECT id FROM hsa_verification_quota_buckets',
        [],
        new Error('quota failed password=private'),
      ),
    )
    try {
      const response = await postRequirementResponsibilityPersonVerify(
        jsonReq('POST', {
          hsaId: 'SE5560000001-sensitive1',
          mode: 'refresh',
          purpose: 'requirement_area_owner',
        }),
      )
      expect(response.status).toBe(503)
      expect(response.headers.get('Retry-After')).toBe('5')
      const body = await response.json()
      expect(body).toMatchObject({
        code: 'service_unavailable',
        error: 'Service unavailable.',
        retryAfterSeconds: 5,
        sqlFailure: {
          code: 'sql_failure',
          correlationId: expect.any(String),
          timestamp: expect.any(String),
          error: expect.stringContaining('Check saved state'),
        },
      })
      expect(hsaLookupState.lookupHsaPersonStrict).not.toHaveBeenCalled()
      expect(JSON.parse(String(log.mock.calls[0][0]))).toMatchObject({
        correlation_id: body.sqlFailure.correlationId,
        timestamp: body.sqlFailure.timestamp,
      })
      expect(JSON.stringify(body)).not.toMatch(/private|SELECT|sensitive1/)
    } finally {
      log.mockRestore()
    }
  })

  it.each([
    {
      error: null,
      outcome: 'success',
      status: 200,
    },
    {
      error: validationError('not found', {
        reason: 'hsa_lookup_not_found',
      }),
      outcome: 'not_found',
      status: 400,
    },
    {
      error: conflictError('conflict', { reason: 'hsa_lookup_conflict' }),
      outcome: 'conflict',
      status: 409,
    },
    {
      error: serviceUnavailableError('provider failed', {
        reason: 'hsa_lookup_unavailable',
      }),
      outcome: 'provider_failure',
      status: 503,
    },
  ])('audits sanitized $outcome verification outcomes', async testCase => {
    authState.context.actor.roles = ['Admin']
    authState.context.actor.hsaId = 'SE5560000001-sensitive1'
    authState.context.actor.id = 'SE5560000001-sensitive1'
    if (testCase.error) {
      hsaLookupState.lookupHsaPersonStrict.mockRejectedValueOnce(testCase.error)
    }

    const response = await postRequirementResponsibilityPersonVerify(
      jsonReq('POST', {
        hsaId: 'SE5560000001-sensitive1',
        mode: 'refresh',
        purpose: 'requirement_area_owner',
      }),
    )

    expect(response.status).toBe(testCase.status)
    expect(
      hsaVerificationQuotaState.consumeHsaVerificationQuota,
    ).toHaveBeenCalledOnce()
    expect(hsaLookupState.lookupHsaPersonStrict).toHaveBeenCalledOnce()
    expect(
      hsaVerificationQuotaState.consumeHsaVerificationQuota.mock
        .invocationCallOrder[0] ?? Number.POSITIVE_INFINITY,
    ).toBeLessThan(
      hsaLookupState.lookupHsaPersonStrict.mock.invocationCallOrder[0] ??
        Number.NEGATIVE_INFINITY,
    )
    expect(actionAuditState.recordActionAuditEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: 'requirement_responsibility_person.verify',
        actorClientId: expect.stringMatching(/^afp_[A-Za-z0-9_-]{22}$/u),
        actorDisplayName: null,
        actorHsaId: null,
        details: expect.objectContaining({ outcome: testCase.outcome }),
        targetId: expect.stringMatching(/^hfp_[A-Za-z0-9_-]{22}$/u),
      }),
    )
    expect(securityAuditState.recordSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        detail: expect.objectContaining({ outcome: testCase.outcome }),
        event: 'requirements.hsa_verification.completed',
      }),
    )
    const auditPayload = JSON.stringify({
      action: actionAuditState.recordActionAuditEvent.mock.calls.at(-1),
      security: securityAuditState.recordSecurityEvent.mock.calls.at(-1),
    })
    expect(auditPayload).not.toContain('SE5560000001-sensitive1')
    expect(auditPayload).not.toContain('Test Person')
    expect(auditPayload).not.toContain('@example.test')
  })

  it('keeps a successful verification response when action audit persistence fails', async () => {
    authState.context.actor.roles = ['Admin']
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    actionAuditState.recordActionAuditEvent.mockRejectedValueOnce(
      new Error('audit unavailable'),
    )

    const response = await postRequirementResponsibilityPersonVerify(
      jsonReq('POST', {
        hsaId: 'SE5560000001-owner1',
        mode: 'refresh',
        purpose: 'requirement_area_owner',
      }),
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({
      evidence: expect.any(String),
      person: { hsaId: 'SE5560000001-owner1' },
    })
    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining('verification action audit event'),
      expect.objectContaining({
        error: expect.objectContaining({ message: 'audit unavailable' }),
      }),
    )
    expect(securityAuditState.recordSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        detail: expect.objectContaining({ outcome: 'success' }),
      }),
    )
  })

  it('rejects non-Admin requirement area lead verification before HSA lookup', async () => {
    authState.context.actor.roles = []

    const r = await postRequirementResponsibilityPersonVerify(
      jsonReq('POST', {
        hsaId: 'SE5560000001-owner1',
        mode: 'refresh',
        purpose: 'requirement_area_owner',
      }),
    )

    expect(r.status).toBe(403)
    expect(hsaLookupState.lookupHsaPersonStrict).not.toHaveBeenCalled()
  })

  it('allows current requirement area lead to verify a new lead for handover', async () => {
    authState.context.actor.roles = []
    requirementAreaPermissionState.canManageAreaCoAuthors.mockResolvedValueOnce(
      true,
    )

    const r = await postRequirementResponsibilityPersonVerify(
      jsonReq('POST', {
        hsaId: 'SE5560000001-owner2',
        mode: 'refresh',
        purpose: 'requirement_area_owner',
        scopeId: 7,
      }),
    )

    expect(r.status).toBe(200)
    expect(
      requirementAreaPermissionState.canManageAreaCoAuthors,
    ).toHaveBeenCalledWith(expect.anything(), 7, 'SE5560000001-route', false)
    expect(hsaLookupState.lookupHsaPersonStrict).toHaveBeenCalledWith(
      'SE5560000001-owner2',
      expect.objectContaining({ attempt: expect.any(Object) }),
    )
  })

  it('requires scope for requirement area co-author verification', async () => {
    const r = await postRequirementResponsibilityPersonVerify(
      jsonReq('POST', {
        hsaId: 'SE5560000001-coa1',
        mode: 'refresh',
        purpose: 'requirement_area_co_author',
      }),
    )

    expect(r.status).toBe(403)
    expect(
      requirementAreaPermissionState.canManageAreaCoAuthors,
    ).not.toHaveBeenCalled()
    expect(hsaLookupState.lookupHsaPersonStrict).not.toHaveBeenCalled()
  })

  it('checks requirement area manager permission before co-author verification lookup', async () => {
    requirementAreaPermissionState.canManageAreaCoAuthors.mockResolvedValueOnce(
      true,
    )

    const r = await postRequirementResponsibilityPersonVerify(
      jsonReq('POST', {
        hsaId: 'SE5560000001-coa1',
        mode: 'refresh',
        purpose: 'requirement_area_co_author',
        scopeId: 7,
      }),
    )

    expect(r.status).toBe(200)
    expect(
      requirementAreaPermissionState.canManageAreaCoAuthors,
    ).toHaveBeenCalledWith(expect.anything(), 7, 'SE5560000001-route', false)
    expect(hsaLookupState.lookupHsaPersonStrict).toHaveBeenCalledWith(
      'SE5560000001-coa1',
      expect.objectContaining({ attempt: expect.any(Object) }),
    )
  })

  it('rejects requirement area co-author verification for content-only co-authors', async () => {
    requirementAreaPermissionState.canManageAreaCoAuthors.mockResolvedValueOnce(
      false,
    )

    const r = await postRequirementResponsibilityPersonVerify(
      jsonReq('POST', {
        hsaId: 'SE5560000001-coa1',
        mode: 'refresh',
        purpose: 'requirement_area_co_author',
        scopeId: 7,
      }),
    )

    expect(r.status).toBe(403)
    expect(hsaLookupState.lookupHsaPersonStrict).not.toHaveBeenCalled()
  })

  it('requires scope for requirement package co-author verification', async () => {
    const response = await postRequirementResponsibilityPersonVerify(
      jsonReq('POST', {
        hsaId: 'SE5560000001-coa1',
        mode: 'refresh',
        purpose: 'requirement_package_co_author',
      }),
    )

    expect(response.status).toBe(403)
    expect(hsaLookupState.lookupHsaPersonStrict).not.toHaveBeenCalled()
  })

  it('only allows an unscoped package lead verification for the actor', async () => {
    const denied = await postRequirementResponsibilityPersonVerify(
      jsonReq('POST', {
        hsaId: 'SE5560000001-other1',
        mode: 'refresh',
        purpose: 'requirement_package_lead',
      }),
    )
    expect(denied.status).toBe(403)
    expect(hsaLookupState.lookupHsaPersonStrict).not.toHaveBeenCalled()

    const allowed = await postRequirementResponsibilityPersonVerify(
      jsonReq('POST', {
        hsaId: 'SE5560000001-route',
        mode: 'refresh',
        purpose: 'requirement_package_lead',
      }),
    )
    expect(allowed.status).toBe(200)
    expect(hsaLookupState.lookupHsaPersonStrict).toHaveBeenCalledWith(
      'SE5560000001-route',
      expect.objectContaining({ attempt: expect.any(Object) }),
    )
  })

  it('checks specification assignment manager permission before scoped responsible verification lookup', async () => {
    specificationPermissionState.canManageSpecificationAssignments.mockResolvedValueOnce(
      false,
    )

    const r = await postRequirementResponsibilityPersonVerify(
      jsonReq('POST', {
        hsaId: 'SE5560000001-spec1',
        mode: 'refresh',
        purpose: 'requirements_specification_responsible',
        scopeId: 9,
      }),
    )

    expect(r.status).toBe(403)
    expect(
      specificationPermissionState.canManageSpecificationAssignments,
    ).toHaveBeenCalledWith(expect.anything(), 9, 'SE5560000001-route', false)
    expect(hsaLookupState.lookupHsaPersonStrict).not.toHaveBeenCalled()
  })

  it('allows specification responsibility verification without scope for the actor on create', async () => {
    const r = await postRequirementResponsibilityPersonVerify(
      jsonReq('POST', {
        hsaId: 'SE5560000001-route',
        mode: 'refresh',
        purpose: 'requirements_specification_responsible',
      }),
    )

    expect(r.status).toBe(200)
    expect(
      specificationPermissionState.canManageSpecificationAssignments,
    ).not.toHaveBeenCalled()
    expect(hsaLookupState.lookupHsaPersonStrict).toHaveBeenCalledWith(
      'SE5560000001-route',
      expect.objectContaining({ attempt: expect.any(Object) }),
    )
  })

  it('requires scope for specification responsibility verification of another HSA-id before lookup', async () => {
    const r = await postRequirementResponsibilityPersonVerify(
      jsonReq('POST', {
        hsaId: 'SE5560000001-spec1',
        mode: 'refresh',
        purpose: 'requirements_specification_responsible',
      }),
    )

    expect(r.status).toBe(403)
    expect(
      specificationPermissionState.canManageSpecificationAssignments,
    ).not.toHaveBeenCalled()
    expect(hsaLookupState.lookupHsaPersonStrict).not.toHaveBeenCalled()
  })
})

describe('specification-implementation-types routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('GET returns types', async () => {
    const r = await getImplTypes(
      new Request(
        'https://example.test/api/specification-implementation-types',
      ),
    )
    const j = (await r.json()) as { types: { id: number }[] }
    expect(j.types).toHaveLength(1)
  })
  it('POST creates with 201', async () => {
    const r = await postImplType(
      new Request('http://l', {
        method: 'POST',
        body: '{"nameSv":"A","nameEn":"B"}',
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    expect(r.status).toBe(201)
  })
  it('PUT updates', async () => {
    mockUpdateImpl.mockResolvedValue({ id: 1 })
    const r = await putImplType(
      jsonReq('PUT', { nameEn: 'X' }),
      makeParams('1'),
    )
    expect(((await r.json()) as { id: number }).id).toBe(1)
  })
  it('PUT rejects empty update payloads', async () => {
    const r = await putImplType(jsonReq('PUT', {}), makeParams('1'))
    const body = (await r.json()) as {
      error: string
      issues: Array<{ message: string }>
    }

    expect(r.status).toBe(400)
    expect(body.error).toBe('Invalid request')
    expect(body.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          message: 'At least one of nameEn or nameSv must be provided',
        }),
      ]),
    )
    expect(mockUpdateImpl).not.toHaveBeenCalled()
  })
  it('PUT returns 404 without audit when the implementation type is missing', async () => {
    mockUpdateImpl.mockResolvedValue(undefined)
    const r = await putImplType(
      jsonReq('PUT', { nameEn: 'Missing' }),
      makeParams('404'),
    )

    expect(r.status).toBe(404)
    await expect(r.json()).resolves.toEqual({ error: 'Not found' })
    expect(
      auditState.recordAdminPrivilegedActionSucceeded,
    ).not.toHaveBeenCalled()
  })
  it('DELETE deletes', async () => {
    mockDeleteImpl.mockResolvedValue(1)
    const r = await deleteImplType(
      new NextRequest('http://l', { method: 'DELETE' }),
      makeParams('1'),
    )
    expect(((await r.json()) as { ok: boolean }).ok).toBe(true)
  })
  it('DELETE returns 404 without auditing a missing implementation type', async () => {
    mockDeleteImpl.mockResolvedValue(0)

    const response = await deleteImplType(
      new NextRequest('http://l', { method: 'DELETE' }),
      makeParams('404'),
    )

    expect(response.status).toBe(404)
    await expect(response.json()).resolves.toEqual({ error: 'Not found' })
    expect(
      auditState.recordAdminPrivilegedActionSucceeded,
    ).not.toHaveBeenCalled()
  })
})

describe('specification-lifecycle-statuses routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it.each([
    [
      'en',
      'Built-in specification lifecycle statuses can be renamed but cannot be deleted.',
    ],
    [
      'sv',
      'Inbyggda livscykelstatusar för kravunderlag kan byta namn men kan inte tas bort.',
    ],
  ])(
    'DELETE explains protected deletion in %s without a success audit',
    async (locale, error) => {
      mockDeleteLifecycle.mockRejectedValue(
        new ProtectedSpecificationLifecycleStatusError(),
      )
      const response = await deleteLifecycle(
        new NextRequest(
          `http://l/api/specification-lifecycle-statuses/1?locale=${locale}`,
          { method: 'DELETE' },
        ),
        makeParams('1'),
      )
      expect(response.status).toBe(409)
      await expect(response.json()).resolves.toEqual({
        error,
        code: 'protected_specification_lifecycle_status',
      })
      expect(
        auditState.recordAdminPrivilegedActionSucceeded,
      ).not.toHaveBeenCalled()
    },
  )

  it('GET returns statuses', async () => {
    const r = await getLifecycleStatuses(
      new Request('https://example.test/api/specification-lifecycle-statuses'),
    )
    const j = (await r.json()) as { statuses: { id: number }[] }
    expect(j.statuses).toHaveLength(1)
  })
  it('POST creates with 201', async () => {
    const r = await postLifecycle(
      new Request('http://l', {
        method: 'POST',
        body: '{"nameSv":"A","nameEn":"B"}',
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    expect(r.status).toBe(201)
  })
  it('PUT updates', async () => {
    mockUpdateLifecycle.mockResolvedValue({ id: 1 })
    const r = await putLifecycle(
      jsonReq('PUT', { nameEn: 'X' }),
      makeParams('1'),
    )
    expect(((await r.json()) as { id: number }).id).toBe(1)
  })
  it('PUT rejects empty update payloads', async () => {
    const r = await putLifecycle(jsonReq('PUT', {}), makeParams('1'))
    const body = (await r.json()) as {
      error: string
      issues: Array<{ message: string }>
    }

    expect(r.status).toBe(400)
    expect(body.error).toBe('Invalid request')
    expect(body.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          message: 'At least one of nameEn or nameSv must be provided',
        }),
      ]),
    )
    expect(mockUpdateLifecycle).not.toHaveBeenCalled()
  })
  it('PUT returns 404 when the specification lifecycle status is missing', async () => {
    mockUpdateLifecycle.mockResolvedValue(undefined)
    const r = await putLifecycle(
      jsonReq('PUT', { nameEn: 'Missing' }),
      makeParams('404'),
    )

    expect(r.status).toBe(404)
    await expect(r.json()).resolves.toEqual({ error: 'Not found' })
  })
  it('DELETE deletes', async () => {
    mockDeleteLifecycle.mockResolvedValue(1)
    const r = await deleteLifecycle(
      new NextRequest('http://l', { method: 'DELETE' }),
      makeParams('5'),
    )
    expect(((await r.json()) as { ok: boolean }).ok).toBe(true)
  })
  it('DELETE returns 404 when the specification lifecycle status is missing', async () => {
    mockDeleteLifecycle.mockResolvedValue(0)
    const r = await deleteLifecycle(
      new NextRequest('http://l', { method: 'DELETE' }),
      makeParams('404'),
    )

    expect(r.status).toBe(404)
    await expect(r.json()).resolves.toEqual({ error: 'Not found' })
  })

  it('DELETE returns 409 when the specification lifecycle status is in use', async () => {
    mockDeleteLifecycle.mockRejectedValue(
      new Error(
        'The DELETE statement conflicted with the REFERENCE constraint',
      ),
    )
    const r = await deleteLifecycle(
      new NextRequest('http://l', { method: 'DELETE' }),
      makeParams('5'),
    )

    expect(r.status).toBe(409)
    await expect(r.json()).resolves.toEqual({
      error: 'Cannot delete: specification lifecycle status is in use',
    })
    expect(
      auditState.recordAdminPrivilegedActionSucceeded,
    ).not.toHaveBeenCalled()
  })

  it('DELETE returns 500 when lifecycle deletion fails unexpectedly', async () => {
    mockDeleteLifecycle.mockRejectedValue(new Error('database offline'))
    const r = await deleteLifecycle(
      new NextRequest('http://l', { method: 'DELETE' }),
      makeParams('5'),
    )

    expect(r.status).toBe(500)
    await expect(r.json()).resolves.toEqual({ error: 'Internal server error' })
    expect(
      auditState.recordAdminPrivilegedActionSucceeded,
    ).not.toHaveBeenCalled()
  })
})

describe('specification-governance-object-types routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('GET returns governance object types', async () => {
    const r = await getGovernanceObjectTypes(
      new Request(
        'https://example.test/api/specification-governance-object-types',
      ),
    )
    const j = (await r.json()) as { governanceObjectTypes: { id: number }[] }
    expect(j.governanceObjectTypes).toHaveLength(1)
  })
  it('POST creates with 201', async () => {
    const r = await postGovernanceObjectType(
      new Request('http://l', {
        method: 'POST',
        body: '{"nameSv":"A","nameEn":"B"}',
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    expect(r.status).toBe(201)
  })
  it('PUT updates', async () => {
    mockUpdateGovernanceObjectType.mockResolvedValue({ id: 1 })
    const r = await putGovernanceObjectType(
      jsonReq('PUT', { nameEn: 'X' }),
      makeParams('1'),
    )
    expect(((await r.json()) as { id: number }).id).toBe(1)
  })
  it('PUT rejects empty update payloads before opening the DB', async () => {
    const r = await putGovernanceObjectType(jsonReq('PUT', {}), makeParams('1'))

    expect(r.status).toBe(400)
    await expectInvalidRequest(r)
    expect(routeState.getRequestSqlServerDataSource).not.toHaveBeenCalled()
    expect(mockUpdateGovernanceObjectType).not.toHaveBeenCalled()
  })
  it('DELETE deletes', async () => {
    mockDeleteGovernanceObjectType.mockResolvedValue(1)
    const r = await deleteGovernanceObjectType(
      new NextRequest('http://l', { method: 'DELETE' }),
      makeParams('1'),
    )
    expect(((await r.json()) as { ok: boolean }).ok).toBe(true)
  })

  it('DELETE returns 404 without audit when the governance object type is missing', async () => {
    mockDeleteGovernanceObjectType.mockResolvedValue(0)
    const r = await deleteGovernanceObjectType(
      new NextRequest('http://l', { method: 'DELETE' }),
      makeParams('404'),
    )

    expect(r.status).toBe(404)
    await expect(r.json()).resolves.toEqual({ error: 'Not found' })
    expect(
      auditState.recordAdminPrivilegedActionSucceeded,
    ).not.toHaveBeenCalled()
  })

  it('returns 400 for invalid ids before opening the DB', async () => {
    const r = await putGovernanceObjectType(
      jsonReq('PUT', { nameEn: 'X' }),
      makeParams('abc'),
    )

    expect(r.status).toBe(400)
    expect(routeState.getRequestSqlServerDataSource).not.toHaveBeenCalled()
    expect(mockUpdateGovernanceObjectType).not.toHaveBeenCalled()
  })

  it('returns 404 when updating a missing governance object type', async () => {
    mockUpdateGovernanceObjectType.mockResolvedValue(undefined)
    const r = await putGovernanceObjectType(
      jsonReq('PUT', { nameEn: 'Missing' }),
      makeParams('404'),
    )

    expect(r.status).toBe(404)
    await expect(r.json()).resolves.toEqual({ error: 'Not found' })
  })
})

describe('specification-item-statuses catalog routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authState.context.actor.roles = ['Admin']
  })

  it('GET returns catalog statuses with linked item counts', async () => {
    const r = await getSpecItemStatuses(
      new Request(
        'https://example.test/api/catalog/specification-item-statuses',
      ),
    )

    expect(r.status).toBe(200)
    await expect(r.json()).resolves.toEqual({
      statuses: [
        {
          id: 5,
          isDeviationStatus: true,
          linkedItemCount: 3,
          nameEn: 'Deviated',
          nameSv: 'Avviken',
        },
      ],
    })
  })

  it('GET defaults the linked item count when a status has no count entry', async () => {
    mockListSpecItemStatuses.mockResolvedValueOnce([
      { id: 6, nameEn: 'Draft', nameSv: 'Utkast' },
    ])

    const response = await getSpecItemStatuses(
      new Request(
        'https://example.test/api/catalog/specification-item-statuses',
      ),
    )

    await expect(response.json()).resolves.toEqual({
      statuses: [
        {
          id: 6,
          isDeviationStatus: false,
          linkedItemCount: 0,
          nameEn: 'Draft',
          nameSv: 'Utkast',
        },
      ],
    })
  })

  it('GET by id returns linked requirement applications', async () => {
    const r = await getSpecItemStatus(
      new NextRequest('http://l', { method: 'GET' }),
      makeParams('5'),
    )

    expect(r.status).toBe(200)
    await expect(r.json()).resolves.toEqual({
      linkedItems: [],
      status: { id: 5 },
    })
  })

  it('GET by id rejects non-Admins before reading protected specification metadata', async () => {
    authState.context.actor.roles = []

    const response = await getSpecItemStatus(
      new NextRequest('http://l/api/catalog/specification-item-statuses/5', {
        method: 'GET',
      }),
      makeParams('5'),
    )

    expect(response.status).toBe(403)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    await expect(response.json()).resolves.toMatchObject({
      code: 'forbidden',
      error: 'Forbidden',
    })
    expect(routeState.getRequestSqlServerDataSource).not.toHaveBeenCalled()
    expect(mockGetSpecItemStatus).not.toHaveBeenCalled()
    expect(mockGetLinkedSpecificationItems).not.toHaveBeenCalled()
  })

  it('GET by id rejects invalid identifiers before opening the database', async () => {
    const response = await getSpecItemStatus(
      new NextRequest('http://l', { method: 'GET' }),
      makeParams('invalid'),
    )

    expect(response.status).toBe(400)
    expect(routeState.getRequestSqlServerDataSource).not.toHaveBeenCalled()
  })

  it('GET by id returns 404 when the catalog status is missing', async () => {
    mockGetSpecItemStatus.mockResolvedValueOnce(null)

    const response = await getSpecItemStatus(
      new NextRequest('http://l', { method: 'GET' }),
      makeParams('404'),
    )

    expect(response.status).toBe(404)
    await expect(response.json()).resolves.toEqual({ error: 'Not found' })
    expect(mockGetLinkedSpecificationItems).not.toHaveBeenCalled()
  })

  it('PUT returns 404 when the catalog status is missing', async () => {
    mockUpdateSpecItemStatus.mockResolvedValue(undefined)
    const r = await putSpecItemStatus(
      jsonReq('PUT', { nameEn: 'Missing' }),
      makeParams('404'),
    )

    expect(r.status).toBe(404)
    await expect(r.json()).resolves.toEqual({ error: 'Not found' })
  })

  it.each(['#abc', '94a3b8', '#94a3b8ff', '#94a3bg', ' #94a3b8'])(
    'PUT rejects invalid usage status color %s before opening the DB',
    async color => {
      const r = await putSpecItemStatus(
        jsonReq('PUT', { color }),
        makeParams('1'),
      )

      expect(r.status).toBe(400)
      await expect(r.json()).resolves.toMatchObject({
        error: 'Invalid request',
        issues: expect.arrayContaining([
          expect.objectContaining({ path: 'color' }),
        ]),
      })
      expect(routeState.getRequestSqlServerDataSource).not.toHaveBeenCalled()
      expect(mockUpdateSpecItemStatus).not.toHaveBeenCalled()
    },
  )

  it('PUT preserves a valid uppercase usage status color', async () => {
    mockUpdateSpecItemStatus.mockResolvedValue({ color: '#A1B2C3', id: 1 })

    const r = await putSpecItemStatus(
      jsonReq('PUT', { color: '#A1B2C3' }),
      makeParams('1'),
    )

    expect(r.status).toBe(200)
    expect(mockUpdateSpecItemStatus).toHaveBeenCalledWith(
      expect.anything(),
      1,
      { color: '#A1B2C3' },
    )
  })
})

describe('requirement-areas routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authState.context.actor = {
      displayName: 'Ada Admin',
      hsaId: 'SE5560000001-admin1',
      id: 'admin-sub',
      isAuthenticated: true,
      roles: ['Admin'],
      source: 'oidc',
    }
  })

  it('GET returns areas', async () => {
    const r = await getReqAreas(new Request('http://l/api/requirement-areas'))
    const j = (await r.json()) as { areas: { id: number }[] }
    expect(j.areas).toHaveLength(1)
  })
  it('POST creates with 201', async () => {
    const evidence = verificationEvidence(
      'SE5560000001-ta1',
      'requirement_area_owner',
    )
    const r = await postReqArea(
      jsonReq('POST', {
        name: 'Test area',
        ownerHsaId: 'SE5560000001-ta1',
        prefix: 'TA',
        verificationEvidence: evidence,
      }),
    )
    expect(r.status).toBe(201)
  })
})

describe('requirement-areas/[id] routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authState.context.actor = {
      displayName: 'Ada Admin',
      hsaId: 'SE5560000001-admin1',
      id: 'admin-sub',
      isAuthenticated: true,
      roles: ['Admin'],
      source: 'oidc',
    }
    requirementAreaPermissionState.canManageAreaCoAuthors.mockResolvedValue(
      true,
    )
  })

  it('PUT updates', async () => {
    mockUpdateReqArea.mockResolvedValue({ id: 1 })
    const r = await putReqArea(jsonReq('PUT', { name: 'X' }), makeParams('1'))
    expect(((await r.json()) as { id: number }).id).toBe(1)
  })
  it('GET and PUT manage requirement area co-authors', async () => {
    mockListRequirementAreaCoAuthors.mockResolvedValueOnce([
      {
        displayName: 'Co Author',
        email: null,
        hsaId: 'SE5560000001-coa1',
      },
    ])
    mockReplaceRequirementAreaCoAuthors.mockResolvedValueOnce({
      coAuthorHsaIds: ['SE5560000001-coa1'],
      requirementAreaId: 1,
    })
    responsibilityPersonState.getRequirementResponsibilityPerson.mockResolvedValueOnce(
      {
        email: null,
        givenName: 'Co',
        hsaId: 'SE5560000001-coa1',
        middleName: null,
        surname: 'Author',
      },
    )

    const getResponse = await getRequirementAreaCoAuthors(
      new NextRequest('http://l', { method: 'GET' }),
      makeParams('1'),
    )
    const putResponse = await putRequirementAreaCoAuthors(
      jsonReq(
        'PUT',
        coAuthorAssignmentBody(
          ['SE5560000001-coa1'],
          'requirement_area_co_author',
          1,
        ),
      ),
      makeParams('1'),
    )

    expect(getResponse.status).toBe(200)
    await expect(getResponse.json()).resolves.toMatchObject({
      coAuthors: [expect.objectContaining({ hsaId: 'SE5560000001-coa1' })],
    })
    expect(putResponse.status).toBe(200)
    expect(mockReplaceRequirementAreaCoAuthors).toHaveBeenCalledWith(
      expect.anything(),
      1,
      expect.objectContaining({
        changedBy: expect.objectContaining({
          displayName: 'Ada Admin',
          hsaId: 'SE5560000001-admin1',
        }),
        coAuthorHsaIds: ['SE5560000001-coa1'],
      }),
      expect.objectContaining({
        hsaId: 'SE5560000001-admin1',
        roles: ['Admin'],
      }),
    )
  })
  it('co-author routes reject invalid, missing, and unauthorized areas', async () => {
    const invalid = await getRequirementAreaCoAuthors(
      new NextRequest('http://l', { method: 'GET' }),
      makeParams('bad'),
    )
    const missing = await getRequirementAreaCoAuthors(
      new NextRequest('http://l', { method: 'GET' }),
      makeParams('404'),
    )
    requirementAreaPermissionState.canManageAreaCoAuthors.mockResolvedValueOnce(
      false,
    )
    const denied = await getRequirementAreaCoAuthors(
      new NextRequest('http://l', { method: 'GET' }),
      makeParams('1'),
    )
    const missingPut = await putRequirementAreaCoAuthors(
      jsonReq(
        'PUT',
        coAuthorAssignmentBody([], 'requirement_area_co_author', 404),
      ),
      makeParams('404'),
    )

    expect(invalid.status).toBe(400)
    expect(missing.status).toBe(404)
    expect(denied.status).toBe(403)
    expect(missingPut.status).toBe(404)
  })
  it('PUT area co-authors reports a concurrent disappearance', async () => {
    mockReplaceRequirementAreaCoAuthors.mockResolvedValueOnce(null)
    const response = await putRequirementAreaCoAuthors(
      jsonReq(
        'PUT',
        coAuthorAssignmentBody([], 'requirement_area_co_author', 1),
      ),
      makeParams('1'),
    )

    expect(response.status).toBe(404)
  })
  it('rejects oversized requirement area co-author lists', async () => {
    const response = await putRequirementAreaCoAuthors(
      jsonReq('PUT', {
        coAuthorHsaIds: Array.from(
          { length: 201 },
          (_value, index) => `SE5560000001-coa${index}`,
        ),
        verificationEvidence: [],
      }),
      makeParams('1'),
    )

    expect(response.status).toBe(400)
    await expectInvalidRequest(response, 'coAuthorHsaIds')
    expect(mockReplaceRequirementAreaCoAuthors).not.toHaveBeenCalled()
  })
  it('falls back to stable actor identifiers for area co-author changes', async () => {
    authState.context.actor.displayName = ' '
    authState.context.actor.id = ''
    mockReplaceRequirementAreaCoAuthors.mockResolvedValueOnce({
      coAuthorHsaIds: [],
      requirementAreaId: 1,
    })
    const response = await putRequirementAreaCoAuthors(
      jsonReq(
        'PUT',
        coAuthorAssignmentBody([], 'requirement_area_co_author', 1),
      ),
      makeParams('1'),
    )
    expect(response.status).toBe(200)
    expect(mockReplaceRequirementAreaCoAuthors).toHaveBeenCalledWith(
      expect.anything(),
      1,
      expect.objectContaining({
        changedBy: expect.objectContaining({
          displayName: 'SE5560000001-admin1',
        }),
      }),
      expect.objectContaining({
        hsaId: 'SE5560000001-admin1',
        roles: ['Admin'],
      }),
    )
  })
  it('PUT allows the current requirement area lead without Admin', async () => {
    authState.context.actor = {
      displayName: 'Olle Owner',
      hsaId: 'SE5560000001-owner1',
      id: 'owner-sub',
      isAuthenticated: true,
      roles: [],
      source: 'oidc',
    }
    requirementAreaPermissionState.canManageAreaCoAuthors.mockResolvedValueOnce(
      true,
    )
    mockUpdateReqArea.mockResolvedValue({ id: 1 })

    const r = await putReqArea(
      jsonReq('PUT', { description: 'Updated' }),
      makeParams('1'),
    )

    expect(r.status).toBe(200)
    expect(
      requirementAreaPermissionState.canManageAreaCoAuthors,
    ).toHaveBeenCalledWith(expect.anything(), 1, 'SE5560000001-owner1', false)
    expect(mockUpdateReqArea).toHaveBeenCalled()
  })
  it('PUT returns 403 when the actor is neither Admin nor current owner', async () => {
    authState.context.actor = {
      displayName: 'Other User',
      hsaId: 'SE5560000001-other1',
      id: 'other-sub',
      isAuthenticated: true,
      roles: [],
      source: 'oidc',
    }
    requirementAreaPermissionState.canManageAreaCoAuthors.mockResolvedValueOnce(
      false,
    )

    const r = await putReqArea(jsonReq('PUT', { name: 'X' }), makeParams('1'))

    expect(r.status).toBe(403)
    expect(mockUpdateReqArea).not.toHaveBeenCalled()
  })
  it('PUT rejects changing the owner to an existing area co-author', async () => {
    mockUpdateReqArea.mockRejectedValueOnce(
      validationError(
        'Requirement area lead cannot also be requirement area co-author',
        { reason: 'area_owner_cannot_be_co_author' },
      ),
    )

    const r = await putReqArea(
      jsonReq('PUT', {
        ownerHsaId: 'SE5560000001-coa1',
        verificationEvidence: verificationEvidence(
          'SE5560000001-coa1',
          'requirement_area_owner',
          1,
        ),
      }),
      makeParams('1'),
    )

    expect(r.status).toBe(400)
    await expect(r.json()).resolves.toMatchObject({
      error: 'Requirement area lead cannot also be requirement area co-author',
    })
    expect(mockUpdateReqArea).toHaveBeenCalledWith(
      expect.anything(),
      1,
      expect.objectContaining({ ownerHsaId: 'SE5560000001-coa1' }),
      expect.objectContaining({ audit: expect.any(Function) }),
    )
  })
  it('PUT returns 404 without audit when the requirement area is missing', async () => {
    mockUpdateReqArea.mockResolvedValue(undefined)
    const r = await putReqArea(
      jsonReq('PUT', { name: 'Missing' }),
      makeParams('404'),
    )

    expect(r.status).toBe(404)
    await expect(r.json()).resolves.toEqual({ error: 'Not found' })
    expect(
      auditState.recordAdminPrivilegedActionSucceeded,
    ).not.toHaveBeenCalled()
  })
  it('DELETE deletes', async () => {
    mockDeleteReqArea.mockResolvedValue(1)
    const r = await deleteReqArea(
      new NextRequest('http://l', { method: 'DELETE' }),
      makeParams('1'),
    )
    expect(((await r.json()) as { ok: boolean }).ok).toBe(true)
  })

  it('DELETE returns 404 without audit when the requirement area is missing', async () => {
    mockDeleteReqArea.mockResolvedValue(0)
    const r = await deleteReqArea(
      new NextRequest('http://l', { method: 'DELETE' }),
      makeParams('404'),
    )

    expect(r.status).toBe(404)
    await expect(r.json()).resolves.toEqual({ error: 'Not found' })
    expect(
      auditState.recordAdminPrivilegedActionSucceeded,
    ).not.toHaveBeenCalled()
  })

  it('DELETE returns 409 without audit when the requirement area is in use', async () => {
    mockDeleteReqArea.mockRejectedValue(
      new Error(
        'The DELETE statement conflicted with the REFERENCE constraint',
      ),
    )
    const r = await deleteReqArea(
      new NextRequest('http://l', { method: 'DELETE' }),
      makeParams('1'),
    )

    expect(r.status).toBe(409)
    await expect(r.json()).resolves.toEqual({
      error: 'Cannot delete: requirement area is in use',
    })
    expect(
      auditState.recordAdminPrivilegedActionSucceeded,
    ).not.toHaveBeenCalled()
  })

  it('returns 400 for invalid ids before opening the DB', async () => {
    const r = await deleteReqArea(
      new NextRequest('http://l', { method: 'DELETE' }),
      makeParams('abc'),
    )

    expect(r.status).toBe(400)
    expect(routeState.getRequestSqlServerDataSource).not.toHaveBeenCalled()
    expect(mockDeleteReqArea).not.toHaveBeenCalled()
  })
})

describe('requirement-specifications routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authState.context.actor = {
      displayName: 'Route Tester',
      hsaId: 'SE5560000001-route',
      id: 'route-test',
      isAuthenticated: true,
      roles: ['RequirementsEditor'],
      source: 'oidc',
    }
    routeState.query.mockResolvedValue([])
    mockCreatePkg.mockResolvedValue({ id: 2 })
    mockDeletePkg.mockResolvedValue({ status: 'deleted' })
    mockUpdatePkg.mockResolvedValue({
      specification: { id: 1 },
      status: 'updated',
    })
    specificationPermissionState.canAuthorSpecification.mockResolvedValue(true)
    specificationPermissionState.canManageSpecificationAssignments.mockResolvedValue(
      true,
    )
    mockGetSpecificationById.mockImplementation(async (_db, id) =>
      id === 404 ? null : { id, responsibleHsaId: 'SE5560000001-route' },
    )
  })

  it.each(['POST', 'PATCH', 'PUT'] as const)(
    '%s validates specification title and description limits after trimming',
    async method => {
      const send = (fields: Record<string, unknown>) =>
        method === 'POST'
          ? postPkg(jsonReq(method, specificationCreateBody(fields)))
          : (method === 'PATCH' ? patchPkg : putPkg)(
              jsonReq(method, fields),
              makeParams('1'),
            )
      for (const [field, value] of [
        ['name', 'x'.repeat(151)],
        ['businessNeedsReference', 'x'.repeat(301)],
        ['name', '   '],
      ]) {
        const response = await send({ [field]: value })
        expect(response.status).toBe(400)
        await expectInvalidRequest(response, field)
      }
      const response = await send({
        name: `  ${'x'.repeat(150)}  `,
        businessNeedsReference: `  ${'y'.repeat(300)}  `,
      })
      expect(response.status).toBe(method === 'POST' ? 201 : 200)
      await expect(response.json()).resolves.toMatchObject({
        id: method === 'POST' ? 2 : 1,
      })
      expect(
        method === 'POST' ? mockCreatePkg : mockUpdatePkg,
      ).toHaveBeenLastCalledWith(
        expect.anything(),
        ...(method === 'POST' ? [] : [1]),
        expect.objectContaining({
          name: 'x'.repeat(150),
          businessNeedsReference: 'y'.repeat(300),
        }),
        authState.context,
      )
      for (const description of [undefined, null, '', '   ']) {
        const optional = await send({
          name: 'Required title',
          businessNeedsReference: description,
        })
        expect(optional.status).toBe(method === 'POST' ? 201 : 200)
        await expect(optional.json()).resolves.toHaveProperty('id')
      }
    },
  )

  it('GET returns specifications', async () => {
    const r = await getPkgs(new NextRequest('http://l'))
    const j = (await r.json()) as {
      collectionPermissions: { canCreateSpecification: boolean }
      specifications: { id: number }[]
    }
    expect(j.specifications).toHaveLength(1)
    expect(j.collectionPermissions).toEqual({ canCreateSpecification: true })
    expect(requirementsRuntimeState.listSpecifications).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'rest' }),
      { includeRestFields: true, responseFormat: 'json' },
    )
  })
  it('GET maps runtime failures to the requirements error contract', async () => {
    requirementsRuntimeState.createRequirementsRestRuntime.mockRejectedValueOnce(
      validationError('Missing specification reference'),
    )

    const r = await getPkgs(new NextRequest('http://l'))

    expect(r.status).toBe(400)
    await expect(r.json()).resolves.toEqual({
      code: 'validation',
      error: 'Missing specification reference',
    })
  })
  it('GET returns a specification with actor permissions', async () => {
    const r = await getPkg(new NextRequest('http://l'), makeParams('1'))

    expect(r.status).toBe(200)
    await expect(r.json()).resolves.toMatchObject({
      id: 1,
      permissions: {
        canEditContent: true,
        canManageAssignments: true,
      },
    })
    expect(authState.assertAuthorized).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'get_specification_items',
        specificationId: 1,
      }),
      authState.context,
    )
    expect(mockListSpecificationCoAuthorHsaIds).toHaveBeenCalledWith(
      expect.anything(),
      1,
    )
  })
  it('GET maps invalid, missing, and denied specifications to HTTP errors', async () => {
    const invalid = await getPkg(new NextRequest('http://l'), makeParams('x'))
    const missing = await getPkg(new NextRequest('http://l'), makeParams('404'))
    authState.assertAuthorized.mockRejectedValueOnce(
      validationError('Specification access rejected'),
    )
    const rejected = await getPkg(new NextRequest('http://l'), makeParams('1'))

    expect(invalid.status).toBe(400)
    expect(missing.status).toBe(404)
    expect(rejected.status).toBe(400)
    await expect(rejected.json()).resolves.toMatchObject({
      error: 'Specification access rejected',
    })
  })
  it('GET co-authors returns assignments for an assignment manager', async () => {
    const r = await getSpecCoAuthors(
      new NextRequest('http://l'),
      makeParams('1'),
    )

    expect(r.status).toBe(200)
    await expect(r.json()).resolves.toEqual({
      coAuthors: [
        {
          displayName: 'Co Author',
          email: 'co.author@example.test',
          hsaId: 'SE5560000001-coa1',
        },
      ],
    })
  })
  it('GET co-authors rejects invalid, missing, and unauthorized scopes', async () => {
    const invalid = await getSpecCoAuthors(
      new NextRequest('http://l'),
      makeParams('x'),
    )
    const missing = await getSpecCoAuthors(
      new NextRequest('http://l'),
      makeParams('404'),
    )
    specificationPermissionState.canManageSpecificationAssignments.mockResolvedValueOnce(
      false,
    )
    const forbidden = await getSpecCoAuthors(
      new NextRequest('http://l'),
      makeParams('1'),
    )

    expect(invalid.status).toBe(400)
    expect(missing.status).toBe(404)
    expect(forbidden.status).toBe(403)
    expect(mockListSpecificationCoAuthors).not.toHaveBeenCalled()
  })
  it('POST creates with 201', async () => {
    const r = await postPkg(
      new NextRequest('http://l', {
        method: 'POST',
        body: JSON.stringify(specificationCreateBody()),
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    expect(r.status).toBe(201)
  })
  it('POST denies authenticated actors without a verified HSA-id', async () => {
    Object.assign(authState.context.actor, { hsaId: null })

    const r = await postPkg(
      jsonReq('POST', {
        name: 'A',
        specificationLifecycleStatusId: 4,
        specificationCode: 'A',
      }),
    )

    expect(r.status).toBe(403)
    await expect(r.json()).resolves.toMatchObject({
      code: 'forbidden',
      error: 'Forbidden',
    })
    expect(mockCreatePkg).not.toHaveBeenCalled()
    expect(actionAuditState.recordDeniedActionAuditEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        actor: expect.objectContaining({ hsaId: null }),
      }),
      expect.objectContaining({
        action: 'specification.create.denied',
        denialReason: 'specification_create_requires_hsa_id',
      }),
    )
  })
  it('POST accepts long existing-style specification codes', async () => {
    const r = await postPkg(
      jsonReq(
        'POST',
        specificationCreateBody({
          name: 'Playwright lifecycle',
          specificationCode: 'PLAYWRIGHT-LIFECYCLE-2026',
        }),
      ),
    )

    expect(r.status).toBe(201)
    expect(mockCreatePkg).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        specificationCode: 'PLAYWRIGHT-LIFECYCLE-2026',
      }),
      authState.context,
    )
  })
  it('POST returns 400 for malformed JSON bodies', async () => {
    const r = await postPkg(
      new NextRequest('http://l', {
        method: 'POST',
        body: '{',
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    expect(r.status).toBe(400)
    await expect(r.json()).resolves.toMatchObject({
      error: 'Invalid request',
      issues: [
        {
          code: 'invalid_json',
          path: '$',
        },
      ],
    })
    expect(routeState.getRequestSqlServerDataSource).not.toHaveBeenCalled()
    expect(mockCreatePkg).not.toHaveBeenCalled()
  })
  it.each([
    ['missing', { name: 'A', specificationCode: 'A' }],
    [
      'null',
      {
        name: 'A',
        specificationLifecycleStatusId: null,
        specificationCode: 'A',
      },
    ],
  ])('POST rejects %s specification lifecycle status', async (_label, body) => {
    const r = await postPkg(jsonReq('POST', body))

    expect(r.status).toBe(400)
    await expectInvalidRequest(r, 'specificationLifecycleStatusId')
    expect(routeState.getRequestSqlServerDataSource).not.toHaveBeenCalled()
    expect(mockCreatePkg).not.toHaveBeenCalled()
  })
  it.each([
    [
      'missing name',
      { specificationLifecycleStatusId: 4, specificationCode: 'VALID-CODE' },
      'name',
    ],
    [
      'empty name',
      {
        name: '',
        specificationLifecycleStatusId: 4,
        specificationCode: 'VALID-CODE',
      },
      'name',
    ],
    [
      'empty specificationCode',
      { name: 'A', specificationLifecycleStatusId: 4, specificationCode: '' },
      'specificationCode',
    ],
  ])('POST rejects %s', async (_label, body, path) => {
    const r = await postPkg(jsonReq('POST', body))

    expect(r.status).toBe(400)
    await expectInvalidRequest(r, path)
    expect(routeState.getRequestSqlServerDataSource).not.toHaveBeenCalled()
    expect(mockCreatePkg).not.toHaveBeenCalled()
  })
  it.each([
    ['lowercase', 'lowercase'],
    ['spaces', 'VALID SLUG'],
    ['invalid punctuation', 'VALID_SLUG'],
    ['repeated hyphens', 'VALID--SLUG'],
    ['leading hyphen', '-VALID-SLUG'],
    ['trailing hyphen', 'VALID-SLUG-'],
    ['numeric only', '123'],
    ['oversize', 'A'.repeat(451)],
  ])('POST rejects invalid specificationCode: %s', async (_label, code) => {
    const r = await postPkg(
      jsonReq('POST', specificationCreateBody({ specificationCode: code })),
    )

    expect(r.status).toBe(400)
    await expectInvalidRequest(r, 'specificationCode')
    expect(routeState.getRequestSqlServerDataSource).not.toHaveBeenCalled()
    expect(mockCreatePkg).not.toHaveBeenCalled()
  })
  it('POST sets the specification lead from the authenticated actor', async () => {
    const r = await postPkg(jsonReq('POST', specificationCreateBody()))

    expect(r.status).toBe(201)
    expect(mockCreatePkg).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        responsibleHsaId: 'SE5560000001-route',
        responsiblePerson: expect.objectContaining({
          hsaId: 'SE5560000001-route',
        }),
      }),
      authState.context,
    )
  })
  it('POST accepts the authenticated actor as the specification lead HSA-id', async () => {
    const r = await postPkg(
      jsonReq(
        'POST',
        specificationCreateBody({
          responsibleHsaId: 'SE5560000001-route',
        }),
      ),
    )

    expect(r.status).toBe(201)
    expect(mockCreatePkg).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        responsibleHsaId: 'SE5560000001-route',
        responsiblePerson: expect.objectContaining({
          hsaId: 'SE5560000001-route',
        }),
      }),
      authState.context,
    )
  })
  it('POST rejects a client-selected specification lead HSA-id', async () => {
    const r = await postPkg(
      jsonReq(
        'POST',
        specificationCreateBody({
          responsibleHsaId: 'SE5560000001-ada1',
        }),
      ),
    )

    expect(r.status).toBe(400)
    await expect(r.json()).resolves.toMatchObject({
      code: 'validation',
      error:
        'Specification lead must match the authenticated actor when creating a specification',
    })
    expect(routeState.getRequestSqlServerDataSource).not.toHaveBeenCalled()
    expect(mockCreatePkg).not.toHaveBeenCalled()
  })
  it('POST normalizes an empty optional lead HSA-id before ownership checks', async () => {
    const r = await postPkg(
      jsonReq('POST', specificationCreateBody({ responsibleHsaId: '   ' })),
    )

    expect(r.status).toBe(201)
    expect(mockCreatePkg).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        responsibleHsaId: 'SE5560000001-route',
      }),
      authState.context,
    )
  })
  it('POST rejects a client-selected specification lead display name', async () => {
    const r = await postPkg(
      jsonReq(
        'POST',
        specificationCreateBody({
          responsibleDisplayName: 'Ada Lovelace',
        }),
      ),
    )

    expect(r.status).toBe(400)
    await expectInvalidRequest(r)
    expect(routeState.getRequestSqlServerDataSource).not.toHaveBeenCalled()
    expect(mockCreatePkg).not.toHaveBeenCalled()
  })
  it('PUT updates', async () => {
    const r = await putPkg(jsonReq('PUT', { name: 'X' }), makeParams('1'))
    expect(r.status).toBe(200)
    await expect(r.json()).resolves.toEqual({ id: 1 })
    expect(mockUpdatePkg).toHaveBeenCalledWith(
      expect.anything(),
      1,
      { name: 'X' },
      authState.context,
    )
  })
  it.each([
    ['POST', 'create', mockCreatePkg],
    ['PUT', 'update', mockUpdatePkg],
  ] as const)(
    '%s preserves specification_code_taken for a named uniqueness race',
    async (method, _operation, mutation) => {
      mutation.mockRejectedValueOnce(
        conflictError('Specification code is already taken', {
          reason: 'specification_code_taken',
        }),
      )

      const r =
        method === 'POST'
          ? await postPkg(jsonReq('POST', specificationCreateBody()))
          : await putPkg(
              jsonReq('PUT', { specificationCode: 'TAKEN-CODE' }),
              makeParams('1'),
            )

      expect(r.status).toBe(409)
      await expect(r.json()).resolves.toEqual({
        error: 'specification_code_taken',
      })
    },
  )
  it.each(['update', 'delete'] as const)(
    '%s returns 404 when the audited workflow reports not_found',
    async operation => {
      if (operation === 'update') {
        mockUpdatePkg.mockResolvedValueOnce({ status: 'not_found' })
      } else {
        mockDeletePkg.mockResolvedValueOnce({ status: 'not_found' })
      }

      const r =
        operation === 'update'
          ? await putPkg(jsonReq('PUT', { name: 'X' }), makeParams('404'))
          : await deletePkg(
              new NextRequest('http://l', { method: 'DELETE' }),
              makeParams('404'),
            )

      expect(r.status).toBe(404)
      await expect(r.json()).resolves.toEqual({ error: 'Not found' })
    },
  )
  it.each(['create', 'update', 'delete'] as const)(
    'returns a sanitized 500 when %s audit persistence fails',
    async operation => {
      const injected =
        "Injected audit SQL failure for table action_audit_events token='secret'"
      if (operation === 'create') {
        mockCreatePkg.mockRejectedValueOnce(new Error(injected))
      } else if (operation === 'update') {
        mockUpdatePkg.mockRejectedValueOnce(new Error(injected))
      } else {
        mockDeletePkg.mockRejectedValueOnce(new Error(injected))
      }

      const r =
        operation === 'create'
          ? await postPkg(jsonReq('POST', specificationCreateBody()))
          : operation === 'update'
            ? await putPkg(jsonReq('PUT', { name: 'X' }), makeParams('1'))
            : await deletePkg(
                new NextRequest('http://l', { method: 'DELETE' }),
                makeParams('1'),
              )
      const payload = await r.json()

      expect(r.status).toBe(500)
      if (operation === 'update') {
        expect(payload).toMatchObject({
          code: 'write_failure',
          correlationId: expect.any(String),
          timestamp: expect.stringMatching(/^\d{4}-.+Z$/),
        })
      } else {
        expect(payload).toEqual({ error: 'Failed to process mutation' })
      }
      expect(JSON.stringify(payload)).not.toContain('action_audit_events')
      expect(JSON.stringify(payload)).not.toContain('secret')
    },
  )
  it('PUT rejects invalid updated specificationCode before persistence', async () => {
    const r = await putPkg(
      jsonReq('PUT', { specificationCode: '123' }),
      makeParams('1'),
    )

    expect(r.status).toBe(400)
    await expectInvalidRequest(r, 'specificationCode')
    expect(routeState.getRequestSqlServerDataSource).toHaveBeenCalledTimes(1)
    expect(mockUpdatePkg).not.toHaveBeenCalled()
  })
  it('PUT rejects clearing specification lifecycle status', async () => {
    const r = await putPkg(
      jsonReq('PUT', { specificationLifecycleStatusId: null }),
      makeParams('1'),
    )

    expect(r.status).toBe(400)
    await expectInvalidRequest(r, 'specificationLifecycleStatusId')
    expect(routeState.getRequestSqlServerDataSource).toHaveBeenCalledTimes(1)
    expect(mockUpdatePkg).not.toHaveBeenCalled()
  })
  it('PUT rejects specification assignment fields', async () => {
    const r = await putPkg(
      jsonReq('PUT', {
        responsibleHsaId: 'SE5560000001-rita1',
      }),
      makeParams('1'),
    )

    expect(r.status).toBe(400)
    await expectInvalidRequest(r)
    expect(routeState.getRequestSqlServerDataSource).toHaveBeenCalledTimes(1)
    expect(mockUpdatePkg).not.toHaveBeenCalled()
  })

  it('PUT responsible updates specification lead fields', async () => {
    mockUpdateSpecResponsible.mockResolvedValue({
      id: 1,
      responsibleHsaId: 'SE5560000001-rita1',
    })
    responsibilityPersonState.getRequirementResponsibilityPerson.mockResolvedValueOnce(
      {
        email: 'rita.reviewer@example.test',
        givenName: 'Rita',
        hsaId: 'SE5560000001-rita1',
        middleName: null,
        surname: 'Reviewer',
      },
    )
    const r = await putSpecResponsible(
      jsonReq('PUT', {
        responsibleHsaId: 'SE5560000001-rita1',
        verificationEvidence: verificationEvidence(
          'SE5560000001-rita1',
          'requirements_specification_responsible',
          1,
        ),
      }),
      makeParams('1'),
    )

    expect(r.status).toBe(200)
    expect(mockUpdateSpecResponsible).toHaveBeenCalledWith(
      expect.anything(),
      1,
      expect.objectContaining({
        responsibleHsaId: 'SE5560000001-rita1',
        responsiblePerson: expect.objectContaining({
          hsaId: 'SE5560000001-rita1',
        }),
      }),
      expect.objectContaining({
        hsaId: 'SE5560000001-route',
        roles: ['RequirementsEditor'],
      }),
    )
  })
  it('PUT rejects clearing the specification lead HSA-id', async () => {
    const r = await putPkg(
      jsonReq('PUT', {
        responsibleHsaId: '',
      }),
      makeParams('1'),
    )

    expect(r.status).toBe(400)
    await expectInvalidRequest(r)
    expect(routeState.getRequestSqlServerDataSource).toHaveBeenCalledTimes(1)
    expect(mockUpdatePkg).not.toHaveBeenCalled()
  })
  it('PUT returns 403 without specification author permission', async () => {
    specificationPermissionState.canAuthorSpecification.mockResolvedValueOnce(
      false,
    )

    const r = await putPkg(jsonReq('PUT', { name: 'X' }), makeParams('1'))

    expect(r.status).toBe(403)
    expect(mockUpdatePkg).not.toHaveBeenCalled()
  })
  it('PUT responsible rejects changing to an existing specification co-author', async () => {
    mockUpdateSpecResponsible.mockRejectedValueOnce(
      validationError(
        'Specification lead cannot also be specification co-author',
        { reason: 'specification_lead_cannot_be_co_author' },
      ),
    )
    responsibilityPersonState.getRequirementResponsibilityPerson.mockResolvedValueOnce(
      {
        email: 'coa1@example.test',
        givenName: 'Co',
        hsaId: 'SE5560000001-coa1',
        middleName: null,
        surname: 'Author',
      },
    )

    const r = await putSpecResponsible(
      jsonReq('PUT', {
        responsibleHsaId: 'SE5560000001-coa1',
        verificationEvidence: verificationEvidence(
          'SE5560000001-coa1',
          'requirements_specification_responsible',
          1,
        ),
      }),
      makeParams('1'),
    )

    expect(r.status).toBe(400)
    await expect(r.json()).resolves.toMatchObject({
      error: 'Specification lead cannot also be specification co-author',
    })
    expect(mockUpdatePkg).not.toHaveBeenCalled()
  })
  it('PUT co-authors replaces specification co-author assignments', async () => {
    mockReplaceSpecificationCoAuthors.mockResolvedValue({
      coAuthorHsaIds: ['SE5560000001-coa1'],
      specificationId: 1,
    })
    responsibilityPersonState.getRequirementResponsibilityPerson.mockResolvedValueOnce(
      {
        email: 'coa1@example.test',
        givenName: 'Co',
        hsaId: 'SE5560000001-coa1',
        middleName: null,
        surname: 'Author',
      },
    )

    const r = await putSpecCoAuthors(
      jsonReq(
        'PUT',
        coAuthorAssignmentBody(
          ['SE5560000001-coa1'],
          'requirements_specification_co_author',
          1,
        ),
      ),
      makeParams('1'),
    )

    expect(r.status).toBe(200)
    expect(mockReplaceSpecificationCoAuthors).toHaveBeenCalledWith(
      expect.anything(),
      1,
      expect.objectContaining({
        coAuthorHsaIds: ['SE5560000001-coa1'],
        coAuthorPeople: [
          expect.objectContaining({ hsaId: 'SE5560000001-coa1' }),
        ],
      }),
      expect.objectContaining({
        hsaId: 'SE5560000001-route',
        roles: ['RequirementsEditor'],
      }),
    )
  })
  it('rejects oversized specification co-author lists', async () => {
    const response = await putSpecCoAuthors(
      jsonReq('PUT', {
        coAuthorHsaIds: Array.from(
          { length: 201 },
          (_value, index) => `SE5560000001-coa${index}`,
        ),
        verificationEvidence: [],
      }),
      makeParams('1'),
    )

    expect(response.status).toBe(400)
    await expectInvalidRequest(response, 'coAuthorHsaIds')
    expect(mockReplaceSpecificationCoAuthors).not.toHaveBeenCalled()
  })
  it('GET lists specification co-authors and enforces assignment permission', async () => {
    mockListSpecificationCoAuthors.mockResolvedValueOnce([
      {
        displayName: 'Co Author',
        email: null,
        hsaId: 'SE5560000001-coa1',
      },
    ])
    const success = await getSpecCoAuthors(
      new NextRequest('http://l', { method: 'GET' }),
      makeParams('1'),
    )
    specificationPermissionState.canManageSpecificationAssignments.mockResolvedValueOnce(
      false,
    )
    const denied = await getSpecCoAuthors(
      new NextRequest('http://l', { method: 'GET' }),
      makeParams('1'),
    )
    const invalid = await getSpecCoAuthors(
      new NextRequest('http://l', { method: 'GET' }),
      makeParams('bad'),
    )

    expect(success.status).toBe(200)
    await expect(success.json()).resolves.toMatchObject({
      coAuthors: [expect.objectContaining({ hsaId: 'SE5560000001-coa1' })],
    })
    expect(denied.status).toBe(403)
    expect(invalid.status).toBe(400)
  })
  it('PUT co-authors returns not found when assignment scope disappears', async () => {
    mockGetSpecificationById
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)

    const r = await putSpecCoAuthors(
      jsonReq(
        'PUT',
        coAuthorAssignmentBody([], 'requirements_specification_co_author', 404),
      ),
      makeParams('404'),
    )

    expect(r.status).toBe(404)
    expect(mockReplaceSpecificationCoAuthors).not.toHaveBeenCalled()
  })
  it('PUT co-authors denies actors without assignment manager access', async () => {
    specificationPermissionState.canManageSpecificationAssignments.mockResolvedValueOnce(
      false,
    )

    const r = await putSpecCoAuthors(
      jsonReq(
        'PUT',
        coAuthorAssignmentBody([], 'requirements_specification_co_author', 1),
      ),
      makeParams('1'),
    )

    expect(r.status).toBe(403)
    expect(mockReplaceSpecificationCoAuthors).not.toHaveBeenCalled()
  })
  it('PUT co-authors returns not found when persistence loses the scope', async () => {
    mockReplaceSpecificationCoAuthors.mockResolvedValueOnce(null)

    const r = await putSpecCoAuthors(
      jsonReq(
        'PUT',
        coAuthorAssignmentBody([], 'requirements_specification_co_author', 1),
      ),
      makeParams('1'),
    )

    expect(r.status).toBe(404)
  })
  it.each([
    { displayName: '', id: 'actor-id' },
    { displayName: '', id: '', hsaId: 'SE5560000001-route' },
  ])(
    'PUT co-authors records a stable assignment actor fallback: $id',
    async actorIdentity => {
      Object.assign(authState.context.actor, actorIdentity)
      mockReplaceSpecificationCoAuthors.mockResolvedValueOnce({
        coAuthorHsaIds: [],
        specificationId: 1,
      })

      const r = await putSpecCoAuthors(
        jsonReq(
          'PUT',
          coAuthorAssignmentBody([], 'requirements_specification_co_author', 1),
        ),
        makeParams('1'),
      )

      expect(r.status).toBe(200)
      expect(mockReplaceSpecificationCoAuthors).toHaveBeenCalledWith(
        expect.anything(),
        1,
        expect.objectContaining({
          changedBy: expect.objectContaining({
            displayName:
              actorIdentity.id ||
              ('hsaId' in actorIdentity ? actorIdentity.hsaId : undefined),
          }),
        }),
        expect.objectContaining({
          hsaId: 'SE5560000001-route',
          roles: ['RequirementsEditor'],
        }),
      )
    },
  )
  it('PUT responsible denies actors without assignment manager access', async () => {
    specificationPermissionState.canManageSpecificationAssignments.mockResolvedValueOnce(
      false,
    )

    const r = await putSpecResponsible(
      jsonReq('PUT', {
        responsibleHsaId: 'SE5560000001-rita1',
        verificationEvidence: verificationEvidence(
          'SE5560000001-rita1',
          'requirements_specification_responsible',
          1,
        ),
      }),
      makeParams('1'),
    )

    expect(r.status).toBe(403)
    expect(mockUpdateSpecResponsible).not.toHaveBeenCalled()
  })
  it('PUT responsible returns not found when assignment scope disappears', async () => {
    mockGetSpecificationById
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)

    const r = await putSpecResponsible(
      jsonReq('PUT', {
        responsibleHsaId: 'SE5560000001-rita1',
        verificationEvidence: verificationEvidence(
          'SE5560000001-rita1',
          'requirements_specification_responsible',
          404,
        ),
      }),
      makeParams('404'),
    )

    expect(r.status).toBe(404)
    expect(mockUpdateSpecResponsible).not.toHaveBeenCalled()
  })
  it('PUT responsible returns not found when persistence loses the scope', async () => {
    mockUpdateSpecResponsible.mockResolvedValueOnce(null)

    const r = await putSpecResponsible(
      jsonReq('PUT', {
        responsibleHsaId: 'SE5560000001-rita1',
        verificationEvidence: verificationEvidence(
          'SE5560000001-rita1',
          'requirements_specification_responsible',
          1,
        ),
      }),
      makeParams('1'),
    )

    expect(r.status).toBe(404)
  })
  it('DELETE deletes', async () => {
    const r = await deletePkg(
      new NextRequest('http://l', { method: 'DELETE' }),
      makeParams('1'),
    )
    expect(r.status).toBe(200)
    expect(((await r.json()) as { ok: boolean }).ok).toBe(true)
    expect(mockDeletePkg).toHaveBeenCalledWith(
      expect.anything(),
      1,
      authState.context,
    )
  })
})

describe('requirement-packages routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authState.context.actor = {
      displayName: 'Route Tester',
      hsaId: 'SE5560000001-route',
      id: 'route-test',
      isAuthenticated: true,
      roles: ['Admin'],
      source: 'oidc',
    }
    routeState.query.mockResolvedValue([{ id: 1 }])
    mockGetRequirementPackageById.mockResolvedValue({
      id: 1,
      leadHsaId: 'SE5560000001-route',
    })
  })

  it('GET returns requirementPackages', async () => {
    const r = await getRequirementPackages(new Request('http://l'))
    const j = (await r.json()) as { requirementPackages: { id: number }[] }
    expect(j.requirementPackages).toHaveLength(1)
    expect(mockListRequirementPackages).toHaveBeenCalledWith(
      expect.anything(),
      { includeArchived: false, includeIds: undefined },
    )
  })
  it('GET includes bounded selected package IDs', async () => {
    const r = await getRequirementPackages(
      new Request('http://l?includeIds=7&includeIds=8'),
    )

    expect(r.status).toBe(200)
    expect(mockListRequirementPackages).toHaveBeenCalledWith(
      expect.anything(),
      { includeArchived: false, includeIds: [7, 8] },
    )
  })
  it('GET accepts 200 selected package IDs and rejects a 201st', async () => {
    const acceptedParams = new URLSearchParams()
    for (let id = 1; id <= 200; id += 1) {
      acceptedParams.append('includeIds', String(id))
    }

    const accepted = await getRequirementPackages(
      new Request(`http://l?${acceptedParams.toString()}`),
    )

    expect(accepted.status).toBe(200)
    expect(mockListRequirementPackages).toHaveBeenCalledWith(
      expect.anything(),
      {
        includeArchived: false,
        includeIds: Array.from({ length: 200 }, (_value, index) => index + 1),
      },
    )

    acceptedParams.append('includeIds', '201')
    vi.clearAllMocks()
    const rejected = await getRequirementPackages(
      new Request(`http://l?${acceptedParams.toString()}`),
    )

    expect(rejected.status).toBe(400)
    await expectInvalidRequest(rejected, 'includeIds')
    expect(mockListRequirementPackages).not.toHaveBeenCalled()
  })
  it('GET rejects invalid selected package IDs', async () => {
    const r = await getRequirementPackages(new Request('http://l?includeIds=0'))

    expect(r.status).toBe(400)
    await expectInvalidRequest(r)
    expect(mockListRequirementPackages).not.toHaveBeenCalled()
  })
  it('GET returns 400 for invalid query parameters', async () => {
    const r = await getRequirementPackages(
      new Request('http://l?includeArchived=maybe'),
    )

    expect(r.status).toBe(400)
    await expectInvalidRequest(r)
    expect(routeState.getRequestSqlServerDataSource).not.toHaveBeenCalled()
  })
  it('POST creates with 201', async () => {
    const r = await postRequirementPackage(
      new Request('http://l', {
        method: 'POST',
        body: '{"name":"A","purposeAndScope":"Purpose and scope"}',
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    expect(r.status).toBe(201)
  })
  it('POST allows requirement area authors and assigns actor as package lead', async () => {
    authState.context.actor.roles = []
    requirementAreaPermissionState.canAuthorAnyArea.mockResolvedValueOnce(true)

    const r = await postRequirementPackage(
      new Request('http://l', {
        method: 'POST',
        body: '{"name":"A","purposeAndScope":"Purpose and scope"}',
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    expect(r.status).toBe(201)
    expect(
      requirementAreaPermissionState.canAuthorAnyArea,
    ).toHaveBeenCalledWith(expect.anything(), 'SE5560000001-route', false)
    expect(mockCreateRequirementPackage).toHaveBeenCalledWith(
      routeState.transactionDb,
      expect.objectContaining({
        leadHsaId: 'SE5560000001-route',
        name: 'A',
        purposeAndScope: 'Purpose and scope',
      }),
      { useExistingTransaction: true },
    )
  })
  it('POST creates requirement package and audit row in one transaction', async () => {
    const r = await postRequirementPackage(
      new Request('http://l', {
        method: 'POST',
        body: '{"name":"A","purposeAndScope":"Purpose and scope"}',
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    expect(r.status).toBe(201)
    expect(routeState.transaction).toHaveBeenCalledTimes(1)
    expect(mockCreateRequirementPackage).toHaveBeenCalledWith(
      routeState.transactionDb,
      expect.objectContaining({
        leadHsaId: 'SE5560000001-route',
        name: 'A',
        purposeAndScope: 'Purpose and scope',
      }),
      { useExistingTransaction: true },
    )
    expect(actionAuditState.recordAllowedActionAuditEvent).toHaveBeenCalledWith(
      routeState.transactionDb,
      expect.anything(),
      expect.objectContaining({
        action: 'requirement_package.create',
        targetId: 2,
        targetKind: 'requirement_package',
      }),
    )
  })
  it('POST returns 400 for invalid payload', async () => {
    const r = await postRequirementPackage(
      new Request('http://l', {
        method: 'POST',
        body: '{"name":""}',
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    expect(r.status).toBe(400)
    await expectInvalidRequest(r)
    expect(mockCreateRequirementPackage).not.toHaveBeenCalled()
  })
  it('POST rejects package co-author fields in metadata payloads', async () => {
    const r = await postRequirementPackage(
      jsonReq('POST', {
        coAuthorHsaIds: ['SE5560000001-coa1'],
        name: 'A',
        purposeAndScope: 'Purpose and scope',
      }),
    )

    expect(r.status).toBe(400)
    await expectInvalidRequest(r)
    expect(mockCreateRequirementPackage).not.toHaveBeenCalled()
  })
  it('POST rejects client-supplied package lead fields', async () => {
    const r = await postRequirementPackage(
      jsonReq('POST', {
        leadDisplayName: 'Client Lead',
        leadHsaId: 'SE5560000001-client1',
        name: 'A',
        purposeAndScope: 'Purpose and scope',
      }),
    )

    expect(r.status).toBe(400)
    await expectInvalidRequest(r)
    expect(mockCreateRequirementPackage).not.toHaveBeenCalled()
  })
  it('POST returns 403 when actor lacks requirement area author access', async () => {
    authState.context.actor.roles = []
    requirementAreaPermissionState.canAuthorAnyArea.mockResolvedValueOnce(false)

    const r = await postRequirementPackage(
      jsonReq('POST', { name: 'A', purposeAndScope: 'Purpose and scope' }),
    )

    expect(r.status).toBe(403)
    await expect(r.json()).resolves.toMatchObject({
      code: 'forbidden',
      error: 'Forbidden',
    })
    expect(mockCreateRequirementPackage).not.toHaveBeenCalled()
  })
  it('POST returns 403 when actor HSA-id is missing', async () => {
    Object.assign(authState.context.actor, { hsaId: null, roles: [] })

    const r = await postRequirementPackage(
      jsonReq('POST', { name: 'A', purposeAndScope: 'Purpose and scope' }),
    )

    expect(r.status).toBe(403)
    await expect(r.json()).resolves.toMatchObject({
      code: 'forbidden',
      error: 'Forbidden',
    })
    expect(mockCreateRequirementPackage).not.toHaveBeenCalled()
  })
  it('PUT updates', async () => {
    mockUpdateRequirementPackage.mockResolvedValue({ id: 1 })
    const r = await putRequirementPackage(
      jsonReq('PUT', { name: 'X' }),
      makeParams('1'),
    )
    expect(((await r.json()) as { id: number }).id).toBe(1)
  })
  it('PUT allows clearing purpose and scope with an empty string', async () => {
    mockUpdateRequirementPackage.mockResolvedValue({ id: 1 })

    const r = await putRequirementPackage(
      jsonReq('PUT', { purposeAndScope: '' }),
      makeParams('1'),
    )

    expect(r.status).toBe(200)
    expect(mockUpdateRequirementPackage).toHaveBeenCalledWith(
      expect.anything(),
      1,
      expect.objectContaining({ purposeAndScope: '' }),
    )
  })
  it('PUT rejects changing the lead to an existing persisted co-author', async () => {
    mockGetRequirementPackageById.mockResolvedValueOnce({
      coAuthors: [
        {
          createdAt: '2026-05-02T08:00:00.000Z',
          displayName: 'Co Author',
          email: null,
          hsaId: 'SE5560000001-coa1',
        },
      ],
      id: 1,
      leadHsaId: 'SE5560000001-lead1',
    })

    const r = await putRequirementPackage(
      jsonReq('PUT', {
        leadHsaId: 'SE5560000001-coa1',
        verificationEvidence: verificationEvidence(
          'SE5560000001-coa1',
          'requirement_package_lead',
          1,
        ),
      }),
      makeParams('1'),
    )

    expect(r.status).toBe(400)
    await expect(r.json()).resolves.toMatchObject({
      error: 'Package lead cannot also be package co-author',
    })
    expect(mockUpdateRequirementPackage).not.toHaveBeenCalled()
  })
  it('PUT returns 400 for empty updates', async () => {
    const r = await putRequirementPackage(jsonReq('PUT', {}), makeParams('1'))

    expect(r.status).toBe(400)
    await expectInvalidRequest(r)
    expect(routeState.getRequestSqlServerDataSource).toHaveBeenCalledTimes(1)
    expect(mockUpdateRequirementPackage).not.toHaveBeenCalled()
  })
  it('PUT rejects package co-author fields in metadata payloads', async () => {
    const r = await putRequirementPackage(
      jsonReq('PUT', { coAuthorHsaIds: ['SE5560000001-coa1'] }),
      makeParams('1'),
    )

    expect(r.status).toBe(400)
    await expectInvalidRequest(r)
    expect(routeState.getRequestSqlServerDataSource).toHaveBeenCalledTimes(1)
    expect(mockUpdateRequirementPackage).not.toHaveBeenCalled()
  })
  it('GET co-authors returns package co-author assignments', async () => {
    mockListRequirementPackageCoAuthors.mockResolvedValueOnce([
      {
        displayName: 'Co Author',
        email: 'co.author@example.test',
        hsaId: 'SE5560000001-coa1',
      },
    ])

    const r = await getRequirementPackageCoAuthors(
      new NextRequest('http://l', { method: 'GET' }),
      makeParams('1'),
    )

    expect(r.status).toBe(200)
    await expect(r.json()).resolves.toMatchObject({
      coAuthors: [
        {
          displayName: 'Co Author',
          email: 'co.author@example.test',
          hsaId: 'SE5560000001-coa1',
        },
      ],
    })
    expect(mockListRequirementPackageCoAuthors).toHaveBeenCalledWith(
      expect.anything(),
      1,
    )
  })
  it('co-author routes validate ids and report missing packages', async () => {
    const invalid = await getRequirementPackageCoAuthors(
      new NextRequest('http://l', { method: 'GET' }),
      makeParams('bad'),
    )
    mockGetRequirementPackageById.mockResolvedValueOnce(null)
    const missingGet = await getRequirementPackageCoAuthors(
      new NextRequest('http://l', { method: 'GET' }),
      makeParams('404'),
    )
    mockGetRequirementPackageById.mockResolvedValueOnce(null)
    const missingPut = await putRequirementPackageCoAuthors(
      jsonReq(
        'PUT',
        coAuthorAssignmentBody([], 'requirement_package_co_author', 404),
      ),
      makeParams('404'),
    )
    expect(invalid.status).toBe(400)
    expect(missingGet.status).toBe(404)
    expect(missingPut.status).toBe(404)
  })
  it('handles package co-author concurrent deletion and actor-name fallback', async () => {
    authState.context.actor.displayName = ' '
    authState.context.actor.id = ''
    mockReplaceRequirementPackageCoAuthors.mockResolvedValueOnce(null)
    const disappeared = await putRequirementPackageCoAuthors(
      jsonReq(
        'PUT',
        coAuthorAssignmentBody([], 'requirement_package_co_author', 1),
      ),
      makeParams('1'),
    )
    expect(disappeared.status).toBe(404)

    mockReplaceRequirementPackageCoAuthors.mockResolvedValueOnce({
      coAuthorHsaIds: [],
      requirementPackageId: 1,
    })
    const success = await putRequirementPackageCoAuthors(
      jsonReq(
        'PUT',
        coAuthorAssignmentBody([], 'requirement_package_co_author', 1),
      ),
      makeParams('1'),
    )
    expect(success.status).toBe(200)
    expect(mockReplaceRequirementPackageCoAuthors).toHaveBeenLastCalledWith(
      expect.anything(),
      1,
      expect.objectContaining({
        changedBy: expect.objectContaining({
          displayName: 'SE5560000001-route',
        }),
      }),
    )
  })
  it('PUT co-authors replaces package co-author assignments', async () => {
    mockReplaceRequirementPackageCoAuthors.mockResolvedValue({
      coAuthorHsaIds: ['SE5560000001-coa1'],
      requirementPackageId: 1,
    })
    responsibilityPersonState.getRequirementResponsibilityPerson.mockResolvedValueOnce(
      {
        email: 'coa1@example.test',
        givenName: 'Co',
        hsaId: 'SE5560000001-coa1',
        middleName: null,
        surname: 'Author',
      },
    )

    const r = await putRequirementPackageCoAuthors(
      jsonReq(
        'PUT',
        coAuthorAssignmentBody(
          ['SE5560000001-coa1'],
          'requirement_package_co_author',
          1,
        ),
      ),
      makeParams('1'),
    )

    expect(r.status).toBe(200)
    expect(mockReplaceRequirementPackageCoAuthors).toHaveBeenCalledWith(
      expect.anything(),
      1,
      expect.objectContaining({
        coAuthorHsaIds: ['SE5560000001-coa1'],
        coAuthorPeople: [
          expect.objectContaining({ hsaId: 'SE5560000001-coa1' }),
        ],
      }),
    )
    expect(actionAuditState.recordAllowedActionAuditEvent).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        action: 'requirement_package.co_authors.update',
        targetId: 1,
        targetKind: 'requirement_package',
      }),
    )
  })
  it('PUT co-authors rejects duplicate package co-author HSA-ids', async () => {
    const r = await putRequirementPackageCoAuthors(
      jsonReq('PUT', {
        coAuthorHsaIds: ['SE5560000001-coa1', 'SE5560000001-coa1'],
      }),
      makeParams('1'),
    )

    expect(r.status).toBe(400)
    await expectInvalidRequest(r, 'coAuthorHsaIds')
    expect(mockReplaceRequirementPackageCoAuthors).not.toHaveBeenCalled()
  })
  it('PUT co-authors rejects oversized package co-author lists', async () => {
    const r = await putRequirementPackageCoAuthors(
      jsonReq('PUT', {
        coAuthorHsaIds: Array.from(
          { length: 201 },
          (_value, index) => `SE5560000001-coa${index}`,
        ),
      }),
      makeParams('1'),
    )

    expect(r.status).toBe(400)
    await expectInvalidRequest(r, 'coAuthorHsaIds')
    expect(mockReplaceRequirementPackageCoAuthors).not.toHaveBeenCalled()
  })
  it('PUT returns 403 without Admin before updating', async () => {
    authState.context.actor.roles = []
    routeState.query.mockResolvedValueOnce([])

    const r = await putRequirementPackage(
      jsonReq('PUT', { name: 'X' }),
      makeParams('1'),
    )

    expect(r.status).toBe(403)
    expect(mockUpdateRequirementPackage).not.toHaveBeenCalled()
  })
  it('DELETE deletes', async () => {
    mockDeleteRequirementPackage.mockResolvedValue({
      cleanup: {
        affectedAnswerIds: [],
        affectedRequirementIds: [],
        removedLinkCount: 0,
      },
      deletedCount: 1,
    })
    const r = await deleteRequirementPackage(
      new NextRequest('http://l', { method: 'DELETE' }),
      makeParams('1'),
    )
    expect(((await r.json()) as { ok: boolean }).ok).toBe(true)
  })
  it('DELETE still succeeds when cleanup audit recording fails', async () => {
    mockDeleteRequirementPackage.mockResolvedValue({
      cleanup: {
        affectedAnswerIds: [3],
        affectedRequirementIds: [7],
        removedLinkCount: 1,
      },
      deletedCount: 1,
    })
    cleanupAuditState.recordRequirementSelectionCleanupAudit.mockRejectedValueOnce(
      new Error('audit failed'),
    )
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

    try {
      const r = await deleteRequirementPackage(
        new NextRequest('http://l', { method: 'DELETE' }),
        makeParams('1'),
      )

      expect(r.status).toBe(200)
      expect(((await r.json()) as { ok: boolean }).ok).toBe(true)
      expect(
        cleanupAuditState.recordRequirementSelectionCleanupAudit,
      ).toHaveBeenCalled()
      expect(consoleError).toHaveBeenCalledWith(
        'Failed to record requirement-selection cleanup audit after package deletion',
        expect.objectContaining({
          detail: expect.objectContaining({
            originAction: 'requirement_package.delete',
            originTargetId: 1,
            originTargetKind: 'requirement_package',
          }),
        }),
      )
    } finally {
      consoleError.mockRestore()
    }
  })
  it('DELETE returns 403 without Admin before deleting', async () => {
    authState.context.actor.roles = []

    const r = await deleteRequirementPackage(
      new NextRequest('http://l', { method: 'DELETE' }),
      makeParams('1'),
    )

    expect(r.status).toBe(403)
    expect(mockDeleteRequirementPackage).not.toHaveBeenCalled()
  })

  it('POST archive archives a requirement package', async () => {
    mockArchiveRequirementPackage.mockResolvedValue({
      cleanup: {
        affectedAnswerIds: [],
        affectedRequirementIds: [],
        removedLinkCount: 0,
      },
      requirementPackage: { id: 1 },
    })

    const r = await archiveRequirementPackage(
      new NextRequest('http://l', { method: 'POST' }),
      makeParams('1'),
    )

    expect(((await r.json()) as { id: number }).id).toBe(1)
  })

  it('POST archive returns 403 without Admin before archiving', async () => {
    authState.context.actor.roles = []

    const r = await archiveRequirementPackage(
      new NextRequest('http://l', { method: 'POST' }),
      makeParams('1'),
    )

    expect(r.status).toBe(403)
    expect(mockArchiveRequirementPackage).not.toHaveBeenCalled()
  })

  it('DELETE returns 404 without audit when the requirement package is missing', async () => {
    mockDeleteRequirementPackage.mockResolvedValue({
      cleanup: {
        affectedAnswerIds: [],
        affectedRequirementIds: [],
        removedLinkCount: 0,
      },
      deletedCount: 0,
    })
    mockGetRequirementPackageById.mockResolvedValueOnce(null)
    const r = await deleteRequirementPackage(
      new NextRequest('http://l', { method: 'DELETE' }),
      makeParams('404'),
    )

    expect(r.status).toBe(404)
    await expect(r.json()).resolves.toEqual({ error: 'Not found' })
    expect(
      auditState.recordAdminPrivilegedActionSucceeded,
    ).not.toHaveBeenCalled()
  })
})

describe('norm-references routes', () => {
  const setUnauthenticatedActor = () => {
    authState.context.actor = {
      ...authState.context.actor,
      isAuthenticated: false,
      roles: [],
    }
  }

  beforeEach(() => {
    vi.clearAllMocks()
    authState.context.actor = {
      displayName: 'Route Tester',
      hsaId: 'SE5560000001-route',
      id: 'route-test',
      isAuthenticated: true,
      roles: ['Admin'],
      source: 'oidc',
    }
    mockListNormReferences.mockResolvedValue([{ id: 1 }])
    mockCreateNormReference.mockResolvedValue({ id: 2 })
    mockUpdateNormReference.mockResolvedValue({ id: 1 })
    mockDeleteNormReference.mockResolvedValue(1)
    mockGetNormReferenceById.mockResolvedValue({ id: 1 })
    mockGetNormReferenceUsage.mockResolvedValue({
      libraryRequirementCount: 1,
      localRequirementCount: 2,
    })
    mockArchiveNormReference.mockResolvedValue({ id: 1, isArchived: true })
    mockReactivateNormReference.mockResolvedValue({
      id: 1,
      isArchived: false,
    })
  })

  it('GET defaults to active norm references', async () => {
    const r = await getNormReferences(
      new Request('http://l/api/norm-references'),
    )
    const j = (await r.json()) as { normReferences: { id: number }[] }

    expect(j.normReferences).toHaveLength(1)
    expect(mockListNormReferences).toHaveBeenCalledWith(expect.anything(), {
      includeArchived: false,
      includeIds: undefined,
    })
  })

  it('GET accepts includeArchived and includeIds', async () => {
    const r = await getNormReferences(
      new Request(
        'http://l/api/norm-references?includeArchived=true&includeIds=7&includeIds=8',
      ),
    )

    expect(r.status).toBe(200)
    expect(mockListNormReferences).toHaveBeenCalledWith(expect.anything(), {
      includeArchived: true,
      includeIds: [7, 8],
    })
  })

  it('GET accepts 200 selected norm IDs and rejects a 201st', async () => {
    const acceptedParams = new URLSearchParams()
    for (let id = 1; id <= 200; id += 1) {
      acceptedParams.append('includeIds', String(id))
    }

    const accepted = await getNormReferences(
      new Request(`http://l/api/norm-references?${acceptedParams.toString()}`),
    )

    expect(accepted.status).toBe(200)
    expect(mockListNormReferences).toHaveBeenCalledWith(expect.anything(), {
      includeArchived: false,
      includeIds: Array.from({ length: 200 }, (_value, index) => index + 1),
    })

    acceptedParams.append('includeIds', '201')
    vi.clearAllMocks()
    const rejected = await getNormReferences(
      new Request(`http://l/api/norm-references?${acceptedParams.toString()}`),
    )

    expect(rejected.status).toBe(400)
    await expectInvalidRequest(rejected, 'includeIds')
    expect(mockListNormReferences).not.toHaveBeenCalled()
  })

  it('GET returns 400 for invalid includeArchived', async () => {
    const r = await getNormReferences(
      new Request('http://l/api/norm-references?includeArchived=maybe'),
    )

    expect(r.status).toBe(400)
    await expectInvalidRequest(r)
    expect(mockListNormReferences).not.toHaveBeenCalled()
  })

  it('POST returns 401 without an authenticated actor before creating', async () => {
    setUnauthenticatedActor()

    const r = await postNormReference(
      jsonReq('POST', {
        issuer: 'ISO',
        name: 'ISO 27001',
        reference: 'ISO/IEC 27001:2022',
        type: 'Standard',
      }),
    )

    expect(r.status).toBe(401)
    expect(mockCreateNormReference).not.toHaveBeenCalled()
  })

  it('POST creates for an authenticated user', async () => {
    authState.context.actor.roles = []

    const r = await postNormReference(
      jsonReq('POST', {
        issuer: 'ISO',
        name: 'ISO 27001',
        reference: 'ISO/IEC 27001:2022',
        type: 'Standard',
      }),
    )

    expect(r.status).toBe(201)
    expect(mockCreateNormReference).toHaveBeenCalled()
  })

  it('POST returns a stable conflict for an explicit duplicate norm-reference ID', async () => {
    mockCreateNormReference.mockRejectedValueOnce(
      Object.assign(
        new Error(
          "Cannot insert duplicate key row in object 'dbo.norm_references' with unique index 'uq_norm_references_norm_reference_id'.",
        ),
        { number: 2601 },
      ),
    )

    const r = await postNormReference(
      jsonReq('POST', {
        issuer: 'ISO',
        name: 'ISO 27001',
        normReferenceId: 'ISO-27001',
        reference: 'ISO/IEC 27001:2022',
        type: 'Standard',
      }),
    )

    expect(r.status).toBe(409)
    await expect(r.json()).resolves.toEqual({
      code: 'conflict',
      details: { reason: 'norm_reference_id_exists' },
      error: 'Norm reference ID already exists',
    })
    expect(
      actionAuditState.recordAllowedActionAuditEvent,
    ).not.toHaveBeenCalled()
  })

  it('PUT returns 403 without Admin before updating', async () => {
    authState.context.actor.roles = []

    const r = await putNormReference(
      jsonReq('PUT', { name: 'Updated' }),
      makeParams('1'),
    )

    expect(r.status).toBe(403)
    expect(mockUpdateNormReference).not.toHaveBeenCalled()
  })

  it('PUT updates with Admin', async () => {
    const r = await putNormReference(
      jsonReq('PUT', { name: 'Updated' }),
      makeParams('1'),
    )

    expect(r.status).toBe(200)
    expect(mockUpdateNormReference).toHaveBeenCalledWith(expect.anything(), 1, {
      name: 'Updated',
    })
  })

  it('DELETE returns 401 without an authenticated actor before deleting', async () => {
    setUnauthenticatedActor()

    const r = await deleteNormReference(
      new NextRequest('http://l', { method: 'DELETE' }),
      makeParams('1'),
    )

    expect(r.status).toBe(401)
    expect(mockDeleteNormReference).not.toHaveBeenCalled()
  })

  it('DELETE returns usage conflict when the norm reference is linked', async () => {
    mockDeleteNormReference.mockResolvedValue(0)

    const r = await deleteNormReference(
      new NextRequest('http://l', { method: 'DELETE' }),
      makeParams('1'),
    )

    expect(r.status).toBe(409)
    await expect(r.json()).resolves.toEqual({
      error: 'Norm reference is in use',
      usage: {
        libraryRequirementCount: 1,
        localRequirementCount: 2,
      },
    })
  })

  it('DELETE returns 404 when the norm reference is missing', async () => {
    mockDeleteNormReference.mockResolvedValue(0)
    mockGetNormReferenceById.mockResolvedValue(null)

    const r = await deleteNormReference(
      new NextRequest('http://l', { method: 'DELETE' }),
      makeParams('404'),
    )

    expect(r.status).toBe(404)
    await expect(r.json()).resolves.toEqual({ error: 'Not found' })
  })

  it('POST archive returns 401 without an authenticated actor before archiving', async () => {
    setUnauthenticatedActor()

    const r = await archiveNormReference(
      new NextRequest('http://l', { method: 'POST' }),
      makeParams('1'),
    )

    expect(r.status).toBe(401)
    expect(mockArchiveNormReference).not.toHaveBeenCalled()
  })

  it('POST archive requires Admin', async () => {
    authState.context.actor.roles = []

    const r = await archiveNormReference(
      new NextRequest('http://l', { method: 'POST' }),
      makeParams('1'),
    )

    expect(r.status).toBe(403)
    expect(mockArchiveNormReference).not.toHaveBeenCalled()
  })

  it('POST archive archives with Admin', async () => {
    const r = await archiveNormReference(
      new NextRequest('http://l', { method: 'POST' }),
      makeParams('1'),
    )

    expect(r.status).toBe(200)
    expect(mockArchiveNormReference).toHaveBeenCalledWith(expect.anything(), 1)
  })

  it('POST reactivate returns 401 without an authenticated actor before reactivating', async () => {
    setUnauthenticatedActor()

    const r = await reactivateNormReference(
      new NextRequest('http://l', { method: 'POST' }),
      makeParams('1'),
    )

    expect(r.status).toBe(401)
    expect(mockReactivateNormReference).not.toHaveBeenCalled()
  })

  it('POST reactivate requires Admin', async () => {
    authState.context.actor.roles = []

    const r = await reactivateNormReference(
      new NextRequest('http://l', { method: 'POST' }),
      makeParams('1'),
    )

    expect(r.status).toBe(403)
    expect(mockReactivateNormReference).not.toHaveBeenCalled()
  })

  it('POST reactivate reactivates with Admin', async () => {
    const r = await reactivateNormReference(
      new NextRequest('http://l', { method: 'POST' }),
      makeParams('1'),
    )

    expect(r.status).toBe(200)
    expect(mockReactivateNormReference).toHaveBeenCalledWith(
      expect.anything(),
      1,
    )
  })

  it.each([
    {
      route: '/api/norm-reference-actions/1/archive',
      handler: archiveNormReference,
      failMutation: mockArchiveNormReference,
    },
    {
      route: '/api/norm-references/1/reactivate',
      handler: reactivateNormReference,
      failMutation: mockReactivateNormReference,
    },
  ])(
    'returns a support reference for a failed POST $route',
    async ({ route, handler, failMutation }) => {
      failMutation.mockRejectedValueOnce(new Error('SQL driver diagnostics'))
      const response = await handler(
        new NextRequest(`http://localhost${route}`, { method: 'POST' }),
        makeParams('1'),
      )
      expect(response.status).toBe(500)
      expect(await response.json()).toEqual({
        code: 'write_failure',
        correlationId: expect.any(String),
        error:
          'The operation could not be confirmed. Check saved state before repeating the operation.',
        timestamp: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T.+Z$/u),
      })
    },
  )
})

describe('read-only taxonomy routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('requirement-types GET returns types', async () => {
    const r = await getTypes(
      new Request('https://example.test/api/requirement-types'),
    )
    const j = (await r.json()) as { types: { id: number }[] }
    expect(j.types).toHaveLength(1)
  })

  it('quality-characteristics GET returns categories', async () => {
    const req = new NextRequest('http://l/api/quality-characteristics')
    const r = await getTypeCats(req)
    const j = (await r.json()) as { qualityCharacteristics: { id: number }[] }
    expect(j.qualityCharacteristics).toHaveLength(1)
  })

  it('quality-characteristics GET with typeId filter', async () => {
    const req = new NextRequest('http://l/api/quality-characteristics?typeId=1')
    const r = await getTypeCats(req)
    const j = (await r.json()) as { qualityCharacteristics: { id: number }[] }
    expect(j.qualityCharacteristics).toHaveLength(1)
  })

  it('quality-characteristics GET returns 400 for invalid typeId', async () => {
    const req = new NextRequest(
      'http://l/api/quality-characteristics?typeId=abc',
    )
    const r = await getTypeCats(req)
    expect(r.status).toBe(400)
    await expectInvalidRequest(r, 'typeId')
    expect(routeState.getRequestSqlServerDataSource).not.toHaveBeenCalled()
  })

  it('quality-characteristics POST creates with 201', async () => {
    const r = await postTypeCat(
      new Request('http://l', {
        method: 'POST',
        body: JSON.stringify({
          chapterId: '3.1',
          nameSv: 'Sv',
          nameEn: 'En',
          requirementTypeId: 1,
        }),
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    expect(r.status).toBe(201)
  })

  it('quality-characteristics POST returns 400 for invalid payload', async () => {
    const r = await postTypeCat(
      new Request('http://l', {
        method: 'POST',
        body: JSON.stringify({ nameSv: 'Sv' }),
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    expect(r.status).toBe(400)
    await expectInvalidRequest(r)
    expect(routeState.getRequestSqlServerDataSource).not.toHaveBeenCalled()
  })

  it('quality-characteristics POST returns 400 for invalid parentId', async () => {
    const r = await postTypeCat(
      new Request('http://l', {
        method: 'POST',
        body: JSON.stringify({
          chapterId: '3.1',
          nameSv: 'Sv',
          nameEn: 'En',
          requirementTypeId: 1,
          parentId: 'abc',
        }),
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    expect(r.status).toBe(400)
    await expectInvalidRequest(r, 'parentId')
    expect(routeState.getRequestSqlServerDataSource).not.toHaveBeenCalled()
  })

  it('quality-characteristics POST returns 400 for invalid chapterId', async () => {
    const r = await postTypeCat(
      new Request('http://l', {
        method: 'POST',
        body: JSON.stringify({
          chapterId: 'chapter-3',
          nameSv: 'Sv',
          nameEn: 'En',
          requirementTypeId: 1,
        }),
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    expect(r.status).toBe(400)
    await expectInvalidRequest(r, 'chapterId')
    expect(routeState.getRequestSqlServerDataSource).not.toHaveBeenCalled()
  })

  it('requirement-categories GET returns categories', async () => {
    const r = await getCats(
      new Request('https://example.test/api/requirement-categories'),
    )
    const j = (await r.json()) as { categories: { id: number }[] }
    expect(j.categories).toHaveLength(1)
  })
})
