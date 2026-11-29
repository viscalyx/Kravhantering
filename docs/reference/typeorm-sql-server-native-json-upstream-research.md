# Upstream support for SQL Server native JSON in TypeORM

Status as of 2026-11-29. This note helps Kravhantering developers identify
an upstream version combination worth testing. No published or development
combination reviewed here provides a usable SQL Server `json` entity mapping.
TypeORM's SQL Server driver still rejects the metadata. node-mssql tracks
native support under its undated 13.0.0 milestone, and Tedious has an open
implementation pull request without a release target.
[TypeORM SQL Server types][typeorm-types],
[node-mssql milestone][mssql-milestone], [Tedious pull request][tedious-pr].

## Package and source status

| Package | Locked here | npm latest | Development sources checked |
| --- | --- | --- | --- |
| TypeORM | 1.1.3 | [1.1.3][typeorm-release] | [master at `bd0585e`][typeorm-master], [next at `baa625c`][typeorm-next], [future at `4cc03da`][typeorm-future], and [npm dev at 1.1.3-nightly.20261124][typeorm-nightly] |
| node-mssql | 12.8.2 | [12.8.3][mssql-release] | [master at `4f076fd`][mssql-master] and [next-major at `7a8dcd4`][mssql-next] |
| Tedious | 20.3.8 | [20.4.3][tedious-release] | [master at `61fb184`][tedious-master]; npm `next` also resolves to 20.4.3 |

The versions come from the [Kravhantering lockfile][lock] and the registry
metadata for [TypeORM][typeorm-registry], [mssql][mssql-registry], and
[Tedious][tedious-registry]. The published packages, including the TypeORM
nightly, also agree with the source findings below.

### TypeORM

- The shared column type union includes `json`. The SQL Server driver
  omits it from its supported types. The validator rejects `type: 'json'`
  when the data source builds entity metadata, even with synchronization
  disabled. The SQL Server driver maps `simple-json` to `ntext` and handles
  its serialization and hydration. I found no SQL Server native `json`
  implementation on the checked branches and no public TypeORM
  implementation, tracking item, or release target specific to this type.
  The open `simple-json` request proposes Unicode text storage. PostgreSQL
  and SQLite JSON work belongs to their own drivers.
  [Shared column types][typeorm-column-types],
  [SQL Server supported types][typeorm-types],
  [metadata validator][typeorm-validator],
  [data source initialization][typeorm-init],
  [SQL Server type normalization][typeorm-normalize],
  [Unicode text request][typeorm-text-request],
  [PostgreSQL supported types][typeorm-postgres],
  [SQLite JSON types][typeorm-sqlite].
- Catalog inspection already reads `INFORMATION_SCHEMA.COLUMNS.DATA_TYPE`
  into `TableColumn.type`. The [isolated experiment][prototype] confirms
  that `getTable()` reports a native column as `json` despite the entity
  validation failure. Schema comparison checks the table type against
  entity metadata. Mapping it as `nvarchar(MAX)` leads the experiment's
  read-only comparison to propose replacing the column with text. The
  upstream implementation needs a matching native entity mapping and
  a clean comparison test.
  [Catalog query][typeorm-catalog], [catalog mapping][typeorm-column],
  [schema comparison][typeorm-compare].
- The query runner has no `json` parameter mapping. It falls back to
  node-mssql value inference when a metadata-derived parameter has no
  mapped type. The driver also lacks a native `json` value preparation
  and hydration contract. Upstream needs to define the accepted entity
  values, the binding and returned-value types, and the handling of
  SQL NULL. This applies independently of the wire representation.
  [TypeORM request binding][typeorm-bind],
  [parameter type mapping][typeorm-bind-types],
  [value preparation and hydration][typeorm-values].

### node-mssql

Version 12.8.3 and the checked development branches have no public native
`json` parameter type or Tedious JSON result metadata mapping. The
`parseJSON` option parses the special single-column `FOR JSON` result.
The open native-type request has the [13.0.0 milestone][mssql-milestone]
with no due date. A collaborator identifies the underlying drivers as the
limiting factor. I found no implementation attached to the request or in
`next-major`.
[node-mssql types][mssql-types], [Tedious mappings][mssql-map],
[FOR JSON option][mssql-for-json], [native type request][mssql-request].

The published TypeORM peer range is `mssql: ^12.0.0`, and the published
node-mssql dependency range is `tedious: ^19.2.2 || ^20.0.0`. If the
native path ships in node-mssql 13, TypeORM must update its peer range.
If Tedious ships the feature in a new major, node-mssql also needs a
compatible range. Check the actual package metadata on release.
[TypeORM manifest][typeorm-package], [node-mssql manifest][mssql-package].

