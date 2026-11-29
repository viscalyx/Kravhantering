# SQL Server native JSON storage research note

This note is for maintainers choosing a storage type for persisted JSON in a
clean Kravhantering install. The evidence comes from repository revision
`c406557b7646ba81a783dd7343cf9b8171d687a6` and Microsoft documentation checked
on 2026-11-29. Runtime verification remains open.

## Engine baseline

The repository's Docker Compose configuration and vendor image lock select
`mcr.microsoft.com/mssql/server:2025-CU11-ubuntu-24.04`. Compose defaults to
Developer edition. The devcontainer and release workflow use the same tag.
Microsoft lists SQL Server 2025 CU11 as build `17.0.5065.9`. The admin and
production provisioning SQL use plain `CREATE DATABASE`. A fresh instance is
expected to use compatibility level 170, the SQL Server 2025 default. A lower
level on `model` would carry through to the new database.
[Compose configuration](../../docker-compose.sqlserver.yml),
[vendor image lock](../../containers/sqlserver/image.lock.json),
[devcontainer configuration](../../.devcontainer/docker-compose.yml),
[release workflow](../../.github/workflows/container-release.yml),
[admin CLI](../../scripts/db-sqlserver-admin.mjs),
[DBA provisioning](../../containers/production/sqlserver/dba-provision.sql.template),
[CU11 release notes][cu11], [compatibility levels][compat].

Microsoft lists the native `json` type as generally available in SQL Server
2025 across database compatibility levels. A generally available feature
works independently of `PREVIEW_FEATURES`. The engine can enforce valid
object or array storage as part of the column type.
[Native JSON type][json], [preview feature FAQ][preview].

## Values, conversions, and comparison

- A non-null value must be a JSON object or array, including `{}` and `[]`.
  Nested strings, numbers, booleans, and JSON nulls are allowed. A scalar root,
  including literal JSON `null`, an empty string, or malformed text is
  rejected. SQL `NULL` is a valid absent value for a nullable column and
  remains distinct from either empty container. Plain `ISJSON` checks for an
  object or array and returns SQL `NULL` on SQL `NULL`. `ISJSON(..., VALUE)`
  also accepts scalar roots and is a broader test than native storage. When
  unique keys are required, validate them before conversion.
  [Native JSON type][json], [ISJSON][isjson].
- Fixed-width and variable-width character strings, including the Unicode
  character types, can convert implicitly on assignment to `json`, or
  explicitly with `CAST` or `CONVERT`. Conversion back to those character
  types requires an explicit cast or conversion.
  A target that is too short raises error 13639. A target code page that
  would lose characters raises 13640. Use a Unicode literal or parameter for
  Unicode input and `nvarchar(max)` for a Unicode text projection. Microsoft
  also documents conversion between `json` and `vector` and excludes other
  direct conversions, including direct conversion to binary types.
  [Native JSON type][json], [SQL Server errors][errors].
- Serializing native `json` to text removes insignificant whitespace.
  On conversion, duplicate object keys keep the first value and discard
  later occurrences, and some numeric formats can lose precision through
  rounding. SQL Server gives no general contract for reproducing the exact
  input text, including key order, escapes, and numeric spelling. For
  example, the native document created from `{ "x": 1 }` serializes without
  the spaces outside the string. An exact-text hash or export needs a
  representation that preserves the required bytes.
  [Native JSON type][json].
- Error 13636 documents that native `json` cannot be compared or sorted,
  with null predicates supported. This rules out direct equality, joining
  or sorting on the document, and implies avoiding `GROUP BY`, `DISTINCT`,
  or duplicate-eliminating set operations over the document itself.
  An extracted scalar or explicit character projection can take part in
  SQL comparisons with that expression's type and collation.
  A character comparison tests the produced text under a SQL collation.
  [SQL Server errors][errors], [UNION][union], [JSON_VALUE][json-value].

## Limits and byte counts

The binary document limit is 2 GB. Other limits are 32,000 distinct keys,
7,998 bytes per key, 536,870,911 bytes per string value, 65,535 properties per
object, 65,535 elements per array, and 128 nesting levels. The engine encodes
strings internally in UTF-8 using `Latin1_General_100_BIN2_UTF8` and stores
other values in native binary forms. There is no `json(n)` width in the
documented column syntax. The binary capacity and structural limits do not
replace an existing `nvarchar(n)` limit or an application byte cap.
[Native JSON type][json], [SQL Server Unicode string types][nvarchar].

