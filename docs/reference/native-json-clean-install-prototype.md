# Native JSON clean-install prototype

This throwaway branch tests all 19 persisted JSON columns on a clean SQL
Server 2025 CU11 database. Treat the DDL, metadata mappings and changed
privacy queries as experiments. The implementation still needs a storage
decision for each column.

With the locked npm packages installed, run the experiment from the checkout.

```bash
bash typeorm/run-native-json-prototype.sh
```

The runner creates a private Compose project, publishes SQL Server on an
ephemeral loopback port, and removes its containers, network and volume on
exit. It runs the repository's database setup, a driver probe and targeted SQL
integration suites. The probe prints one JSON object per observation. Expected
SQL rejections appear with an error number.
[Captured driver and catalog results](../../typeorm/native-json-prototype-results.json)

## Installation and seeds

The engine reports 17.0.5065.9, compatibility level 170,
`SQL_Latin1_General_CP1_CI_AS`, and preview features off. The image digest is
`sha256:05644dad1266ca3d445d1e8f6d2ebb9a6a03df9a39376e0f7b48917356dca9d9`.
The lockfile specifies TypeORM 1.1.3, node-mssql 12.8.2 and Tedious 20.3.8.

The targeted SQL integration run passes 160 cases across 15 suites, including
two prototype cases that assert observed behavior.

The SQL catalog shows 19 native columns across nine application tables.
Required, optional and demo setup succeeds with the existing seed writers.
The setup summary counts 164 required and 3,145 demo rows. Both attestation
arrays and both forensic arrays are populated. Four of six action records
have details. Seven of 25 agreement items have a snapshot. The demo import
has all three required objects and a SQL NULL receipt. Verification attempts,
connection verification evidence, model revisions and model verification
evidence have no demo rows.

The release cleanup SQL fixture runs on a separately migrated database. With
a batch size of one, cleanup removes the expired attempt, forensic event and
three expired imports, and preserves the active import with its SQL NULL
receipt. The schema fingerprint is stable across cleanup. The release image
and sealed compatibility contract still need verification against the chosen
final schema.

## Persistence through the locked stack

- An entity column declared as `json` fails initialization with
  `DataTypeNotSupportedError`. Catalog inspection and TypeORM
  `getTable()` both report the physical type as `json`.
- A string property mapped as `nvarchar(MAX)` can insert, hydrate and update a
  native column. The read-only schema diff proposes dropping the native
  column and adding a text replacement.
- An entity that omits the column and opts out of per-entity synchronization
  can share a transaction with a parameterized native write and a QueryBuilder
  text projection. Its schema diff has no statements for the table. Its
  metadata lists only the mapped fields. This approach leaves physical type
  verification to the catalog and migrations.
- Direct reads and explicit Unicode text projections return strings. SQL NULL,
  an empty array, and an empty object remain distinguishable. Arrays preserve
  their tested order. Object or array assignment rejects scalar JSON roots
  and malformed input. Direct comparison fails with SQL error 13636.

## Contract counterexamples

- SQL Server serializes the agreement writer's `FOR JSON PATH` example with
  motivation `A/B` as `A\/B`. A native round trip emits `A/B`. The archive
  reads the stored snapshot into a string field, so the spelling is observable
  even though parsing yields the same motivation.
- The action-log writer accepts numeric detail values. Native storage changes
  `1e-11` to zero on the list and CSV paths. CU11 rejects `1e29` with error
  1007. A SQL NULL details value still produces an empty CSV cell. Other
  inputs can preserve the parsed value while changing its text and UTF-8
  hash, for example `1e-7`. Check the values each writer accepts, including
  generated JSON. Numeric fidelity and lexical fidelity are separate checks.
- Source UTF-16 size, projected UTF-16 size and native `DATALENGTH` can all
  differ. A 65,536-byte input can expand to 65,592 projected bytes. Whitespace
  inside an array can disappear and move an oversized input back within the
  projected limit. The probe repeats boundary checks at 200 and 1,024 UTF-16
  code units, and at 8,192 and 65,536 bytes. The experimental projected-size
  constraints alone change admission. Verify original-input limits, forensic
  byte counts, UTF-8 limits and receipt reservations at the relevant write
  boundary. Native size is available for cleanup's stored-byte metric.
