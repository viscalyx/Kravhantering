import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  createArea,
  deleteArea,
  listAreas,
  updateArea,
} from '@/lib/dal/requirement-areas'
import { createSpecificationLocalRequirement } from '@/lib/dal/requirements-specifications'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { createSpecificationAgreementWorkflow } from '@/lib/specifications/agreements'
import { runTransientCleanupCommand } from '@/lib/transient-cleanup/cli'
import { cleanupSchemaFingerprint } from '@/lib/transient-cleanup/schema'
import { createAppDataSource } from '@/lib/typeorm/data-source'
import { verifyRuntimeSqlConnection } from '@/lib/typeorm/runtime-verification'
import {
  getSqlServerRuntimePermissionStatus,
  reconcileSqlServerRuntimePermissions,
  resetSqlServerDatabase,
  runSqlServerMigrations,
  SQL_SERVER_RUNTIME_ROLE,
  seedSqlServerDatabase,
} from '@/scripts/db-sqlserver-admin.mjs'
import { requireTestValue } from '@/tests/helpers/require-test-value'
import RuntimeRoleMigration from '@/typeorm/migrations/0054_runtime_role.mjs'
import { RUNTIME_PERMISSION_MANIFEST } from '@/typeorm/runtime-permission-manifest.mjs'
import {
  createSpecificationFixture,
  makeRequestContext,
  resolveSqlIntegrationTestsUrl,
} from './helpers/sql-test-database'

const RUNTIME_LOGIN = 'kravhantering_runtime_test'
const RUNTIME_PASSWORD = 'RoleOnly!Passw0rd842'
const MIGRATION_LOGIN = 'kravhantering_migration_test'
const MIGRATION_PASSWORD = 'SchemaOnly!Passw0rd517'

function connectionStringFor(
  baseConnectionString: string,
  username: string,
  password: string,
  database?: string,
): string {
  const url = new URL(baseConnectionString)
  url.username = username
  url.password = password
  if (database) url.pathname = `/${encodeURIComponent(database)}`
  return url.toString()
}