`DATALENGTH` counts bytes of its input expression and returns SQL `NULL` for
SQL `NULL`. On the original `nvarchar` text it measures that text's bytes.
On an explicit `nvarchar(max)` projection of native JSON it measures the
new serialization. Neither measure establishes the size of the UTF-8
application payload or of the allocated database pages. The native type
reference gives the binary capacity but does not specify how to interpret
the exact result or return metadata of `DATALENGTH(json_column)` on CU11.
Microsoft describes storage optimizations. Establish any space savings
claim with representative data and page measurements.
[DATALENGTH][datalength], [Native JSON type][json],
[Partition space statistics][partition-stats].

Kravhantering's AI forensic evidence write checks both UTF-8 and UTF-16LE
input sizes, records `DATALENGTH(@8)` for the submitted text parameter, and
has a SQL check tying that count to `DATALENGTH(evidence_json)`. Model
verification attempts cap `DATALENGTH(payload_json)` at 65,536, and cleanup
queries include JSON column byte counts in their results. Privacy erasure
review calculates SHA-256 from several persisted JSON texts. `HASHBYTES`
documents string and binary inputs. Casting native JSON to a string changes
the hash input whenever the serialization differs. Those fields need a
specific decision about which bytes their contract counts or hashes.
[Evidence write](../../lib/ai/forensic-evidence.ts),
[evidence check](../../typeorm/migrations/0058_ai_forensic_evidence_store.mjs),
[model verification attempt check](../../lib/typeorm/entities/ai-model-verification-attempt.ts),
[cleanup counters](../../lib/transient-cleanup/requirement-import-validation-sessions.ts),
[privacy erasure review](../../lib/privacy/erasure-reviewed-records.ts),
[HASHBYTES][hashbytes].

## Defaults, constraints, triggers, and queries

- Column declarations support `NULL`, `NOT NULL`, `CHECK`, and `DEFAULT`.
  An omitted value or the SQL `DEFAULT` keyword uses the configured default.
  With no default, omission yields SQL `NULL` on a nullable column. An
  explicit SQL `NULL` on a nullable column stays null even when a default
  exists. Preserve the difference between omission, explicit SQL `NULL`,
  and a supplied `[]` or `{}` in schema and seed statements. If the schema
  calls for an empty-array default, check the actual declaration, for
  example `DEFAULT (N'[]')`, along with the corresponding seed statements.
  [Native JSON type][json], [INSERT][insert], [Column defaults][defaults].
- A bare `ISJSON(column) = 1` syntax check duplicates native validation.
  Root-kind, required paths, schema, and business checks still need explicit
  handling. `ISJSON(column, ARRAY)` can express an array-only rule and
  `JSON_PATH_EXISTS(column, '$.basket')` can express a required path. A
  `CHECK` can accept UNKNOWN, so pair it with the intended nullability.
  [Native JSON type][json], [ISJSON][isjson],
  [JSON_PATH_EXISTS][path-exists], [CHECK constraints][checks].
- Microsoft documents compatibility with views and triggers. In a trigger,
  `UPDATE(column)` detects an attempted column update even when the value
  is unchanged. The model revision immutability trigger uses that predicate
  for its JSON content columns. Keep its protection under the same SQL
  update patterns. A trigger that compares values in `inserted` and
  `deleted` would face the native comparison restriction.
  [Native JSON type][json], [UPDATE trigger function][trigger-update],
  [SQL Server errors][errors],
  [model revision trigger](../../typeorm/migrations/0062_ai_model_reasoning.mjs).
- Microsoft documents the existing JSON functions for native inputs.
  `JSON_VALUE` reads a scalar and ordinarily returns `nvarchar(4000)`
  with the input collation. Beyond the result width it returns SQL `NULL`
  in lax mode or an error in strict mode. SQL Server 2025 supports
  `RETURNING` with native input for typed results or longer string types.
  Verify the effective collation and existing comparisons of extracted
  values such as `N'true'`, reasoning mode, and reasoning effort.
  [Native JSON type][json], [JSON_VALUE][json-value],
  [AI run profile predicates](../../lib/dal/ai-run-profiles.ts).
- `JSON_QUERY` extracts object or array fragments as `nvarchar(max)` and
  lets `FOR JSON` embed them as JSON values. By default, `FOR JSON` omits
  properties for SQL `NULL` results. `INCLUDE_NULL_VALUES` includes them.
  `OPENJSON` exposes
  object properties or array elements as rows and can distinguish a present
  nested JSON null (type 0) from a missing property. Its path matching is
  case-sensitive. It normally requires compatibility level 130 or above.
  `JSON_MODIFY` returns updated JSON text. For an existing path with a SQL
  `NULL` new value, lax mode removes the property and strict mode sets it
  to JSON null. The type also provides a native `modify` method.
  [JSON_QUERY][json-query], [Null values in FOR JSON][for-json-null],
  [OPENJSON][openjson],
  [JSON_MODIFY][json-modify], [Native JSON type][json].