- Direct `HASHBYTES` on a native column fails with SQL error 8116. The
  experiment converts the five affected privacy-proof inputs to Unicode text
  inside SQL. The two failing forensic-erasure review cases then pass, and
  the probe detects a changed document. Application hashes taken over submitted
  JSON need their agreed source bytes. A hash over the native readback can
  differ even for equal parsed values.
- A native round trip of a document with a duplicate property name drops one
  occurrence in the probe. Test the accepted writer shape before generalizing
  this finding to an application column.

The experiment establishes driver behavior and reproduces contract failures.
A passing workflow with representative fixtures gives evidence for those
fixtures. It cannot establish equivalent admission, numeric fidelity, exact
exports, or hash reproducibility for every accepted input of all 19 columns.

## Where the numeric examples apply

The numbers `1e-11` and `1e29` come from the probe. A search of the application
and fixtures at the baseline commit found neither numeric literal. A control
installation at that commit used the original text schema. Recursively reading
all populated documents in the 19 columns found 18 documents containing a
total of 10 numeric occurrences. All were safe integers between 0 and 132520.
They were status, resource, or area IDs, agreement deviation IDs, and integer
review flags. These are observations of the repository seeds.

The action-log helper accepts JavaScript numbers. The prototype supplies the
two edge cases to that helper directly. Examples of real callers record counts,
policy IDs, and bounded integer setting values. The requirement import schema
restricts numeric IDs to SQL integers. No current feature requiring either
edge value was identified. The two examples alone give no reason to retain
text in a column. Revisit the representation if a writer starts accepting
precision-sensitive numeric data. Agreement snapshot text already has an
independent exact-export requirement.

- [Action-log input and writer](../../lib/audit/action-audit.ts)
- [Archiving action-log caller](../../app/api/admin/archiving/runs/route.ts)
- [Application settings validation and audit](../../app/api/admin/application-settings/route.ts)
- [Requirement import schema](../../lib/requirements/import-schema.ts)
- [Agreement snapshot writer](../../lib/specifications/agreement-activation.ts)

## Workaround when original JSON text is required

Use an object with one string property, for example
`{"source":"{\"value\":1e-11}"}`. Serialize the original object once. Encode
that string with a JSON serializer and bind the envelope as a Unicode SQL
parameter. A writer that already has source text can wrap it directly. Store
an absent document as SQL NULL.

Project `JSON_VALUE(envelope, '$.source' RETURNING nvarchar(max))` on read.
Use that projection for existing string APIs, exports, UTF-16 size checks,
and SQL review hashes. The application can hash the recovered text in UTF-8
or parse it when it needs the original fields. This preserves what entered
the envelope, including any precision limits already imposed by its producer.

A database constraint must also validate the extracted string and reject a
missing source. Use an object or array root check appropriate to the column.
Existing predicates on inner fields must extract the source before applying
`JSON_VALUE` to it. This extra validation and projection are costs of the
encoding. A decision to use it on a real column also needs to identify all
seed writers and readers for that column.

The parameterized probe recovered the numeric examples, whitespace, escapes,
duplicate keys, and the SQL-generated agreement snapshot byte for byte. SQL
and JavaScript readers agreed. The SQL UTF-16 digest and application UTF-8
digest matched their respective inputs, including a 65,536-byte document.
The SQL check accepted that size and rejected 65,538 bytes. A SQL seed writer
using `FOR JSON PATH, WITHOUT_ARRAY_WRAPPER` preserved the snapshot spelling.
Six malformed or incomplete envelope shapes failed the inner-document check.

### Application-side timings

Each cell below is median write / read time in milliseconds. Each mode used a
separate row, 10 warmups and 100 measured updates and reads per fixture. The
run rotated mode order, alternated field values, and used a warm local
TypeORM connection pool. Write time includes application serialization, SQL
execution and the loopback round trip. Read time includes SQL projection,
transport and application parsing.

| Input | Text | Direct native JSON | Envelope |
| --- | --- | --- | --- |
| 102-byte audit document | 2.012 / 0.865 | 2.044 / 0.865 | 2.089 / 0.887 |
| 8 KiB document | 2.140 / 0.787 | 2.252 / 0.905 | 2.360 / 0.869 |

These timings describe one local run with one caller. The captured results
include the 95th percentiles and stored value sizes.
[Envelope results](../../typeorm/native-json-envelope-results.json)