describe('least-privilege SQL Server runtime role', () => {
  const adminConnectionString = resolveSqlIntegrationTestsUrl()
  const parsedAdminConnectionString = new URL(adminConnectionString)
  const adminUsername = decodeURIComponent(parsedAdminConnectionString.username)
  const adminPassword = decodeURIComponent(parsedAdminConnectionString.password)
  const integrationDatabase = decodeURIComponent(
    parsedAdminConnectionString.pathname.replace(/^\//u, ''),
  )
  const migrationProbeDatabase = `${integrationDatabase}_migration_identity`
  const migrationProbeAdminUrl = connectionStringFor(
    adminConnectionString,
    adminUsername,
    adminPassword,
    migrationProbeDatabase,
  )
  const migrationProbeUrl = connectionStringFor(
    adminConnectionString,
    MIGRATION_LOGIN,
    MIGRATION_PASSWORD,
    migrationProbeDatabase,
  )
  const masterDb = createAppDataSource({
    url: connectionStringFor(
      adminConnectionString,
      adminUsername,
      adminPassword,
      'master',
    ),
  })
  const adminDb = createAppDataSource({ url: adminConnectionString })
  const runtimeDb = createAppDataSource({
    url: connectionStringFor(
      adminConnectionString,
      RUNTIME_LOGIN,
      RUNTIME_PASSWORD,
    ),
  })
  const migrationDb = createAppDataSource({
    url: connectionStringFor(
      adminConnectionString,
      MIGRATION_LOGIN,
      MIGRATION_PASSWORD,
    ),
  })

  beforeAll(async () => {
    // This suite owns its baseline even when seed suites ran earlier.
    await resetSqlServerDatabase(adminConnectionString)
    await runSqlServerMigrations(adminConnectionString, {
      expectedRuntimeUsers: [],
    })
    await masterDb.initialize()
    await adminDb.initialize()
    await masterDb.query(`
      IF EXISTS (SELECT 1 FROM sys.sql_logins WHERE name = N'${RUNTIME_LOGIN}')
        ALTER LOGIN [${RUNTIME_LOGIN}] WITH PASSWORD = '${RUNTIME_PASSWORD}'
      ELSE
        CREATE LOGIN [${RUNTIME_LOGIN}] WITH PASSWORD = '${RUNTIME_PASSWORD}'

      IF EXISTS (SELECT 1 FROM sys.sql_logins WHERE name = N'${MIGRATION_LOGIN}')
        ALTER LOGIN [${MIGRATION_LOGIN}] WITH PASSWORD = '${MIGRATION_PASSWORD}'
      ELSE
        CREATE LOGIN [${MIGRATION_LOGIN}] WITH PASSWORD = '${MIGRATION_PASSWORD}'
    `)
    await adminDb.query(`
      IF DATABASE_PRINCIPAL_ID(N'${RUNTIME_LOGIN}') IS NULL
        CREATE USER [${RUNTIME_LOGIN}] FOR LOGIN [${RUNTIME_LOGIN}]
      IF DATABASE_PRINCIPAL_ID(N'${MIGRATION_LOGIN}') IS NULL
        CREATE USER [${MIGRATION_LOGIN}] FOR LOGIN [${MIGRATION_LOGIN}]

      IF NOT EXISTS (
        SELECT 1
        FROM sys.database_role_members AS members
        INNER JOIN sys.database_principals AS roles
          ON roles.principal_id = members.role_principal_id
        INNER JOIN sys.database_principals AS principals
          ON principals.principal_id = members.member_principal_id
        WHERE roles.name = N'${SQL_SERVER_RUNTIME_ROLE}'
          AND principals.name = N'${RUNTIME_LOGIN}'
      )
        ALTER ROLE [${SQL_SERVER_RUNTIME_ROLE}] ADD MEMBER [${RUNTIME_LOGIN}]

      IF IS_ROLEMEMBER(N'db_datareader', N'${RUNTIME_LOGIN}') <> 1
        ALTER ROLE [db_datareader] ADD MEMBER [${RUNTIME_LOGIN}]
      IF IS_ROLEMEMBER(N'db_datawriter', N'${RUNTIME_LOGIN}') <> 1
        ALTER ROLE [db_datawriter] ADD MEMBER [${RUNTIME_LOGIN}]

      IF NOT EXISTS (
        SELECT 1
        FROM sys.database_role_members AS members
        INNER JOIN sys.database_principals AS roles
          ON roles.principal_id = members.role_principal_id
        INNER JOIN sys.database_principals AS principals
          ON principals.principal_id = members.member_principal_id
        WHERE roles.name = N'db_owner'
          AND principals.name = N'${MIGRATION_LOGIN}'
      )
        ALTER ROLE [db_owner] ADD MEMBER [${MIGRATION_LOGIN}]
    `)
    await runtimeDb.initialize()
    await migrationDb.initialize()
    await reconcileSqlServerRuntimePermissions(migrationDb, {
      expectedRuntimeUsers: [RUNTIME_LOGIN],
    })
  })

  afterAll(async () => {
    if (runtimeDb.isInitialized) await runtimeDb.destroy()
    if (migrationDb.isInitialized) await migrationDb.destroy()
    if (adminDb.isInitialized) {
      await adminDb.query(`
        IF OBJECT_ID(N'runtime_role_ddl_probe', N'U') IS NOT NULL
          DROP TABLE [runtime_role_ddl_probe]
        IF DATABASE_PRINCIPAL_ID(N'${RUNTIME_LOGIN}') IS NOT NULL
          DROP USER [${RUNTIME_LOGIN}]
        IF DATABASE_PRINCIPAL_ID(N'${MIGRATION_LOGIN}') IS NOT NULL
          DROP USER [${MIGRATION_LOGIN}]
      `)
      await adminDb.destroy()
    }
    if (masterDb.isInitialized) {
      await masterDb.query(`
        IF DB_ID(N'${migrationProbeDatabase}') IS NOT NULL
        BEGIN
          ALTER DATABASE [${migrationProbeDatabase}]
            SET SINGLE_USER WITH ROLLBACK IMMEDIATE
          DROP DATABASE [${migrationProbeDatabase}]
        END
        IF EXISTS (SELECT 1 FROM sys.sql_logins WHERE name = N'${RUNTIME_LOGIN}')
          DROP LOGIN [${RUNTIME_LOGIN}]
        IF EXISTS (SELECT 1 FROM sys.sql_logins WHERE name = N'${MIGRATION_LOGIN}')
          DROP LOGIN [${MIGRATION_LOGIN}]
      `)
      await masterDb.destroy()
    }
  })

  it('verifies the actual application connection with the runtime permission contract', async () => {
    await expect(
      verifyRuntimeSqlConnection(runtimeDb, RUNTIME_LOGIN),
    ).resolves.toMatchObject({
      databaseUser: RUNTIME_LOGIN,
      loginName: RUNTIME_LOGIN,
      missingPermissions: 0,
      unexpectedPermissions: 0,
    })
    await expect(
      verifyRuntimeSqlConnection(migrationDb, RUNTIME_LOGIN),
    ).rejects.toMatchObject({
      reason: 'sql_runtime_identity_mismatch',
    })
  })

  it('runs cleanup under a dedicated user while the web connection passes readiness', async () => {
    const grants = await readFile(
      'containers/production/sqlserver/cleanup-permissions.sql',
      'utf8',
    )
    const expiredQuotaId = randomUUID()
    await adminDb.query('CREATE USER [kravhantering_cleanup] WITHOUT LOGIN')
    try {
      await adminDb.query(grants)
      await adminDb.query(grants)
      await adminDb.query(
        `INSERT INTO dbo.export_actor_quota_entries
          (id, actor_fingerprint, created_at, expires_at)
          VALUES (@0, N'hfp_' + REPLICATE(N'a', 22),
            DATEADD(hour, -2, SYSUTCDATETIME()), DATEADD(hour, -1, SYSUTCDATETIME()))`,
        [expiredQuotaId],
      )
      const expectedFingerprint = await cleanupSchemaFingerprint(adminDb)
      const cleanup = adminDb.createQueryRunner()
      try {
        await cleanup.query("EXECUTE AS USER = N'kravhantering_cleanup'")
        try {
          await expect(
            cleanup.query('SELECT TOP (0) id FROM dbo.requirements'),
          ).rejects.toThrow(/permission was denied/i)
          await expect(
            cleanup.query('UPDATE dbo.migrations SET name = name WHERE 1 = 0'),
          ).rejects.toThrow(/permission was denied/i)
          const write = vi.fn()
          await expect(
            runTransientCleanupCommand(['--compatibility-evidence'], {
              connect: async () => ({
                executor: cleanup,
                destroy: async () => {},
              }),
              env: {},
              write,
            }),
          ).resolves.toBe(0)
          const evidence = write.mock.calls.map(([line]) => JSON.parse(line))
          expect(evidence).toContainEqual(
            expect.objectContaining({
              event: 'transient_cleanup.schema.verified',
              schemaFingerprint: expectedFingerprint,
              schemaVersion: expect.any(String),
            }),
          )
          expect(evidence).toContainEqual(
            expect.objectContaining({
              event: 'transient_cleanup.run.completed',
              deleted_rows: 1,
              outcome: 'success',
            }),
          )
        } finally {
          await cleanup.query('REVERT')
        }
      } finally {
        await cleanup.release()
      }

      await expect(
        verifyRuntimeSqlConnection(runtimeDb, RUNTIME_LOGIN),
      ).resolves.toMatchObject({ unexpectedPermissions: 0 })
    } finally {
      await adminDb.query('DROP USER [kravhantering_cleanup]')
      await adminDb.query(
        'DELETE FROM dbo.export_actor_quota_entries WHERE id = @0',
        [expiredQuotaId],
      )
    }
  })

  it.each([
    [RUNTIME_LOGIN, RUNTIME_PASSWORD],
    [MIGRATION_LOGIN, MIGRATION_PASSWORD],
  ])(
    'uses the app URL identity %s before scaffold values after reconciliation',
    async (login, password) => {
      vi.stubEnv(
        'DATABASE_URL',
        connectionStringFor(adminConnectionString, login, password),
      )
      vi.stubEnv('DB_USER', RUNTIME_LOGIN)
      vi.stubEnv('DB_PASSWORD', RUNTIME_PASSWORD)
      const db = await getRequestSqlServerDataSource()
      try {
        if (login === RUNTIME_LOGIN) {
          await expect(
            verifyRuntimeSqlConnection(db, RUNTIME_LOGIN),
          ).resolves.toMatchObject({ databaseUser: RUNTIME_LOGIN })
        } else {
          await expect(
            verifyRuntimeSqlConnection(db, RUNTIME_LOGIN),
          ).rejects.toMatchObject({
            reason: 'sql_runtime_identity_mismatch',
            evidence: { databaseUser: MIGRATION_LOGIN },
          })
        }
      } finally {
        await db.destroy()
        globalThis.__kravhanteringSqlServerDataSourceCache?.clear()
        vi.unstubAllEnvs()
      }
    },
  )

  it('rejects effective login impersonation privileges', async () => {
    await masterDb.query(
      `GRANT IMPERSONATE ON LOGIN::[${MIGRATION_LOGIN}] TO [${RUNTIME_LOGIN}]`,
    )
    try {
      await expect(
        verifyRuntimeSqlConnection(runtimeDb, RUNTIME_LOGIN),
      ).rejects.toMatchObject({
        reason: 'sql_runtime_permissions_mismatch',
      })
    } finally {
      await masterDb.query(
        `REVOKE IMPERSONATE ON LOGIN::[${MIGRATION_LOGIN}] FROM [${RUNTIME_LOGIN}]`,
      )
    }
  })

  it('rejects permission to administer an elevated custom role', async () => {
    await adminDb.query(`
      CREATE ROLE [runtime_verification_elevated];
      GRANT CONTROL TO [runtime_verification_elevated];
      GRANT ALTER ON ROLE::[runtime_verification_elevated] TO [${RUNTIME_LOGIN}];
    `)
    try {
      await expect(
        verifyRuntimeSqlConnection(runtimeDb, RUNTIME_LOGIN),
      ).rejects.toMatchObject({
        reason: 'sql_runtime_permissions_mismatch',
      })
    } finally {
      await adminDb.query('DROP ROLE [runtime_verification_elevated]')
    }
  })

  it('rejects permission to alter an elevated server role without ownership or membership', async () => {
    const roleName = `runtime_verification_server_${randomUUID().replaceAll('-', '')}`
    await masterDb.query(`CREATE SERVER ROLE [${roleName}]`)
    try {
      await masterDb.query(`
        GRANT CONTROL SERVER TO [${roleName}];
        GRANT ALTER ON SERVER ROLE::[${roleName}] TO [${RUNTIME_LOGIN}];
      `)
      const roleState = await masterDb.query(
        `SELECT
           CASE WHEN owning_principal_id = SUSER_ID(@1) THEN 1 ELSE 0 END AS ownsRole,
           IS_SRVROLEMEMBER(@0, @1) AS isMember
         FROM sys.server_principals WHERE name = @0`,
        [roleName, RUNTIME_LOGIN],
      )
      expect(roleState).toEqual([{ ownsRole: 0, isMember: 0 }])
      await expect(
        verifyRuntimeSqlConnection(runtimeDb, RUNTIME_LOGIN),
      ).rejects.toMatchObject({
        reason: 'sql_runtime_permissions_mismatch',
      })
    } finally {
      await masterDb.query(`DROP SERVER ROLE [${roleName}]`)
    }
    await expect(
      verifyRuntimeSqlConnection(runtimeDb, RUNTIME_LOGIN),
    ).resolves.toMatchObject({
      missingPermissions: 0,
      unexpectedPermissions: 0,
    })
  })

  it('rejects ownership of an elevated custom role without explicit grants', async () => {
    await adminDb.query(`
      CREATE ROLE [runtime_verification_owned] AUTHORIZATION [${RUNTIME_LOGIN}];
      GRANT CONTROL TO [runtime_verification_owned];
    `)
    try {
      await expect(
        verifyRuntimeSqlConnection(runtimeDb, RUNTIME_LOGIN),
      ).rejects.toMatchObject({
        reason: 'sql_runtime_permissions_mismatch',
      })
    } finally {
      await adminDb.query('DROP ROLE [runtime_verification_owned]')
    }
  })

  it('rejects delegation of a manifest permission', async () => {
    await adminDb.query(
      `GRANT SELECT ON dbo.requirement_areas TO [${RUNTIME_LOGIN}] WITH GRANT OPTION`,
    )
    try {
      await expect(
        verifyRuntimeSqlConnection(runtimeDb, RUNTIME_LOGIN),
      ).rejects.toMatchObject({
        reason: 'sql_runtime_permissions_mismatch',
      })
    } finally {
      await adminDb.query(
        `REVOKE SELECT ON dbo.requirement_areas FROM [${RUNTIME_LOGIN}] CASCADE`,
      )
    }
  })

  it.each([
    ['database DDL', 'GRANT CREATE TABLE', 'REVOKE CREATE TABLE'],
    [
      'protected audit column',
      'GRANT UPDATE (action) ON dbo.action_audit_events',
      'REVOKE UPDATE (action) ON dbo.action_audit_events',
    ],
    [
      'migration history',
      'GRANT DELETE ON dbo.migrations',
      'REVOKE DELETE ON dbo.migrations',
    ],
    [
      'schema alteration',
      'GRANT ALTER ON SCHEMA::dbo',
      'REVOKE ALTER ON SCHEMA::dbo',
    ],
    [
      'missing object read',
      'DENY SELECT ON dbo.requirement_areas',
      'REVOKE SELECT ON dbo.requirement_areas',
    ],
    [
      'missing column read',
      'DENY SELECT (name) ON dbo.requirement_areas',
      'REVOKE SELECT (name) ON dbo.requirement_areas',
    ],
  ])(
    'rejects actual runtime permissions with %s',
    async (_label, grant, revoke) => {
      await adminDb.query(`${grant} TO [${RUNTIME_LOGIN}]`)
      try {
        await expect(
          verifyRuntimeSqlConnection(runtimeDb, RUNTIME_LOGIN),
        ).rejects.toMatchObject({
          reason: 'sql_runtime_permissions_mismatch',
        })
      } finally {
        await adminDb.query(`${revoke} FROM [${RUNTIME_LOGIN}]`)
      }
      await expect(
        verifyRuntimeSqlConnection(runtimeDb, RUNTIME_LOGIN),
      ).resolves.toMatchObject({
        missingPermissions: 0,
        unexpectedPermissions: 0,
      })
    },
  )

  it('records and reads complete agreement history with only the runtime role', async () => {
    const specification = await createSpecificationFixture(
      runtimeDb,
      `ROLE-AGREEMENT-${randomUUID().slice(0, 8)}`,
    )
    const local = await createSpecificationLocalRequirement(
      runtimeDb,
      specification.id,
      { description: 'Runtime original content' },
    )
    const context = await makeRequestContext()
    const workflow = createSpecificationAgreementWorkflow(runtimeDb)
    await workflow.mutate(context, specification.id, {
      operation: 'establish',
      agreementReference: 'A',
      effectiveDate: '2020-01-01',
    })
    await workflow.mutate(context, specification.id, {
      operation: 'create_draft',
      agreementReference: 'B',
      effectiveDate: '2035-01-01',
    })
    const draft = requireTestValue(
      (await workflow.read(context, specification.id)).agreements.find(
        agreement => agreement.state === 'draft',
      ),
    )
    await workflow.mutate(context, specification.id, {
      operation: 'save_requirement',
      agreementId: draft.id,
      itemRef: `local:${local.id}`,
      content: { description: 'Runtime successor content' },
    })
    const selected = await workflow.read(context, specification.id, {
      agreementId: draft.id,
    })
    expect(selected.items[0].description).toBe('Runtime successor content')
    const history = await workflow.history(
      context,
      specification.id,
      draft.id,
      selected.items[0].itemRef,
    )
    expect(history.previous?.item.description).toBe('Runtime original content')
    await workflow.mutate(context, specification.id, {
      operation: 'discard',
      agreementId: draft.id,
    })
    expect(
      (await workflow.read(context, specification.id)).agreements,
    ).toHaveLength(1)
  })

  it('rolls back reconciliation when protected audit drift remains', async () => {
    try {
      await adminDb.query(`
        GRANT ALTER ON SCHEMA::[dbo] TO [${SQL_SERVER_RUNTIME_ROLE}]
        GRANT IMPERSONATE ON USER::[${MIGRATION_LOGIN}]
          TO [${SQL_SERVER_RUNTIME_ROLE}]
        ALTER ROLE [db_datareader] ADD MEMBER [${RUNTIME_LOGIN}]
        ALTER ROLE [db_datawriter] ADD MEMBER [${RUNTIME_LOGIN}]
        GRANT UPDATE ([decision]) ON OBJECT::[dbo].[action_audit_events]
          TO [${RUNTIME_LOGIN}]
      `)
      await expect(
        reconcileSqlServerRuntimePermissions(migrationDb, {
          expectedRuntimeUsers: [RUNTIME_LOGIN],
        }),
      ).rejects.toThrow(/prohibited effective runtime permissions/u)

      const restoredCustomRolePermissions = (await adminDb.query(
        `SELECT permissions.permission_name AS permissionName
         FROM sys.database_permissions AS permissions
         WHERE permissions.grantee_principal_id = DATABASE_PRINCIPAL_ID(@0)
           AND permissions.permission_name IN (N'ALTER', N'IMPERSONATE')
         ORDER BY permissions.permission_name`,
        [SQL_SERVER_RUNTIME_ROLE],
      )) as Array<{ permissionName: string }>
      expect(
        restoredCustomRolePermissions.map(
          ({ permissionName }) => permissionName,
        ),
      ).toEqual(['ALTER', 'IMPERSONATE'])
      const unchangedRuntimeMemberships = (await adminDb.query(
        `SELECT roles.[name]
         FROM sys.database_role_members AS members
         INNER JOIN sys.database_principals AS roles
           ON roles.principal_id = members.role_principal_id
         INNER JOIN sys.database_principals AS principals
           ON principals.principal_id = members.member_principal_id
         WHERE principals.[name] = @0
         ORDER BY roles.[name]`,
        [RUNTIME_LOGIN],
      )) as Array<{ name: string }>
      expect(unchangedRuntimeMemberships.map(({ name }) => name)).toEqual([
        'db_datareader',
        'db_datawriter',
        SQL_SERVER_RUNTIME_ROLE,
      ])

      await adminDb.query(`
        REVOKE UPDATE ([decision]) ON OBJECT::[dbo].[action_audit_events]
          FROM [${RUNTIME_LOGIN}]
      `)
      await expect(
        reconcileSqlServerRuntimePermissions(migrationDb, {
          expectedRuntimeUsers: [RUNTIME_LOGIN],
        }),
      ).resolves.toMatchObject({ compatible: true })
      await expect(
        reconcileSqlServerRuntimePermissions(migrationDb, {
          expectedRuntimeUsers: [RUNTIME_LOGIN],
        }),
      ).resolves.toMatchObject({ compatible: true })

      const status = await getSqlServerRuntimePermissionStatus(migrationDb, {
        expectedRuntimeUsers: [RUNTIME_LOGIN],
      })
      expect(status).toMatchObject({
        compatible: true,
        missingGrants: [],
        unexpectedGrants: [],
        unexpectedParentRoles: [],
      })
      const currentObjects = (await adminDb.query(
        `SELECT schemas.[name] + N'.' + objects.[name] AS objectName
         FROM sys.objects AS objects
         INNER JOIN sys.schemas AS schemas ON objects.schema_id = schemas.schema_id
         WHERE schemas.[name] = N'dbo' AND objects.is_ms_shipped = 0
           AND objects.[type] IN ('U', 'V')`,
      )) as Array<{ objectName: string }>
      expect(
        [
          ...RUNTIME_PERMISSION_MANIFEST.map(entry => entry.object),
          // Initialization history belongs to database jobs, not the runtime.
          'dbo.optional_catalog_initializations',
        ].sort(),
      ).toEqual(currentObjects.map(row => row.objectName).sort())

      await migrationDb.query(
        'CREATE TABLE [runtime_future_table_probe] ([id] int NOT NULL)',
      )
      await expect(
        runtimeDb.query('SELECT * FROM [runtime_future_table_probe]'),
      ).rejects.toThrow(/permission|denied/u)
      await migrationDb.query('DROP TABLE [runtime_future_table_probe]')
    } finally {
      await adminDb.query(`
        IF IS_ROLEMEMBER(N'db_datareader', N'${RUNTIME_LOGIN}') = 1
          ALTER ROLE [db_datareader] DROP MEMBER [${RUNTIME_LOGIN}]
        IF IS_ROLEMEMBER(N'db_datawriter', N'${RUNTIME_LOGIN}') = 1
          ALTER ROLE [db_datawriter] DROP MEMBER [${RUNTIME_LOGIN}]
        REVOKE UPDATE ([decision]) ON OBJECT::[dbo].[action_audit_events]
          FROM [${RUNTIME_LOGIN}]
        REVOKE ALTER ON SCHEMA::[dbo] FROM [${SQL_SERVER_RUNTIME_ROLE}]
        REVOKE IMPERSONATE ON USER::[${MIGRATION_LOGIN}]
          FROM [${SQL_SERVER_RUNTIME_ROLE}]
      `)
    }
  })

  it('keeps optional initialization history accessible only to database jobs', async () => {
    expect(
      await migrationDb.query(
        'SELECT id FROM optional_catalog_initializations',
      ),
    ).toEqual([{ id: 1 }])

    for (const statement of [
      'SELECT * FROM optional_catalog_initializations',
      `INSERT INTO optional_catalog_initializations (id, created_at, completed_at)
       SELECT 1, SYSUTCDATETIME(), NULL WHERE 1 = 0`,
      'UPDATE optional_catalog_initializations SET completed_at = NULL WHERE 1 = 0',
      'DELETE FROM optional_catalog_initializations WHERE 1 = 0',
    ]) {
      await expect(runtimeDb.query(statement)).rejects.toThrow(
        /permission|denied/u,
      )
    }
  })

  it('reports object-scoped schema alteration independently', async () => {
    await adminDb.query(
      `GRANT ALTER ON OBJECT::[dbo].[requirements] TO [${RUNTIME_LOGIN}]`,
    )
    try {
      const status = await getSqlServerRuntimePermissionStatus(migrationDb, {
        expectedRuntimeUsers: [RUNTIME_LOGIN],
      })
      expect(status).toMatchObject({
        compatible: false,
        runtimeUsers: [
          {
            name: RUNTIME_LOGIN,
            prohibitedEffectivePermissions: expect.arrayContaining([
              'ALTER_SCHEMA_OBJECT',
            ]),
          },
        ],
      })
    } finally {
      await adminDb.query(
        `REVOKE ALTER ON OBJECT::[dbo].[requirements] FROM [${RUNTIME_LOGIN}]`,
      )
    }
  })

  it('reports database-user impersonation independently', async () => {
    await adminDb.query(
      `GRANT IMPERSONATE ON USER::[${MIGRATION_LOGIN}] TO [${RUNTIME_LOGIN}]`,
    )
    try {
      const status = await getSqlServerRuntimePermissionStatus(migrationDb, {
        expectedRuntimeUsers: [RUNTIME_LOGIN],
      })
      expect(status).toMatchObject({
        compatible: false,
        runtimeUsers: [
          {
            name: RUNTIME_LOGIN,
            prohibitedEffectivePermissions: expect.arrayContaining([
              'IMPERSONATE_DATABASE_USER',
            ]),
          },
        ],
      })
    } finally {
      await adminDb.query(
        `REVOKE IMPERSONATE ON USER::[${MIGRATION_LOGIN}] FROM [${RUNTIME_LOGIN}]`,
      )
    }
  })

  it('supports health and representative runtime data workflows using only the custom role', async () => {
    const memberships = (await adminDb.query(
      `SELECT roles.name
       FROM sys.database_role_members AS members
       INNER JOIN sys.database_principals AS roles
         ON roles.principal_id = members.role_principal_id
       INNER JOIN sys.database_principals AS principals
         ON principals.principal_id = members.member_principal_id
       WHERE principals.name = @0
       ORDER BY roles.name`,
      [RUNTIME_LOGIN],
    )) as Array<{ name: string }>
    expect(memberships.map(({ name }) => name)).toEqual([
      SQL_SERVER_RUNTIME_ROLE,
    ])

    await expect(runtimeDb.query('SELECT 1 AS ok')).resolves.toEqual([
      { ok: 1 },
    ])
    await expect(
      runtimeDb.query('SELECT TOP (1) [name] FROM [migrations]'),
    ).resolves.toHaveLength(1)

    const area = await createArea(runtimeDb, {
      description: 'Runtime role integration probe',
      name: 'Runtime role probe',
      ownerHsaId: 'SE5560000001-runtime',
      ownerPerson: {
        email: 'runtime.role@example.test',
        givenName: 'Runtime',
        hsaId: 'SE5560000001-runtime',
        middleName: null,
        surname: 'Role',
      },
      prefix: 'RTP',
    })
    expect((await listAreas(runtimeDb)).map(({ id }) => id)).toContain(area.id)
    await expect(
      updateArea(
        runtimeDb,
        area.id,
        { name: 'Updated runtime role probe' },
        {
          actor: { hsaId: area.ownerHsaId, roles: [] },
        },
      ),
    ).resolves.toMatchObject({
      id: area.id,
      name: 'Updated runtime role probe',
    })
    await expect(deleteArea(runtimeDb, area.id)).resolves.toBe(1)

    const auditRows = (await runtimeDb.query(
      `INSERT INTO action_audit_events (
         occurred_at, actor_hsa_id, actor_display_name, actor_kind,
         action, target_kind, decision
       )
       OUTPUT INSERTED.id AS id
       VALUES (SYSUTCDATETIME(), N'SE5560000001-runtime', N'Runtime Role',
         N'user', N'runtime.role.probe', N'test', N'allowed')`,
    )) as Array<{ id: string }>
    const auditId = auditRows[0]?.id
    await expect(
      runtimeDb.query(
        `UPDATE action_audit_events
         SET actor_hsa_id = NULL, actor_display_name = N'Raderad användare'
         WHERE id = @0`,
        [auditId],
      ),
    ).resolves.toBeUndefined()
    await expect(
      runtimeDb.query(
        `UPDATE action_audit_events SET action = N'changed' WHERE id = @0`,
        [auditId],
      ),
    ).rejects.toThrow(/permission|denied/u)
    await expect(
      runtimeDb.query('DELETE FROM action_audit_events WHERE id = @0', [
        auditId,
      ]),
    ).rejects.toThrow(/permission|denied/u)
    await adminDb.query('DELETE FROM action_audit_events WHERE id = @0', [
      auditId,
    ])

    const seededRetentionPolicies = (await adminDb.query(
      `INSERT INTO archiving_retention_policies (
         policy_key, information_set, action, age_days, status_condition,
         created_at, updated_at
       )
       OUTPUT INSERTED.id AS id
       VALUES (N'runtime-role-probe', N'Runtime role probe', N'delete', 1,
         N'probe', SYSUTCDATETIME(), SYSUTCDATETIME())`,
    )) as Array<{ id: number }>
    const seededRetentionPolicyId = seededRetentionPolicies[0]?.id
    const retentionPolicies = (await runtimeDb.query(
      `SELECT id FROM archiving_retention_policies WHERE id = @0`,
      [seededRetentionPolicyId],
    )) as Array<{ id: number }>
    const retentionPolicyId = retentionPolicies[0]?.id
    expect(retentionPolicyId).toBeTypeOf('number')
    await expect(
      runtimeDb.query(
        `UPDATE archiving_retention_policies
         SET last_run_at = last_run_at, updated_at = updated_at
         WHERE id = @0`,
        [retentionPolicyId],
      ),
    ).resolves.toBeUndefined()
    await expect(
      runtimeDb.query(
        `UPDATE archiving_retention_policies
         SET is_enabled = is_enabled WHERE id = @0`,
        [retentionPolicyId],
      ),
    ).rejects.toThrow(/permission|denied/u)
    const retentionRuns = (await runtimeDb.query(
      `INSERT INTO archiving_retention_runs (
         policy_id, started_at, completed_at, executed_by_display_name,
         preview_token
       )
       OUTPUT INSERTED.id AS id
       VALUES (@0, SYSUTCDATETIME(), SYSUTCDATETIME(), N'Runtime Role',
         N'runtime-role-probe')`,
      [retentionPolicyId],
    )) as Array<{ id: number }>
    const retentionRunId = retentionRuns[0]?.id
    await expect(
      runtimeDb.query(
        `UPDATE archiving_retention_runs SET status = status WHERE id = @0`,
        [retentionRunId],
      ),
    ).rejects.toThrow(/permission|denied/u)
    await expect(
      runtimeDb.query('DELETE FROM archiving_retention_runs WHERE id = @0', [
        retentionRunId,
      ]),
    ).rejects.toThrow(/permission|denied/u)
    await adminDb.query('DELETE FROM archiving_retention_runs WHERE id = @0', [
      retentionRunId,
    ])
    await adminDb.query(
      'DELETE FROM archiving_retention_policies WHERE id = @0',
      [retentionPolicyId],
    )

    const reviewRuns = (await runtimeDb.query(
      `INSERT INTO access_review_runs (
         status, period_start, period_end, due_at, created_at, updated_at,
         created_by_display_name, reviewer_display_name
       )
       OUTPUT INSERTED.id AS id
       VALUES (N'draft', DATEADD(day, -2, SYSUTCDATETIME()),
         DATEADD(day, -1, SYSUTCDATETIME()), DATEADD(day, 1, SYSUTCDATETIME()),
         SYSUTCDATETIME(), SYSUTCDATETIME(), N'Runtime Role', N'Reviewer')`,
    )) as Array<{ id: number }>
    const reviewRunId = reviewRuns[0]?.id
    await expect(
      runtimeDb.query(
        `UPDATE access_review_runs SET status = N'in_review',
         updated_at = SYSUTCDATETIME() WHERE id = @0`,
        [reviewRunId],
      ),
    ).resolves.toBeUndefined()
    await expect(
      runtimeDb.query(
        `UPDATE access_review_runs SET period_start = period_start
         WHERE id = @0`,
        [reviewRunId],
      ),
    ).rejects.toThrow(/permission|denied/u)
    const reviewItems = (await runtimeDb.query(
      `INSERT INTO access_review_items (
         run_id, source_key, source_table, principal_display_name, scope_type,
         scope_key, scope_label, permission_type, created_at
       )
       OUTPUT INSERTED.id AS id
       VALUES (@0, N'runtime-role-probe', N'probe', N'Runtime Role', N'area',
         N'probe', N'Probe', N'read', SYSUTCDATETIME())`,
      [reviewRunId],
    )) as Array<{ id: number }>
    const reviewItemId = reviewItems[0]?.id
    await expect(
      runtimeDb.query(
        `UPDATE access_review_items SET decision = N'approved',
         decided_at = SYSUTCDATETIME() WHERE id = @0`,
        [reviewItemId],
      ),
    ).resolves.toBeUndefined()
    await expect(
      runtimeDb.query(
        `UPDATE access_review_items SET source_key = source_key WHERE id = @0`,
        [reviewItemId],
      ),
    ).rejects.toThrow(/permission|denied/u)
    await expect(
      runtimeDb.query('DELETE FROM access_review_items WHERE id = @0', [
        reviewItemId,
      ]),
    ).rejects.toThrow(/permission|denied/u)
    await expect(
      runtimeDb.query('DELETE FROM access_review_runs WHERE id = @0', [
        reviewRunId,
      ]),
    ).rejects.toThrow(/permission|denied/u)
    await adminDb.query('DELETE FROM access_review_runs WHERE id = @0', [
      reviewRunId,
    ])
  })

  it('permits evidence cleanup but not mutation and limits production cancellation columns', async () => {
    const connectionId = randomUUID()
    const modelId = randomUUID()
    const modelRevisionId = randomUUID()
    const profileId = randomUUID()
    const evidenceId = randomUUID()
    const runId = randomUUID()
    const fence = randomUUID()
    await adminDb.query(
      `INSERT INTO [ai_connections] (
         [id], [administration_name], [public_name], [adapter_key],
         [adapter_version], [endpoint_url], [authentication_type],
         [tls_policy_key], [egress_policy_key], [data_policy_summary],
         [lifecycle_status], [configuration_version], [maximum_concurrency],
         [created_at], [updated_at]
       ) VALUES (
         @0, N'Runtime AI evidence', N'Runtime AI evidence', N'controlled_test',
         N'1', N'https://ai.example.test/v1', N'none', N'public_web_pki',
         N'runtime_test', N'No production data', N'active', 1, 1,
         SYSUTCDATETIME(), SYSUTCDATETIME()
       );
       INSERT INTO [ai_connection_models] (
         [id], [ai_connection_id], [name], [created_at], [updated_at]
       ) VALUES (@1, @0, N'Runtime model', SYSUTCDATETIME(), SYSUTCDATETIME());
       INSERT INTO [ai_connection_model_revisions] (
         [id], [ai_connection_model_id], [revision_number],
         [connection_configuration_version], [status], [external_model_id],
         [declared_capabilities_json], [created_at], [updated_at]
       ) VALUES (@2, @1, 1, 1, N'new_revision_required', N'runtime/model', N'{}',
         SYSUTCDATETIME(), SYSUTCDATETIME());
       INSERT INTO [ai_run_profiles] (
         [id], [profile_key], [ai_connection_model_revision_id],
         [operational_status], [created_at], [updated_at]
       ) VALUES (@3, N'generation_without_images', @2, N'enabled',
         SYSUTCDATETIME(), SYSUTCDATETIME());`,
      [connectionId, modelId, modelRevisionId, profileId],
    )
    try {
      await expect(
        runtimeDb.query(
          `INSERT INTO [ai_connection_verification_evidence] (
             [id], [ai_connection_id], [connection_configuration_version],
             [outcome], [test_suite_version], [adapter_version],
             [configuration_fingerprint], [failure_category], [details_json],
             [verified_at], [expires_at]
           ) VALUES (@0, @1, 1, N'passed', N'runtime-role-v1', N'1',
             REPLICATE('a', 64), NULL, N'{}', SYSUTCDATETIME(),
             DATEADD(day, 1, SYSUTCDATETIME()))`,
          [evidenceId, connectionId],
        ),
      ).resolves.toBeUndefined()
      await expect(
        runtimeDb.query(
          `UPDATE [ai_connection_verification_evidence]
           SET [expires_at] = SYSUTCDATETIME() WHERE [id] = @0`,
          [evidenceId],
        ),
      ).rejects.toThrow(/permission|denied/u)
      await expect(
        runtimeDb.query(
          `DELETE FROM [ai_connection_verification_evidence] WHERE [id] = @0`,
          [evidenceId],
        ),
      ).resolves.toBeDefined()

      await adminDb.query(
        `INSERT INTO [ai_run_coordination_entries] (
           [application_run_id], [fencing_token], [ai_connection_id],
           [ai_connection_model_revision_id], [ai_run_profile_id],
           [ai_run_profile_configuration_version],
           [status], [attempt_count], [lease_owner_id], [lease_expires_at],
           [not_before], [total_deadline_at], [created_at], [updated_at]
         ) VALUES (@0, @1, @2, @3, @4, 1, N'running', 1, @1,
           DATEADD(second, 30, SYSUTCDATETIME()), SYSUTCDATETIME(),
           DATEADD(minute, 1, SYSUTCDATETIME()), SYSUTCDATETIME(),
           SYSUTCDATETIME())`,
        [runId, fence, connectionId, modelRevisionId, profileId],
      )
      await expect(
        runtimeDb.query(
          `UPDATE [ai_run_coordination_entries]
           SET [cancellation_requested_at] = SYSUTCDATETIME(),
             [cancellation_reason] = N'connection_suspended'
           WHERE [application_run_id] = @0 AND [fencing_token] = @1`,
          [runId, fence],
        ),
      ).resolves.toBeUndefined()
      await expect(
        runtimeDb.query(
          `UPDATE [ai_run_coordination_entries]
           SET [total_deadline_at] = DATEADD(hour, 1, [total_deadline_at])
           WHERE [application_run_id] = @0`,
          [runId],
        ),
      ).rejects.toThrow(/permission|denied/u)
    } finally {
      await adminDb.query(
        `DELETE FROM [ai_run_coordination_entries]
         WHERE [application_run_id] = @0;
         DELETE FROM [ai_connection_verification_evidence] WHERE [id] = @1;
         DELETE FROM [ai_run_profiles] WHERE [id] = @2;
         DELETE FROM [ai_connection_model_revisions] WHERE [id] = @3;
         DELETE FROM [ai_connection_models] WHERE [id] = @4;
         DELETE FROM [ai_connections] WHERE [id] = @5;`,
        [runId, evidenceId, profileId, modelRevisionId, modelId, connectionId],
      )
    }
  })

  it('allows the migration identity and denies the runtime identity schema access', async () => {
    const migrationMemberships = (await adminDb.query(
      `SELECT roles.name
       FROM sys.database_role_members AS members
       INNER JOIN sys.database_principals AS roles
         ON roles.principal_id = members.role_principal_id
       INNER JOIN sys.database_principals AS principals
         ON principals.principal_id = members.member_principal_id
       WHERE principals.name = @0`,
      [MIGRATION_LOGIN],
    )) as Array<{ name: string }>
    expect(migrationMemberships.map(({ name }) => name)).toEqual(['db_owner'])

    await resetSqlServerDatabase(migrationProbeAdminUrl)
    const migrationProbeAdminDb = createAppDataSource({
      url: migrationProbeAdminUrl,
    })
    await migrationProbeAdminDb.initialize()
    try {
      await migrationProbeAdminDb.query(`
        CREATE USER [${MIGRATION_LOGIN}] FOR LOGIN [${MIGRATION_LOGIN}]
        ALTER ROLE [db_owner] ADD MEMBER [${MIGRATION_LOGIN}]
      `)
    } finally {
      await migrationProbeAdminDb.destroy()
    }

    const migrationResult = await runSqlServerMigrations(migrationProbeUrl, {
      expectedRuntimeUsers: [],
    })
    expect(migrationResult.migrationsApplied).toBeGreaterThan(50)
    expect(migrationResult.postMigration.observedHead?.name).toBe(
      migrationResult.postMigration.expectedHead?.name,
    )
    await expect(
      seedSqlServerDatabase(migrationProbeUrl, {
        configureReadonlyAccess: false,
        profile: 'required',
      }),
    ).resolves.toMatchObject({ insertedRows: expect.any(Number) })

    await expect(
      migrationDb.query(
        'CREATE TABLE [runtime_role_ddl_probe] ([id] int NOT NULL)',
      ),
    ).resolves.toBeUndefined()
    await expect(
      migrationDb.query('DROP TABLE [runtime_role_ddl_probe]'),
    ).resolves.toBeUndefined()
    await expect(
      runtimeDb.query(
        'CREATE TABLE [runtime_role_ddl_probe] ([id] int NOT NULL)',
      ),
    ).rejects.toThrow(/permission|denied/u)
    await expect(
      runtimeDb.query(
        `ALTER ROLE [db_datareader] ADD MEMBER [${RUNTIME_LOGIN}]`,
      ),
    ).rejects.toThrow(/permission|denied/u)
    await expect(
      runtimeDb.query('UPDATE [migrations] SET [name] = [name] WHERE 1 = 0'),
    ).rejects.toThrow(/permission|denied/u)
  })

  it('retains restored legacy memberships when rolling back the custom role', async () => {
    await adminDb.query(`
      ALTER ROLE [db_datareader] ADD MEMBER [${RUNTIME_LOGIN}]
      ALTER ROLE [db_datawriter] ADD MEMBER [${RUNTIME_LOGIN}]
    `)
    const migration = new RuntimeRoleMigration()
    await expect(migration.down(migrationDb)).resolves.toBeUndefined()

    const principals = (await adminDb.query(
      `SELECT [name], [type]
       FROM sys.database_principals
       WHERE [name] IN (@0, @1)
       ORDER BY [name]`,
      [RUNTIME_LOGIN, SQL_SERVER_RUNTIME_ROLE],
    )) as Array<{ name: string; type: string }>
    expect(principals).toEqual([{ name: RUNTIME_LOGIN, type: 'S' }])
    const memberships = (await adminDb.query(
      `SELECT roles.[name]
       FROM sys.database_role_members AS members
       INNER JOIN sys.database_principals AS roles
         ON roles.principal_id = members.role_principal_id
       INNER JOIN sys.database_principals AS principals
         ON principals.principal_id = members.member_principal_id
       WHERE principals.[name] = @0
       ORDER BY roles.[name]`,
      [RUNTIME_LOGIN],
    )) as Array<{ name: string }>
    expect(memberships.map(row => row.name)).toEqual([
      'db_datareader',
      'db_datawriter',
    ])

    await expect(runtimeDb.query('SELECT 1 AS ok')).resolves.toEqual([
      { ok: 1 },
    ])
    const rollbackArea = await createArea(runtimeDb, {
      description: 'Runtime role rollback probe',
      name: 'Runtime rollback probe',
      ownerHsaId: 'SE5560000001-rollback',
      ownerPerson: {
        email: 'runtime.rollback@example.test',
        givenName: 'Runtime',
        hsaId: 'SE5560000001-rollback',
        middleName: null,
        surname: 'Rollback',
      },
      prefix: 'RBP',
    })
    expect((await listAreas(runtimeDb)).map(({ id }) => id)).toContain(
      rollbackArea.id,
    )
    await expect(
      updateArea(
        runtimeDb,
        rollbackArea.id,
        {
          name: 'Updated runtime rollback probe',
        },
        {
          actor: { hsaId: rollbackArea.ownerHsaId, roles: [] },
        },
      ),
    ).resolves.toMatchObject({
      id: rollbackArea.id,
      name: 'Updated runtime rollback probe',
    })
    await expect(deleteArea(runtimeDb, rollbackArea.id)).resolves.toBe(1)

    // Re-install the current role contract after exercising the historical
    // migration rollback. Later schema migrations may remove columns that the
    // immutable 0054 snapshot intentionally still names.
    await reconcileSqlServerRuntimePermissions(migrationDb, {
      expectedRuntimeUsers: [RUNTIME_LOGIN],
    })
    await adminDb.query(`
      ALTER ROLE [db_datareader] DROP MEMBER [${RUNTIME_LOGIN}]
      ALTER ROLE [db_datawriter] DROP MEMBER [${RUNTIME_LOGIN}]
    `)
  })
})