## Checks on a disposable clean install

1. Record the resolved image digest, engine-reported product version,
   edition, database compatibility, and collation. Confirm native
   `CREATE TABLE` succeeds with preview features off.
2. Exercise actual column definitions and affected seed input shapes. Cover
   omission, default, SQL `NULL`, `[]`, `{}`, nested null, a malformed
   string, and a scalar root. Verify shape and size constraints on insert
   and update. Check relevant boundaries with representative payloads.
3. Capture text serialization and hashes for representative inputs with
   whitespace, duplicate and case-distinct keys, Swedish and supplementary
   characters, escapes, and decimal or exponent notation. Exercise any
   exact-source requirement against the submitted bytes as well as the
   resulting text. Compare the SQL result of native `DATALENGTH` and its
   return type with the original text byte count, projected text byte count,
   and application payload size. Check quota, retention counters, and
   erasure review proof behavior against their intended units and inputs.
4. Exercise the immutability trigger with an unchanged value, an update
   spanning multiple rows, and an allowed status-only update. Compare scalar
   predicates on native and text inputs, including booleans, missing paths,
   nested null, case, collation, variable paths, and long values. Check
   `OPENJSON` row shape and `FOR JSON` embedding where a consumer needs them,
   including direct native projection if used.
5. Run the relevant required, optional, and demo/test seed paths and
   affected reads and writes through the locked application stack. Verify
   result shape, byte-sensitive exports, and native metadata at the
   application boundary. Microsoft documents TDS text fallbacks for clients
   without native JSON metadata support. A successful engine-side statement
   supplies no evidence of application-side binding or hydration.
   [Native JSON type and driver limitations][json].

[cu11]: https://support.microsoft.com/en-us/servicing/sql/sql-server-2025/cumulative-update/kb5129223-cu11
[compat]: https://learn.microsoft.com/en-us/sql/t-sql/statements/alter-database-transact-sql-compatibility-level?view=sql-server-ver17
[preview]: https://learn.microsoft.com/en-us/sql/sql-server/preview-features-faq?view=sql-server-ver17
[json]: https://learn.microsoft.com/en-us/sql/t-sql/data-types/json-data-type?view=sql-server-ver17
[isjson]: https://learn.microsoft.com/en-us/sql/t-sql/functions/isjson-transact-sql?view=sql-server-ver17
[errors]: https://learn.microsoft.com/en-us/sql/relational-databases/errors-events/database-engine-events-and-errors-13000-to-13999?view=sql-server-ver17
[union]: https://learn.microsoft.com/en-us/sql/t-sql/language-elements/set-operators-union-transact-sql?view=sql-server-ver17
[json-value]: https://learn.microsoft.com/en-us/sql/t-sql/functions/json-value-transact-sql?view=sql-server-ver17
[nvarchar]: https://learn.microsoft.com/en-us/sql/t-sql/data-types/nchar-and-nvarchar-transact-sql?view=sql-server-ver17
[datalength]: https://learn.microsoft.com/en-us/sql/t-sql/functions/datalength-transact-sql?view=sql-server-ver17
[partition-stats]: https://learn.microsoft.com/en-us/sql/relational-databases/system-dynamic-management-objects/sys-dm-db-partition-stats-transact-sql
[hashbytes]: https://learn.microsoft.com/en-us/sql/t-sql/functions/hashbytes-transact-sql?view=sql-server-ver17
[insert]: https://learn.microsoft.com/en-us/sql/t-sql/statements/insert-transact-sql?view=sql-server-ver17
[defaults]: https://learn.microsoft.com/en-us/sql/relational-databases/tables/specify-default-values-for-columns?view=sql-server-ver17
[path-exists]: https://learn.microsoft.com/en-us/sql/t-sql/functions/json-path-exists-transact-sql?view=sql-server-ver17
[checks]: https://learn.microsoft.com/en-us/sql/relational-databases/tables/unique-constraints-and-check-constraints?view=sql-server-ver17
[trigger-update]: https://learn.microsoft.com/en-us/sql/t-sql/functions/update-trigger-functions-transact-sql?view=sql-server-ver17
[json-query]: https://learn.microsoft.com/en-us/sql/t-sql/functions/json-query-transact-sql?view=sql-server-ver17
[for-json-null]: https://learn.microsoft.com/en-us/sql/relational-databases/json/include-null-values-in-json-include-null-values-option?view=sql-server-ver17
[openjson]: https://learn.microsoft.com/en-us/sql/t-sql/functions/openjson-transact-sql?view=sql-server-ver17
[json-modify]: https://learn.microsoft.com/en-us/sql/t-sql/functions/json-modify-transact-sql?view=sql-server-ver17