### Tedious

Version 20.4.3 and `master` have no `TYPES.JSON` or `JSONSUPPORT` login
feature. Microsoft documents the result fallback as UTF-8 `varchar(max)`
for TDS 7.4 or later with UTF-8 support, and `nvarchar(max)` for TDS below
7.4. The SQL Server catalog can still show the native type when the
result-set metadata reports text.
[Tedious type registry][tedious-types], [login feature list][tedious-login],
[SQL Server driver limitations][sql-json].

The [feature request][tedious-request] and [pull request][tedious-pr] are
open. The pull request has merge conflicts and no milestone. Its pinned
head `e8568dd` adds TDS 7.4 `JSONSUPPORT` negotiation, `TYPES.JSON`,
native parameter encoding, and string results for JSON columns and
output parameters. The branch includes integration cases for SQL NULL,
parameter and result handling, bulk loads, and table-valued parameters.
A contributor reports passing SQL Server 2025 CU7 tests on an earlier
revision. The current head accepts objects through `JSON.stringify`.
A maintainer proposes accepting serialized JSON text only and retaining
text results. The final input contract and release version are open.
[Pinned branch][tedious-json-head], [parameter type implementation][tedious-json-type],
[feature negotiation][tedious-json-login], [integration cases][tedious-json-test],
[CU7 test report][tedious-cu7], [serialization discussion][tedious-strings].

## Earliest upgrade candidate

The Tedious pull request is the earliest identifiable driver-only test
candidate. For a disposable lower-layer test, fetch its pinned commit and
build it with the upstream package's `npm run build` on Node.js 24. Run
its JSON integration cases against disposable SQL Server 2025 before
probing the node-mssql boundary. Treat this as a way to verify native
parameters and result metadata independently of TypeORM. For example,
node-mssql can pass an explicit driver type descriptor through its request
API, but its current public type table and result column type mapping
still lack native JSON. TypeORM still fails entity validation with that
Tedious build.
[Tedious package build][tedious-pr-package],
[Tedious integration cases][tedious-json-test],
[node-mssql explicit parameter types][mssql-input],
[node-mssql type translation][mssql-map], [TypeORM SQL Server types][typeorm-types].

The first end-to-end candidate needs a TypeORM build with a native
`EntitySchema` mapping, catalog comparison, and working ordinary binding
and hydration. There are two possible upstream designs. A native-wire
implementation needs compatible node-mssql and Tedious support for
`JSONSUPPORT` and typed parameters and results. A TypeORM driver could
also own text binding, conversion, and result handling against a native
column, using SQL Server's documented implicit conversion on assignment
and text fallback on reads. TypeORM's SQL Server `vector` implementation
provides a precedent for binding text internally for a native SQL type.
In either case, use the driver through ordinary entity operations with
no JSON-specific casts, serializers, or adapters in application
persistence. No end-to-end release or prerelease date is verifiable.
[SQL Server conversions and driver limits][sql-json],
[TypeORM value preparation][typeorm-values],
[TypeORM parameter mapping][typeorm-bind-types].

## Disposable end-to-end verification

The checklist below applies once a compatible TypeORM candidate exists.
Use the normal SQL integration workflow with a disposable SQL Server 2025
instance. Record the database image digest, server build, compatibility
level, collation, TDS negotiation or fallback, and the resolved TypeORM,
node-mssql, and Tedious versions or build commits.
[SQL integration workflow][sql-workflow].

1. Apply a migration that creates a native `json` column with a nullable
   mapping and a representative default. Initialize the normal application
   data source with `synchronize: false` and an ordinary
   `EntitySchema` property typed `json`. Confirm nullability, defaults
   and native type in `sys.columns` joined to `sys.types`,
   `INFORMATION_SCHEMA.COLUMNS`, and TypeORM `getTable()` and
   `getTables()`. Use TypeORM's read-only schema log and require zero
   changes for the mapped table. Verify that the table participates in
   comparison by changing one metadata property and observing the expected
   diff. [TypeORM schema log][typeorm-schema-log].
2. Test repository `insert`, `update`, `save` with a change and without
   a change, and `find`. Test QueryBuilder inserts, updates, entity and
   raw selects, and `OUTPUT` where used. Verify SQL parameter and result
   metadata, returned JavaScript values, generated results, and transaction
   rollback with the candidate's declared JavaScript contract. Exercise SQL
   NULL, omitted values and defaults, empty arrays and objects, nested
   nulls, Unicode including supplementary characters, large documents,
   malformed JSON and rejected top-level scalars. Check the live result
   type independently of the catalog type. Include any used predicates and
   seed paths before adopting the mapping.
   [TypeORM request binding][typeorm-bind], [SQL Server JSON rules][sql-json],
   [migration and seed commands][sql-commands].
