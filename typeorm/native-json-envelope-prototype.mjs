/** Disposable CU11 experiment. Run on the isolated database created by the runner. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import { DataSource } from 'typeorm'

const e = process.env
assert.equal(e.DB_NAME, 'cleanup_compat_prototype_native_json')
assert.equal(e.DB_HOST, '127.0.0.1')
assert(Number(e.DB_PORT) > 1024 && Number(e.DB_PORT) !== 1433)
const db = await new DataSource({
  type: 'mssql',
  host: e.DB_HOST,
  port: Number(e.DB_PORT),
  database: e.DB_NAME,
  username: e.DB_MIGRATION_USER,
  password: e.DB_MIGRATION_PASSWORD,
  synchronize: false,
  options: { trustServerCertificate: true, encrypt: true },
}).initialize()
const table = 'dbo.prototype_source_envelopes'
const decoded = "JSON_VALUE(envelope, '$.source' RETURNING nvarchar(max))"
const digest = (s, encoding) =>
  s === null ? null : createHash('sha256').update(s, encoding).digest('hex')
const q = (sql, args) => db.query(sql, args)
let created = false
try {
  await q(`CREATE TABLE ${table} (id int PRIMARY KEY, original nvarchar(max), direct_doc json, envelope json,
    CHECK (envelope IS NULL OR (${decoded} IS NOT NULL AND ISJSON(${decoded})=1)))`)
  created = true
  const [{ snapshot }] = await q(
    "SELECT (SELECT 7 AS id, N'A/B' AS motivation, 0 AS isReviewRequested FOR JSON PATH) AS snapshot",
  )
  const cases = [
    ['SQL NULL', null],
    ['empty array', '[]'],
    ['empty object', '{}'],
    ['numeric edge cases', '{ "values": [1e-11, 1e29, 1.20] }'],
    ['SQL-generated agreement', snapshot],
    [
      'escapes and duplicate keys',
      String.raw`{ "a":"\u0061", "a":"Räka😀", "b":"line\n\t\/" }`,
    ],
    ['65,536-byte attempt', JSON.stringify({ p: 'å'.repeat(32760) })],
    ['65,538-byte attempt', JSON.stringify({ p: 'å'.repeat(32761) })],
  ]
  for (const [id, [label, source]] of cases.entries()) {
    const bound = source === null ? null : JSON.stringify({ source })
    await q(`INSERT ${table}(id,envelope) VALUES (@0,CAST(@1 AS json))`, [
      id,
      bound,
    ])
    const [r] = await q(
      `SELECT envelope, ${decoded} AS exact, DATALENGTH(${decoded}) AS bytes,
      DATALENGTH(envelope) AS nativeBytes, LOWER(CONVERT(char(64),HASHBYTES('SHA2_256',${decoded}),2)) AS hash
      FROM ${table} WHERE id=@0`,
      [id],
    )
    const viaJs = r.envelope === null ? null : JSON.parse(r.envelope).source
    assert.equal(viaJs, source)
    assert.equal(r.exact, source)
    assert.equal(r.hash, digest(source, 'utf16le'))
    assert.equal(digest(r.exact, 'utf8'), digest(source, 'utf8'))
    console.log(
      JSON.stringify({
        label,
        sourceBytes:
          source === null ? null : Buffer.byteLength(source, 'utf16le'),
        decodedBytes: r.bytes,
        nativeBytes: r.nativeBytes,
        exactSql: true,
        exactJs: true,
        hashesEqual: true,
      }),
    )
  }
  const [path] =
    await q(`SELECT JSON_VALUE(envelope,'$.values[0]') AS directPath,
    JSON_VALUE(${decoded},'$.values[0]') AS decodedPath, JSON_VALUE(${decoded},'$.values[1]') AS large FROM ${table} WHERE id=3`)
  assert.deepEqual(path, {
    directPath: null,
    decodedPath: '1e-11',
    large: '1e29',
  })
  console.log(JSON.stringify({ label: 'document paths', ...path }))
  for (const bad of [
    {},
    { source: 23 },
    { source: {} },
    { source: 'broken' },
    { source: 'true' },
    { source: null },
  ]) {
    await assert.rejects(
      q(`INSERT ${table}(id,envelope) VALUES (99999,CAST(@0 AS json))`, [
        JSON.stringify(bad),
      ]),
      { number: 547 },
    )
  }
  const [seed] = await q(
    `DECLARE @src nvarchar(max)=@0;
    INSERT ${table}(id,envelope) SELECT 50,(SELECT @src AS source FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
    SELECT ${decoded} AS recovered FROM ${table} WHERE id=50`,
    [snapshot],
  )
  assert.equal(seed.recovered, snapshot)
  console.log(
    JSON.stringify({
      label: 'SQL seed envelope and malformed inner documents',
      seedExact: true,
      rejectedInvalidForms: 6,
    }),
  )
  const checkLimit = source =>
    q(
      `DECLARE @bounded TABLE (envelope json NOT NULL CHECK(DATALENGTH(${decoded}) <= 65536));
    INSERT @bounded VALUES(CAST(@0 AS json)); SELECT DATALENGTH(${decoded}) AS bytes FROM @bounded`,
      [JSON.stringify({ source })],
    )
  const boundary = JSON.stringify({ p: 'å'.repeat(32760) })
  assert.equal(Number((await checkLimit(boundary))[0].bytes), 65536)
  await assert.rejects(checkLimit(' ' + boundary), { number: 547 })
  console.log(
    JSON.stringify({
      label: 'decoded SQL byte cap',
      acceptedBytes: 65536,
      rejectedBytes: 65538,
    }),
  )
  const measured = {
    text: { col: 'original', write: '@1', read: 'original' },
    native: {
      col: 'direct_doc',
      write: 'CAST(@1 AS json)',
      read: 'direct_doc',
    },
    envelope: { col: 'envelope', write: 'CAST(@1 AS json)', read: decoded },
  }
  await q(`INSERT ${table}(id) VALUES (100),(101),(102)`)
  for (const [fixture, makeDocument] of [
    [
      'audit',
      i => ({ policyId: 7, deleteCount: 3 + (i % 2), description: 'Räka' }),
    ],
    ['8 KiB text', i => ({ p: 'å'.repeat(4087) + (i % 2 ? 'A' : 'B') })],
  ]) {
    const modes = Object.keys(measured)
    const timing = Object.fromEntries(
      modes.map(m => [m, { write: [], read: [] }]),
    )
    for (let i = 0; i < 110; i++) {
      const document = makeDocument(i)
      for (const mode of modes.slice(i % 3).concat(modes.slice(0, i % 3))) {
        const { col, write, read } = measured[mode]
        const rowId = 100 + modes.indexOf(mode)
        const start = performance.now()
        const source = JSON.stringify(document)
        const input = mode === 'envelope' ? JSON.stringify({ source }) : source
        await q(`UPDATE ${table} SET ${col}=${write} WHERE id=@0`, [
          rowId,
          input,
        ])
        const written = performance.now()
        const [r] = await q(
          `SELECT ${read} AS output FROM ${table} WHERE id=@0`,
          [rowId],
        )
        const parsed = JSON.parse(r.output)
        const end = performance.now()
        assert.deepEqual(parsed, document)
        if (i >= 10) {
          timing[mode].write.push(written - start)
          timing[mode].read.push(end - written)
        }
      }
    }
    for (const mode of modes) {
      const summary = {}
      for (const [op, values] of Object.entries(timing[mode])) {
        values.sort((a, b) => a - b)
        summary[op] = Object.fromEntries(
          [50, 95].map(p => [
            'p' + p,
            Number(values[Math.ceil((values.length * p) / 100) - 1].toFixed(3)),
          ]),
        )
      }
      const [{ bytes }] = await q(
        `SELECT DATALENGTH(${measured[mode].col}) AS bytes FROM ${table} WHERE id=@0`,
        [100 + modes.indexOf(mode)],
      )
      console.log(
        JSON.stringify({
          label: 'application elapsed milliseconds',
          fixture,
          mode,
          samples: 100,
          ...summary,
          storedValueBytes: Number(bytes),
        }),
      )
    }
  }
} finally {
  try {
    if (created) await q(`DROP TABLE ${table}`)
  } finally {
    await db.destroy()
  }
}
