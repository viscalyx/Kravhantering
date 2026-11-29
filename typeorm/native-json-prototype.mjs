/** Throwaway SQL Server CU11 experiment. Run only after the prototype db:setup. */
import { createHash } from 'node:crypto'
import { DataSource, EntitySchema } from 'typeorm'

const env = process.env
if (
  env.DB_HOST !== '127.0.0.1' ||
  env.DB_NAME !== 'cleanup_compat_prototype_native_json' ||
  Number(env.DB_PORT) <= 1024 ||
  env.DB_PORT === '1433'
)
  throw new Error(
    'A dedicated localhost prototype database and port are required.',
  )
const options = {
  type: 'mssql',
  host: env.DB_HOST,
  port: Number(env.DB_PORT),
  database: env.DB_NAME,
  username: env.DB_MIGRATION_USER,
  password: env.DB_MIGRATION_PASSWORD,
  synchronize: false,
  options: { encrypt: true, trustServerCertificate: true },
}
function mapping(type) {
  return new EntitySchema({
    name: 'NativeProbe',
    tableName: 'prototype_native_json',
    columns: {
      id: { type: 'int', primary: true },
      doc: {
        type,
        ...(type === 'nvarchar' ? { length: 'MAX' } : {}),
        nullable: true,
      },
    },
  })
}
const err = e => ({
  error: e.driverError?.number ?? e.name,
  message: e.message.split('\n')[0],
})
async function probe(label, fn) {
  try {
    console.log(JSON.stringify({ label, result: await fn() }))
  } catch (e) {
    console.log(JSON.stringify({ label, ...err(e) }))
  }
}
const direct = new DataSource({ ...options, entities: [mapping('json')] })
await probe('native entity initialization', async () => {
  await direct.initialize()
  try {
    return direct.getMetadata('NativeProbe').columns[1].type
  } finally {
    await direct.destroy()
  }
})
const db = await new DataSource({
  ...options,
  entities: [mapping('nvarchar')],
}).initialize()
const runner = db.createQueryRunner()
try {
  const q = (sql, params) => runner.query(sql, params)
  await probe('engine', () =>
    q(
      "SELECT @@VERSION AS engine, compatibility_level, collation_name, (SELECT value FROM sys.database_scoped_configurations WHERE name='PREVIEW_FEATURES') AS previewFeatures FROM sys.databases WHERE name = DB_NAME()",
    ),
  )
  const columns = await q(
    "SELECT OBJECT_NAME(object_id) AS tbl, name AS col, is_nullable FROM sys.columns WHERE user_type_id = TYPE_ID('json') AND OBJECT_NAME(object_id) <> 'prototype_native_json' ORDER BY 1,2",
  )
  if (columns.length !== 19)
    throw new Error('Expected the clean-install prototype schema.')
  for (const { tbl, col, is_nullable } of columns) {
    const [counts] = await q(
      `SELECT COUNT(*) AS seeded_rows, COUNT([${col}]) AS populated FROM [${tbl}]`,
    )
    console.log(JSON.stringify({ tbl, col, is_nullable, ...counts }))
  }
  await q(
    'CREATE TABLE dbo.prototype_native_json (id int NOT NULL PRIMARY KEY, doc json NULL)',
  )
  await probe('TypeORM getTable', async () =>
    (await runner.getTable('dbo.prototype_native_json')).columns.map(
      ({ name, type, length }) => ({ name, type, length }),
    ),
  )
  await probe('read-only schema diff with nvarchar mapping', async () =>
    (await db.driver.createSchemaBuilder().log()).upQueries
      .map(x => x.query)
      .filter(sql => sql.includes('prototype_native_json')),
  )
  const repo = runner.manager.getRepository('NativeProbe')
  const source =
    '{ "name" : "Räka☀", "list" : [ 2, 1 ], "n" : 1.20, "escaped":"\\u0061" }'
  await probe(
    'repository insert',
    async () => (await repo.insert({ id: 1, doc: source })).identifiers,
  )
  await probe('repository hydrate', () => repo.findOneBy({ id: 1 }))
  await probe(
    'repository update',
    async () => (await repo.update(1, { doc: '["andra","första"]' })).affected,
  )
  await probe('repository hydrate after update', () =>
    repo.findOneBy({ id: 1 }),
  )
  await probe('explicit cast write and projection', () =>
    q(
      'INSERT dbo.prototype_native_json VALUES (2,CAST(@0 AS json)); SELECT doc AS direct, CAST(doc AS nvarchar(max)) AS projected FROM dbo.prototype_native_json WHERE id=2',
      [source],
    ),
  )
  await probe(
    'partial entity and parameterized SQL in one transaction',
    async () => {
      const partial = mapping('nvarchar')
      delete partial.options.columns.doc
      partial.options.synchronize = false
      const client = await new DataSource({
        ...options,
        entities: [partial],
      }).initialize()
      try {
        const diff = (await client.driver.createSchemaBuilder().log()).upQueries
          .filter(x => x.query.includes('prototype_native_json'))
          .map(x => x.query)
        const roundTrip = await client.transaction(async manager => {
          await manager.getRepository('NativeProbe').insert({ id: 8 })
          await manager.query(
            'UPDATE dbo.prototype_native_json SET doc=CAST(@0 AS json) WHERE id=@1',
            ['["first","second"]', 8],
          )
          return manager
            .getRepository('NativeProbe')
            .createQueryBuilder('p')
            .select('p.id', 'id')
            .addSelect('CONVERT(nvarchar(max),p.doc)', 'doc')
            .where('p.id = :id', { id: 8 })
            .getRawOne()
        })
        return {
          roundTrip,
          schemaDiff: diff,
          mappedColumns: client
            .getMetadata('NativeProbe')
            .columns.map(c => c.databaseName),
        }
      } finally {
        await client.destroy()
      }
    },
  )
  await probe('SQL null and empty documents', () =>
    q(
      "INSERT dbo.prototype_native_json VALUES (3,NULL),(4,N'[]'),(5,N'{}'); SELECT id, doc FROM dbo.prototype_native_json WHERE id BETWEEN 3 AND 5 ORDER BY id",
    ),
  )
  for (const sample of ['null', '7', '"string"', '[invalid'])
    await probe('reject ' + sample, () =>
      q('SELECT CAST(@0 AS json) AS doc', [sample]),
    )
  await probe('direct comparison', () =>
    q('SELECT id FROM dbo.prototype_native_json WHERE doc = CAST(@0 AS json)', [
      source,
    ]),
  )
  await probe('direct HASHBYTES', () =>
    q(
      "SELECT CONVERT(varchar(64), HASHBYTES('SHA2_256',doc),2) AS digest FROM dbo.prototype_native_json WHERE id=2",
    ),
  )
  await probe('stored bytes, projected bytes and digest', async () => {
    const [row] = await q(
      "SELECT DATALENGTH(doc) AS stored, DATALENGTH(CONVERT(nvarchar(max),doc)) AS projected, CONVERT(varchar(64),HASHBYTES('SHA2_256',CONVERT(nvarchar(max),doc)),2) AS digest FROM dbo.prototype_native_json WHERE id=2",
    )
    return {
      ...row,
      sourceUtf16: Buffer.byteLength(source, 'utf16le'),
      sourceDigest: createHash('sha256')
        .update(source, 'utf16le')
        .digest('hex')
        .toUpperCase(),
    }
  })
  await probe('review digest stable until content changes', async () => {
    const digest = async () =>
      (
        await q(
          "SELECT CONVERT(varchar(64), HASHBYTES('SHA2_256',CAST(doc AS nvarchar(max))),2) AS digest FROM dbo.prototype_native_json WHERE id=2",
        )
      )[0].digest
    const initial = await digest()
    const unchanged = initial === (await digest())
    await q("UPDATE dbo.prototype_native_json SET doc=N'{}' WHERE id=2")
    return { unchanged, changeDetected: initial !== (await digest()) }
  })
  for (const [name, limit] of [
    ['reasoning', 200],
    ['rule IDs', 1024],
    ['forensic evidence', 4096],
    ['attempt', 32768],
  ]) {
    const make = n => '["' + 'å'.repeat(n - 4) + '"]'
    await probe(name + ' UTF-16 code-unit limit', async () => {
      const cases = []
      for (const value of [
        make(limit),
        make(limit + 1),
        '[' + ' ' + make(limit).slice(1),
      ]) {
        const [r] = await q(
          'SELECT DATALENGTH(CAST(@0 AS nvarchar(max))) AS submitted, DATALENGTH(CAST(CAST(@0 AS json) AS nvarchar(max))) AS projected, DATALENGTH(CAST(@0 AS json)) AS stored',
          [value],
        )
        cases.push({
          ...r,
          submittedOK: r.submitted <= 2 * limit,
          projectedOK: r.projected <= 2 * limit,
        })
      }
      return cases
    })
  }
  await probe('case-sensitive keys, duplicates, null and array order', () =>
    q(`
    DECLARE @doc json = N'{"A":1,"a":2,"a":3,"list":[true,null,"å😀"]}';
    SELECT CONVERT(nvarchar(max),@doc) AS projected, JSON_VALUE(@doc,'$.A') AS upperValue,
      JSON_VALUE(@doc,'$.a') AS lowerValue, JSON_PATH_EXISTS(@doc,'$.missing') AS hasMissing,
      (SELECT [key],value,type FROM OPENJSON(@doc,'$.list') ORDER BY [key] FOR JSON PATH, INCLUDE_NULL_VALUES) AS arrayEntries`),
  )
  await probe('text and native path lookup under the install collation', () =>
    q(`
    DECLARE @text nvarchar(max)=N'{"Mode":"upper","mode":"lower"}';
    DECLARE @doc json=CAST(@text AS json);
    SELECT JSON_VALUE(@text,'$.mode') AS textLower, JSON_VALUE(@doc,'$.mode') AS nativeLower,
      JSON_VALUE(@text,'$.MODE') AS textMissing, JSON_VALUE(@doc,'$.MODE') AS nativeMissing`),
  )
  await probe('defaults and omitted nullable column', () =>
    q(`
    DECLARE @t TABLE (id int, optional json NULL, required json NOT NULL DEFAULT (N'{}'));
    INSERT @t (id) VALUES (1); SELECT * FROM @t`),
  )
  await probe(
    'compact input at the attempt limit expands beyond a projected-text check',
    async () => {
      const input = JSON.stringify({ n: 1e21, pad: '' })
      const value = JSON.stringify({
        n: 1e21,
        pad: 'a'.repeat(32768 - input.length),
      })
      return q(
        'SELECT DATALENGTH(CAST(@0 AS nvarchar(max))) AS submitted, DATALENGTH(CONVERT(nvarchar(max),CAST(@0 AS json))) AS projected',
        [value],
      )
    },
  )
  await probe('agreement snapshot from FOR JSON PATH', async () => {
    const [snapshot] = await q(`DECLARE @snapshot nvarchar(max) = (
      SELECT 1 AS id, N'A/B' AS motivation, 0 AS isReviewRequested FOR JSON PATH
    ); SELECT @snapshot AS source, CAST(CAST(@snapshot AS json) AS nvarchar(max)) AS projected`)
    return { ...snapshot, exact: snapshot.source === snapshot.projected }
  })
  for (const n of [1e-11, 1e-15, 1e29, 1e100, 1.2345678901234567]) {
    await probe('numeric fidelity ' + n, async () => {
      const input = JSON.stringify({ value: n })
      const [{ output }] = await q(
        'SELECT CONVERT(nvarchar(max),CAST(@0 AS json)) AS output',
        [input],
      )
      return { input, output, valuePreserved: JSON.parse(output).value === n }
    })
  }
  await probe('JSON.stringify output and application hashes', async () => {
    const examples = [
      { decimal: 1e-7, big: 1e21, escaped: 'line\n\t"\\', unicode: 'å😀' },
      { tag: 'a/b' },
      { value: -0 },
      ['second', 'first'],
    ]
    const sha = s => createHash('sha256').update(s).digest('hex')
    return Promise.all(
      examples.map(async obj => {
        const input = JSON.stringify(obj)
        const [{ output }] = await q(
          'SELECT CONVERT(nvarchar(max),CAST(@0 AS json)) AS output',
          [input],
        )
        return {
          input,
          output,
          unchangedDigest: sha(input) === sha(output),
          parsedEqual: JSON.stringify(JSON.parse(output)) === input,
        }
      }),
    )
  })
} finally {
  await runner.query('DROP TABLE IF EXISTS dbo.prototype_native_json')
  await runner.release()
  await db.destroy()
}
