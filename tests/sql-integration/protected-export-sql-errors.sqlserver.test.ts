import { NextRequest } from 'next/server'
import { QueryFailedError } from 'typeorm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST as exportAccessReview } from '@/app/api/admin/access-reviews/[id]/export/route'
import { POST as exportArchive } from '@/app/api/admin/archiving/exports/route'
import { POST as exportDataSubject } from '@/app/api/privacy/data-subject-export/route'
import { resetAuthConfigForTests } from '@/lib/auth/config'
import { readResponseMessage } from '@/lib/http/response-message'
import { attachVerifiedActor } from '@/lib/requirements/auth'
import { AiVerificationSqlLogger } from '@/lib/typeorm/ai-verification-sql-logger'
import { useSqlIntegrationDatabase } from './helpers/sql-test-database'

const { getDataSource } = vi.hoisted(() => ({ getDataSource: vi.fn() }))

vi.mock('@/lib/db', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  getRequestSqlServerDataSource: getDataSource,
}))

const protectedQueryFixture = 'missing_protected_export_fixture'
const cases = [
  {
    family: 'data_subject',
    path: '/api/privacy/data-subject-export',
    table: 'specification_agreements',
    delivery: 'json',
    handler: exportDataSubject,
    origin: 'TypeORM',
  },
  {
    family: 'data_subject',
    path: '/api/privacy/data-subject-export',
    table: 'specification_agreements',
    delivery: 'pdf',
    handler: exportDataSubject,
    origin: 'driver',
  },
  {
    family: 'archive',
    path: '/api/admin/archiving/exports',
    table: 'archiving_retention_policies',
    delivery: 'json',
    handler: exportArchive,
    origin: 'TypeORM',
  },
  {
    family: 'archive',
    path: '/api/admin/archiving/exports',
    table: 'archiving_retention_policies',
    delivery: 'json',
    handler: exportArchive,
    origin: 'driver',
  },
  {
    family: 'access_review',
    path: '/api/admin/access-reviews/42/export',
    table: 'access_review_runs',
    delivery: 'json',
    handler: exportAccessReview,
    origin: 'TypeORM',
  },
  {
    family: 'access_review',
    path: '/api/admin/access-reviews/42/export',
    table: 'access_review_runs',
    delivery: 'pdf',
    handler: exportAccessReview,
    origin: 'driver',
  },
] as const

function postExport(path: string, body: object): NextRequest {
  const request = new NextRequest(`https://example.test${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://example.test',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify(body),
  })
  attachVerifiedActor(request, {
    displayName: 'SQL Export Tester',
    hsaId: 'SE5560000001-sqltest1',
    id: 'sql-export-tester',
    isAuthenticated: true,
    roles: ['PrivacyOfficer'],
    source: 'oidc',
  })
  return request
}

describe('protected export SQL diagnostics', () => {
  const database = useSqlIntegrationDatabase()

  beforeEach(() => {
    resetAuthConfigForTests()
    for (const [key, value] of Object.entries({
      AUTH_OIDC_CLIENT_ID: 'sql-integration-client',
      AUTH_OIDC_CLIENT_SECRET: 'sql-integration-client-secret',
      AUTH_OIDC_ISSUER_URL: 'https://idp.example.test',
      AUTH_OIDC_POST_LOGOUT_REDIRECT_URI: 'https://example.test/',
      AUTH_OIDC_REDIRECT_URI: 'https://example.test/api/auth/callback',
      AUTH_SESSION_COOKIE_PASSWORD:
        'sql-integration-session-secret-at-least-32-characters',
    })) {
      vi.stubEnv(key, value)
    }
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    resetAuthConfigForTests()
  })

  it.each(cases)(
    'returns the restricted SQL reference for $family $delivery collection failures from $origin',
    async ({ path, table, family, delivery, handler, origin }) => {
      const db = database()
      getDataSource.mockResolvedValue(db)
      const logger = db.logger
      db.logger = new AiVerificationSqlLogger(['error'])
      const createQueryRunner = db.createQueryRunner.bind(db)
      vi.spyOn(db, 'createQueryRunner').mockImplementation(mode => {
        const runner = createQueryRunner(mode)
        const query = runner.query.bind(runner)
        vi.spyOn(runner, 'query').mockImplementation(async (sql, ...args) => {
          if (!sql.includes(`FROM ${table}`)) return query(sql, ...args)
          try {
            return await query(
              sql.replace(table, protectedQueryFixture),
              ...args,
            )
          } catch (error) {
            if (origin === 'driver' && error instanceof QueryFailedError)
              throw error.driverError
            throw error
          }
        })
        return runner
      })

      const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {})
      const infoLog = vi.spyOn(console, 'info').mockImplementation(() => {})
      try {
        const request = postExport(
          path,
          family === 'archive'
            ? { policyId: 42, previewToken: 'test-preview-token' }
            : { delivery },
        )
        const response = await handler(request, {
          params: Promise.resolve({ id: '42' }),
        })

        expect(response.status).toBe(500)
        expect(response.headers.get('Cache-Control')).toBe('no-store')
        expect(response.headers.get('Content-Type')).toContain(
          'application/json',
        )
        expect(response.headers.has('Content-Disposition')).toBe(false)
        expect(response.headers.has('X-Generated-Output-Bytes')).toBe(false)
        const body = await response.clone().json()
        expect(body).toEqual({
          code: 'sql_failure',
          correlationId: expect.any(String),
          error: expect.any(String),
          timestamp: expect.any(String),
        })
        expect(new Date(body.timestamp).toISOString()).toBe(body.timestamp)
        const notice = await readResponseMessage(response, 'sv')
        expect(notice).toContain(body.correlationId)
        expect(notice).toContain(body.timestamp)
        expect(notice).toContain('sql_failure')

        const logs = [...errorLog.mock.calls, ...infoLog.mock.calls]
        const records = logs.flatMap(([value]) => {
          if (typeof value !== 'string' || !value.startsWith('{')) return []
          return [JSON.parse(value)]
        })
        expect(
          records.filter(record => record.event === 'sql.operation.failed'),
        ).toEqual([
          expect.objectContaining({
            channel: 'restricted-governance-diagnostics',
            correlation_id: body.correlationId,
            timestamp: body.timestamp,
            error: {
              message: 'Protected SQL operation failed',
              name: origin === 'TypeORM' ? 'QueryFailedError' : 'RequestError',
              sql: expect.objectContaining({ number: 208 }),
            },
          }),
        ])
        expect(
          records.filter(record => record.report_family === family),
        ).toEqual([
          expect.objectContaining({
            channel: 'restricted-report-observability',
            generated_file: 'not_ready',
            output_format: delivery,
            output_outcome: 'technical_error',
            output_stage: 'data',
            server_transfer: 'not_started',
            client_receipt: 'unknown',
          }),
        ])
        const securityEvents = records
          .filter(record => record.channel === 'security-audit')
          .map(record => record.event)
        expect(securityEvents).not.toEqual(
          expect.arrayContaining([
            expect.stringMatching(
              /(?:access_review|admin.archiving)\.exported|privacy\.data_subject_export\.generated/,
            ),
          ]),
        )
        expect(JSON.stringify([body, logs])).not.toContain(
          protectedQueryFixture,
        )
        expect(await db.query('SELECT 1 AS usable')).toEqual([{ usable: 1 }])
      } finally {
        db.logger = logger
      }
    },
  )
})