3. Evaluate storage separately for each affected column. The existing
   experiment shows that native storage can change serialized snapshots,
   hashes, numeric values and byte lengths. Verify original-input limits,
   receipt reservations, forensic byte counts, privacy proof hashing,
   exact exports and validation semantics where the application depends
   on them. Ordinary CRUD passing establishes the driver contract. Each
   storage conversion still needs evidence that it preserves the affected
   application data contracts.
   [Contract counterexamples][prototype-contracts],
   [application schema contracts][application-schema].

The package and source inspection in this note does not include a fresh
live database run. The cited isolated experiment covers the locked stack.

[lock]: ../../package-lock.json
[typeorm-registry]: https://registry.npmjs.org/-/package/typeorm/dist-tags
[mssql-registry]: https://registry.npmjs.org/-/package/mssql/dist-tags
[tedious-registry]: https://registry.npmjs.org/-/package/tedious/dist-tags
[typeorm-release]: https://github.com/typeorm/typeorm/releases/tag/1.1.3
[typeorm-nightly]: https://www.npmjs.com/package/typeorm/v/1.1.3-nightly.20261124
[typeorm-master]: https://github.com/typeorm/typeorm/tree/bd0585e55be986d199a45f56d47d298da6f5711e
[typeorm-next]: https://github.com/typeorm/typeorm/blob/baa625c0f80550d48c1d15f65a42c95f64a2ff34/src/driver/sqlserver/SqlServerDriver.ts
[typeorm-future]: https://github.com/typeorm/typeorm/blob/4cc03daaeaafb9604d8659c5b49fa23d96f55001/src/driver/sqlserver/SqlServerDriver.ts
[typeorm-column-types]: https://github.com/typeorm/typeorm/blob/bd0585e55be986d199a45f56d47d298da6f5711e/packages/typeorm/src/driver/types/ColumnTypes.ts#L198-L206
[typeorm-types]: https://github.com/typeorm/typeorm/blob/bd0585e55be986d199a45f56d47d298da6f5711e/packages/typeorm/src/driver/sqlserver/SqlServerDriver.ts#L144-L180
[typeorm-validator]: https://github.com/typeorm/typeorm/blob/bd0585e55be986d199a45f56d47d298da6f5711e/packages/typeorm/src/metadata-builder/EntityMetadataValidator.ts#L122-L135
[typeorm-init]: https://github.com/typeorm/typeorm/blob/bd0585e55be986d199a45f56d47d298da6f5711e/packages/typeorm/src/data-source/DataSource.ts#L251-L280
[typeorm-normalize]: https://github.com/typeorm/typeorm/blob/bd0585e55be986d199a45f56d47d298da6f5711e/packages/typeorm/src/driver/sqlserver/SqlServerDriver.ts#L682-L710
[typeorm-catalog]: https://github.com/typeorm/typeorm/blob/bd0585e55be986d199a45f56d47d298da6f5711e/packages/typeorm/src/driver/sqlserver/SqlServerQueryRunner.ts#L3218-L3243
[typeorm-column]: https://github.com/typeorm/typeorm/blob/bd0585e55be986d199a45f56d47d298da6f5711e/packages/typeorm/src/driver/sqlserver/SqlServerQueryRunner.ts#L3445-L3464
[typeorm-compare]: https://github.com/typeorm/typeorm/blob/bd0585e55be986d199a45f56d47d298da6f5711e/packages/typeorm/src/driver/sqlserver/SqlServerDriver.ts#L874-L905
[typeorm-bind]: https://github.com/typeorm/typeorm/blob/bd0585e55be986d199a45f56d47d298da6f5711e/packages/typeorm/src/driver/sqlserver/SqlServerQueryRunner.ts#L245-L265
[typeorm-bind-types]: https://github.com/typeorm/typeorm/blob/bd0585e55be986d199a45f56d47d298da6f5711e/packages/typeorm/src/driver/sqlserver/SqlServerQueryRunner.ts#L4434-L4519
[typeorm-values]: https://github.com/typeorm/typeorm/blob/bd0585e55be986d199a45f56d47d298da6f5711e/packages/typeorm/src/driver/sqlserver/SqlServerDriver.ts#L567-L653
[typeorm-package]: https://github.com/typeorm/typeorm/blob/7a2707cb6a956db1e0c9d43e77ed00a324286f51/packages/typeorm/package.json#L133-L148
[typeorm-text-request]: https://github.com/typeorm/typeorm/issues/11665
[typeorm-postgres]: https://github.com/typeorm/typeorm/blob/bd0585e55be986d199a45f56d47d298da6f5711e/docs/docs/drivers/postgres.md#L63-L67
[typeorm-sqlite]: https://github.com/typeorm/typeorm/blob/bd0585e55be986d199a45f56d47d298da6f5711e/docs/docs/drivers/sqlite.md#L74-L81
[typeorm-schema-log]: https://github.com/typeorm/typeorm/blob/bd0585e55be986d199a45f56d47d298da6f5711e/packages/typeorm/src/schema-builder/RdbmsSchemaBuilder.ts#L151-L175
[mssql-release]: https://github.com/tediousjs/node-mssql/releases/tag/v12.8.3
[mssql-master]: https://github.com/tediousjs/node-mssql/tree/4f076fd757c7a098e282f3a43c7736de650a6141
[mssql-next]: https://github.com/tediousjs/node-mssql/tree/7a8dcd428d6f83d310a92b6252372da1f367ae44
[mssql-types]: https://github.com/tediousjs/node-mssql/blob/4f076fd757c7a098e282f3a43c7736de650a6141/lib/datatypes.js#L5-L107
[mssql-map]: https://github.com/tediousjs/node-mssql/blob/4f076fd757c7a098e282f3a43c7736de650a6141/lib/tedious/request.js#L40-L144
[mssql-input]: https://github.com/tediousjs/node-mssql/blob/4f076fd757c7a098e282f3a43c7736de650a6141/lib/base/request.js#L132-L164
[mssql-for-json]: https://github.com/tediousjs/node-mssql/blob/4f076fd757c7a098e282f3a43c7736de650a6141/README.md#json-support
[mssql-package]: https://github.com/tediousjs/node-mssql/blob/4f076fd757c7a098e282f3a43c7736de650a6141/package.json#L33-L44
[mssql-request]: https://github.com/tediousjs/node-mssql/issues/1778
[mssql-milestone]: https://github.com/tediousjs/node-mssql/milestone/16
[tedious-release]: https://github.com/tediousjs/tedious/releases/tag/v20.4.3
[tedious-master]: https://github.com/tediousjs/tedious/tree/61fb18413ed1a06799ae79a11f0466693ad20e86
[tedious-types]: https://github.com/tediousjs/tedious/blob/61fb18413ed1a06799ae79a11f0466693ad20e86/src/data-type.ts#L576-L610
[tedious-login]: https://github.com/tediousjs/tedious/blob/61fb18413ed1a06799ae79a11f0466693ad20e86/src/login7-payload.ts#L403-L451
[tedious-request]: https://github.com/tediousjs/tedious/issues/1682
[tedious-pr]: https://github.com/tediousjs/tedious/pull/1683
[tedious-json-head]: https://github.com/tediousjs/tedious/tree/e8568ddded995c69e2adbdf4baa10a176aeba9f4
[tedious-json-type]: https://github.com/tediousjs/tedious/blob/e8568ddded995c69e2adbdf4baa10a176aeba9f4/src/data-types/json.ts#L59-L125
[tedious-json-login]: https://github.com/tediousjs/tedious/blob/e8568ddded995c69e2adbdf4baa10a176aeba9f4/src/login7-payload.ts#L447-L456
[tedious-json-test]: https://github.com/tediousjs/tedious/blob/e8568ddded995c69e2adbdf4baa10a176aeba9f4/test/integration/json-test.ts
[tedious-pr-package]: https://github.com/tediousjs/tedious/blob/e8568ddded995c69e2adbdf4baa10a176aeba9f4/package.json
[tedious-cu7]: https://github.com/tediousjs/tedious/pull/1683#issuecomment-5016210492
[tedious-strings]: https://github.com/tediousjs/tedious/pull/1683#issuecomment-5950925707
[sql-json]: https://learn.microsoft.com/en-us/sql/t-sql/data-types/json-data-type?view=sql-server-ver17
[prototype]: https://github.com/viscalyx/Kravhantering/blob/fdb49135877a9a428a3155a674478066fc2f3a9e/docs/reference/native-json-clean-install-prototype.md#persistence-through-the-locked-stack
[prototype-contracts]: https://github.com/viscalyx/Kravhantering/blob/fdb49135877a9a428a3155a674478066fc2f3a9e/docs/reference/native-json-clean-install-prototype.md#contract-counterexamples
[sql-workflow]: ../development/sql-server-developer-workflow.md#focused-sql-integration-tests
[sql-commands]: ../development/sql-server-developer-workflow.md#sql-server-admin-commands
[application-schema]: ./database-schema.md
