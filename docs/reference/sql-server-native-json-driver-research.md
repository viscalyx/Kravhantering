# SQL Server native JSON in the locked driver stack

This note is for maintainers deciding how to use native `json` in a clean
Kravhantering installation. It traces the application, migration, and seed
paths in the default branch at `c406557b`. The lockfile resolves TypeORM
`1.1.3`, node-mssql `12.8.2`, and Tedious `20.3.8`. The application data source
explicitly passes node-mssql to TypeORM. The admin data source uses the same
package via TypeORM's default SQL Server loader, and node-mssql's default
entry point uses Tedious.
[Lockfile](https://github.com/viscalyx/Kravhantering/blob/c406557b7646ba81a783dd7343cf9b8171d687a6/package-lock.json),
[application data source options](../../lib/typeorm/sqlserver-config.ts),
[admin data source options](../../scripts/db-sqlserver-admin.mjs),
[TypeORM SQL Server documentation](https://typeorm.io/docs/drivers/microsoft-sqlserver/),
[TypeORM SQL Server loader][typeorm-driver],
[node-mssql entry point](https://github.com/tediousjs/node-mssql/blob/9406f60be24532cda4f3e26e02121f6331d61863/index.js).

## Conclusion

The locked stack cannot map a registered `EntitySchema` column as `json` or
bind a native JSON parameter. Hand-authored migration SQL can declare the
database type independently of entity metadata. The documented server
conversions and text result fallback give the current stack a route to native
storage through parameterized SQL. A persistence decision is needed for
affected entity fields before conversion. A bounded SQL adapter is a candidate
for current raw SQL paths. Retaining repository and hydrated QueryBuilder
access requires a mapping that can represent native storage and preserve
schema verification. This is a source review. The clean-install checks below
require a disposable SQL Server instance.
[TypeORM SQL Server driver][typeorm-driver],
[TypeORM metadata validation][typeorm-validator],
[node-mssql SQL types][mssql-types],
[SQL Server conversions and driver limits][sql-json].

## Entity metadata and schema inspection

- TypeORM's shared column type union includes `json`. The SQL Server driver
  leaves `json` out of `supportedDataTypes` and `normalizeType` leaves the name
  unchanged. Entity metadata validation therefore throws
  `DataTypeNotSupportedError`. Initialization validates every registered
  entity before it checks `synchronize`, so the application's
  `synchronize: false` setting cannot bypass the failure. `simple-json`
  serializes and parses a value in TypeORM and normalizes to `ntext`.
  A value transformer changes persistence and hydration values after the
  type has been accepted. It cannot make `type: 'json'` valid.
  [Shared column types][typeorm-column-types],
  [TypeORM SQL Server driver][typeorm-driver],
  [TypeORM metadata validation][typeorm-validator],
  [data source initialization][typeorm-init],
  [application entity registration](../../lib/typeorm/data-source.ts).
- Migrations and admin seed profiles use a data source without the
  application entities. A migration can issue `CREATE TABLE` with a `json`
  column through `queryRunner.query`. TypeORM schema inspection through
  `getTable` and `getTables` uses `INFORMATION_SCHEMA.COLUMNS` and copies the
  lowercase `DATA_TYPE` string onto `TableColumn.type`. A catalog value of
  `json` can therefore survive inspection independently of entity validation.
  Compare what the clean database returns in `sys.columns` joined to
  `sys.types`, `INFORMATION_SCHEMA.COLUMNS`, and both TypeORM inspection calls.
  Use the catalog to establish the physical type. A result set's wire type
  can differ. If an entity uses a text mapping against a native column,
  TypeORM's schema comparison can report a type difference even when CRUD
  succeeds. Keep the hand-authored migration and entity drift checks accurate
  if pursuing that approach.
  [SQL Server column syntax and driver limits][sql-json],
  [TypeORM catalog query][typeorm-catalog],
  [TypeORM table column mapping][typeorm-table-column],
  [TypeORM SQL Server driver][typeorm-driver],
  [admin data source and migrations](../../scripts/db-sqlserver-admin.mjs),
  [entity and migration drift checks](../../tests/unit/entities-migration-drift.test.ts).

## Parameters, results, and nulls

- **Writes.** The regular SQL Server QueryRunner passes positional parameters
  (`@0`, `@1`, etc.) to `Request.input`. For a `MssqlParameter`, it tries a
  mapping based on the TypeORM column type, then falls back to value inference
  when no mapping exists. There is no `json` mapping. node-mssql infers
  `NVarChar` for strings, nullish values, and unregistered ordinary objects.
  Tedious's ordinary `NVarChar` value validation accepts strings and nullish
  values. It rejects plain objects or arrays. Serialize once at the boundary
  when callers hold objects, or bind existing serialized text unchanged.
  SQL Server documents implicit and explicit conversion from `nvarchar` to
  `json`. Use `CAST(@0 AS json)` where the statement needs an explicit type.
  For explicit long Unicode parameters, the TypeORM wrapper supports
  `new MssqlParameter(value, 'nvarchar', 'MAX')` on the raw query path.
  [TypeORM request binding][typeorm-request],
  [TypeORM parameter mapping][typeorm-parameter],
  [node-mssql inference][mssql-inference],
  [node-mssql request binding][mssql-input],
  [node-mssql Tedious type mapping][mssql-request],
  [node-mssql `MAX` length handling][mssql-length],
  [Tedious Unicode parameter encoding][tedious-nvarchar],
  [SQL Server conversions][sql-json].
- **Reads.** Tedious defaults to TDS 7.4 and advertises UTF-8, and its login
  feature list omits `JSONSUPPORT`. Its type table has no native JSON entry,
  and the metadata reader throws for an unrecognized type identifier.
  Microsoft documents the fallback as UTF-8 `varchar(max)` for a TDS 7.4 or
  later client with UTF-8 support, and `nvarchar(max)` for older TDS clients.
  Tedious decodes both text types to JavaScript strings, including the
  length-prefixed large-value forms. This supports expecting a string for
  a direct `SELECT` through this stack. Verify the metadata and value of
  actual projections, including `OUTPUT` if a path uses it.
  `CONVERT(nvarchar(max), [payload]) AS [payload]` explicitly requests a
  text projection with the existing alias. node-mssql's `parseJSON` option
  applies to SQL Server's special single-column `FOR JSON` result set.
  An ordinary column keeps its driver value. Existing readers can continue
  to parse and validate JSON at the application boundary once the text
  result contract is verified. Server conversion to text can remove
  insignificant whitespace. Verify any contract involving serialized text,
  hashes, or byte counts independently of parsing successfully.
  [Tedious default TDS version][tedious-connection],
  [Tedious login features][tedious-login],
  [TDS JSON feature negotiation][tds-login],
  [Tedious type registry][tedious-types],
  [Tedious metadata reader][tedious-metadata],
  [Tedious large-value decoder][tedious-decode],
  [node-mssql JSON result documentation][mssql-json],
  [SQL Server conversions and driver limits][sql-json].
- **Nulls.** Binding JavaScript `null` through `Request.input` sends SQL
  `NULL`. node-mssql also normalizes a raw `undefined` parameter to `null`.
  Ordinary TypeORM insert and update have distinct omission behavior. A
  missing insert value uses `DEFAULT` and an undefined update property is
  skipped. Entity hydration passes SQL `NULL` through unless the configured
  transformer changes it. Keep SQL `NULL`, an empty array `[]`, and an empty
  object `{}` distinct. A serialized top-level `null` is invalid for native
  `json`. Nested nulls remain valid. The attestation write path already
  preserves the distinction by binding `null` or serializing the array.
  [node-mssql request binding][mssql-input],
  [Tedious Unicode parameter encoding][tedious-nvarchar],
  [TypeORM insert generation][typeorm-insert],
  [TypeORM update generation][typeorm-update],
  [TypeORM SQL Server driver][typeorm-driver],
  [SQL Server JSON input][sql-json],
  [attestation persistence](../../lib/dal/ai-connection-admin.ts#L860).

## Repository paths

- **Repository and QueryBuilder.** Ordinary entity reads and writes require
  the metadata to initialize. Inserts and updates derive the wire parameter
  from column metadata. Hydrated reads run the column through TypeORM's
  value preparation. Raw QueryBuilder projections (`getRawOne` and
  `getRawMany`) return driver values without entity value conversion. A
  QueryBuilder built against accepted metadata can request an explicit text
  projection or use a parameterized conversion expression for writes.
  Treat a text-backed entity mapping and ordinary assignment as a candidate
  to verify, including `save()` change detection and reload if a caller uses
  them. Native wire types would need changes in the lower drivers as well as
  TypeORM support for entity metadata and persistence. The existing
  repository CRUD convention is illustrated by requirement types. The
  database instructions also identify QueryBuilder as a normal query option.
  [TypeORM insert generation][typeorm-insert],
  [TypeORM update generation][typeorm-update],
  [TypeORM raw reads][typeorm-raw-rows],
  [TypeORM entity hydration][typeorm-hydration],
  [requirement type access](../../lib/dal/requirement-types.ts),
  [database query conventions](../../.github/instructions/typeorm-sqlserver.instructions.md).
- **Raw SQL.** `db.query`, transaction-bound `manager.query`, and
  `queryRunner.query` use the same SQL Server request binding and recordset
  handling. The AI model verification attempt store is a concrete write and
  read surface. It binds serialized text, checks its UTF-16 byte count, and
  parses result text. Verify direct reads and ordinary assignment first to
  learn what still works under the documented fallback. Explicitly cast
  bound input to `json` or project to `nvarchar(max)` where the result or
  conversion needs to be made stable. Also verify each SQL operation that
  currently applies a text-specific comparison or size check to the column.
  [TypeORM request binding and result mapping][typeorm-request],
  [AI verification attempt store](../../lib/dal/ai-model-verification-attempts.ts),
  [AI verification attempt schema](../../lib/typeorm/entities/ai-model-verification-attempt.ts).
- **Seeds.** The admin command for each profile initializes a migration-style
  data source. Required and optional catalog reconciliation issue
  parameterized raw queries in a transaction. Demo fixtures, including
  generated specification agreement snapshots and AI fixtures, also pass
  row values directly to raw queries. The generic demo runner generates
  positional placeholders and accepts custom per-row SQL. A column-specific
  cast belongs at that write boundary if ordinary conversion fails. Verify
  each affected seed value, including SQL `NULL`, and run the required and
  optional profiles and the demo/test fixtures through their normal entry
  points. Include the packaged `db-job` and `demo-seed` surfaces if the
  conversion changes their inputs or modules.
  [Admin seed dispatch](../../scripts/db-sqlserver-admin.mjs#L1771),
  [required profile](../../typeorm/seed-required.mjs#L524),
  [optional profile](../../typeorm/seed-optional.mjs#L19),
  [seed reconciliation](../../typeorm/seed-reconciliation.mjs#L53),
  [demo runner](../../typeorm/seed-runner.mjs#L69),
  [demo fixtures and entry point](../../typeorm/seed.mjs),
  [agreement snapshot fixtures](../../typeorm/seed-specification-agreements.mjs#L550),
  [packaged seed entry points](../../containers/app/Dockerfile#L134).

## Disposable clean-install verification

Use the repository SQL integration workflow with the supported SQL Server
2025 image and an explicitly isolated database and instance. Use command-scoped
connection settings. Record the image digest, server build, compatibility
level, connection settings that affect TDS, and installed package versions
with the results.
[SQL integration workflow](../development/sql-server-developer-workflow.md#focused-sql-integration-tests),
[repository container smoke configuration](../../.github/workflows/container-pr-smoke.yml#L139).

1. Run the clean installation through the npm migration path. Confirm
   native catalog type, nullability, defaults, and any required constraints.
   Compare catalog, TypeORM inspection, and result metadata. Confirm the
   stock entity initialization error and test the selected persistence
   mapping through the normal application data source with synchronization
   disabled. Check schema drift with that mapping.
2. Through each affected repository, QueryBuilder, and parameterized SQL
   call, exercise ordinary and explicit conversions where applicable for
   insert, update, direct select, and write-derived results. Check raw and
   hydrated values where both are consumed. Include SQL `NULL`, omitted
   values and defaults, `[]`, `{}`, nested nulls, Swedish and supplementary
   Unicode characters, a value over 4,000 UTF-16 code units, values near
   application limits, malformed JSON, and a top-level scalar or `null`.
   Record the returned JavaScript type and whether text, parse, validation,
   and transactional error behavior match each caller's contract.
3. On a fresh installation with the selected mapping, run
   `npm run db:seed:required`, `npm run db:seed:optional`, and
   `npm run db:seed:demo` as applicable. Compare seeded data to the approved
   fixtures via normal reads, including any generated fixtures. Check that
   a failed required or optional seed write rolls back through its existing
   transaction and that demo reset and reseed still work on disposable data.
   Verify affected packaged entry points when applicable.
   [Clean installation and seed commands](../development/sql-server-developer-workflow.md#sql-server-admin-commands).

[typeorm-column-types]: https://github.com/typeorm/typeorm/blob/7a2707cb6a956db1e0c9d43e77ed00a324286f51/packages/typeorm/src/driver/types/ColumnTypes.ts#L198-L206
[typeorm-driver]: https://github.com/typeorm/typeorm/blob/7a2707cb6a956db1e0c9d43e77ed00a324286f51/packages/typeorm/src/driver/sqlserver/SqlServerDriver.ts
[typeorm-validator]: https://github.com/typeorm/typeorm/blob/7a2707cb6a956db1e0c9d43e77ed00a324286f51/packages/typeorm/src/metadata-builder/EntityMetadataValidator.ts#L123-L135
[typeorm-init]: https://github.com/typeorm/typeorm/blob/7a2707cb6a956db1e0c9d43e77ed00a324286f51/packages/typeorm/src/data-source/DataSource.ts#L251-L280
[typeorm-catalog]: https://github.com/typeorm/typeorm/blob/7a2707cb6a956db1e0c9d43e77ed00a324286f51/packages/typeorm/src/driver/sqlserver/SqlServerQueryRunner.ts#L3218-L3243
[typeorm-table-column]: https://github.com/typeorm/typeorm/blob/7a2707cb6a956db1e0c9d43e77ed00a324286f51/packages/typeorm/src/driver/sqlserver/SqlServerQueryRunner.ts#L3445-L3478
[typeorm-request]: https://github.com/typeorm/typeorm/blob/7a2707cb6a956db1e0c9d43e77ed00a324286f51/packages/typeorm/src/driver/sqlserver/SqlServerQueryRunner.ts#L245-L308
[typeorm-parameter]: https://github.com/typeorm/typeorm/blob/7a2707cb6a956db1e0c9d43e77ed00a324286f51/packages/typeorm/src/driver/sqlserver/SqlServerQueryRunner.ts#L4434-L4515
[typeorm-insert]: https://github.com/typeorm/typeorm/blob/7a2707cb6a956db1e0c9d43e77ed00a324286f51/packages/typeorm/src/query-builder/InsertQueryBuilder.ts#L1529-L1632
[typeorm-update]: https://github.com/typeorm/typeorm/blob/7a2707cb6a956db1e0c9d43e77ed00a324286f51/packages/typeorm/src/query-builder/UpdateQueryBuilder.ts#L519-L603
[typeorm-raw-rows]: https://github.com/typeorm/typeorm/blob/7a2707cb6a956db1e0c9d43e77ed00a324286f51/packages/typeorm/src/query-builder/SelectQueryBuilder.ts#L1608-L1649
[typeorm-hydration]: https://github.com/typeorm/typeorm/blob/7a2707cb6a956db1e0c9d43e77ed00a324286f51/packages/typeorm/src/query-builder/transformer/RawSqlResultsToEntityTransformer.ts#L257-L278
[mssql-types]: https://github.com/tediousjs/node-mssql/blob/9406f60be24532cda4f3e26e02121f6331d61863/lib/datatypes.js
[mssql-inference]: https://github.com/tediousjs/node-mssql/blob/9406f60be24532cda4f3e26e02121f6331d61863/lib/shared.js#L37-L100
[mssql-input]: https://github.com/tediousjs/node-mssql/blob/9406f60be24532cda4f3e26e02121f6331d61863/lib/base/request.js#L132-L162
[mssql-request]: https://github.com/tediousjs/node-mssql/blob/9406f60be24532cda4f3e26e02121f6331d61863/lib/tedious/request.js#L40-L71
[mssql-length]: https://github.com/tediousjs/node-mssql/blob/9406f60be24532cda4f3e26e02121f6331d61863/lib/tedious/request.js#L193-L201
[mssql-json]: https://github.com/tediousjs/node-mssql/blob/9406f60be24532cda4f3e26e02121f6331d61863/README.md#json-support
[tedious-nvarchar]: https://github.com/tediousjs/tedious/blob/b10a08865d7ce6f863eb209756914acfc91a1a8d/src/data-types/nvarchar.ts#L127-L155
[tedious-connection]: https://github.com/tediousjs/tedious/blob/b10a08865d7ce6f863eb209756914acfc91a1a8d/src/connection.ts#L185-L191
[tedious-login]: https://github.com/tediousjs/tedious/blob/b10a08865d7ce6f863eb209756914acfc91a1a8d/src/login7-payload.ts#L406-L453
[tedious-types]: https://github.com/tediousjs/tedious/blob/b10a08865d7ce6f863eb209756914acfc91a1a8d/src/data-type.ts#L229-L285
[tedious-metadata]: https://github.com/tediousjs/tedious/blob/b10a08865d7ce6f863eb209756914acfc91a1a8d/src/metadata-parser.ts#L116-L131
[tedious-decode]: https://github.com/tediousjs/tedious/blob/b10a08865d7ce6f863eb209756914acfc91a1a8d/src/value-parser.ts#L650-L672
[tds-login]: https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-tds/773a62b6-ee89-4c02-9e5e-344882630aac
[sql-json]: https://learn.microsoft.com/en-us/sql/t-sql/data-types/json-data-type?view=sql-server-ver17
