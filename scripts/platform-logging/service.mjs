import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import { createPlatformLoggingServer } from './http.mjs'
import {
  journalArguments,
  journalMappings,
  parseJournalRecord,
  validateLoggingConfig,
} from './journal.mjs'
import { createPlatformLogStore } from './store.mjs'

export { createPlatformLoggingServer }

async function followJournal(store, config) {
  const mappings = journalMappings(config)
  const cursor = await store.cursor()
  const args = journalArguments(mappings, cursor)
  const journal = spawn('journalctl', args, {
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  let spawnFailure
  journal.on('error', error => {
    spawnFailure = error
  })
  const stop = () => journal.kill()
  process.once('SIGTERM', stop)
  process.once('SIGINT', stop)
  try {
    const reader = createInterface({
      input: journal.stdout,
      crlfDelay: Infinity,
    })
    for await (const line of reader) {
      const record = parseJournalRecord(line, mappings)
      if (record) {
        await store.ingest(
          record.source,
          record.message,
          record.receivedAt,
          record.cursor,
        )
      }
    }
    if (spawnFailure) throw spawnFailure
    throw new Error('Platform journal collection stopped')
  } finally {
    process.off('SIGTERM', stop)
    process.off('SIGINT', stop)
    journal.kill()
  }
}

async function main(configPath) {
  const config = JSON.parse(await readFile(configPath, 'utf8'))
  const { bind, port } = validateLoggingConfig(config)
  const store = await createPlatformLogStore(config.directory, config)
  await store.prune()
  const server = createPlatformLoggingServer(store, process.env)
  const pruneTimer = setInterval(() => {
    store.prune().catch(() => console.error('Platform log retention failed'))
  }, 60_000).unref()
  server.listen(port, bind)
  try {
    await followJournal(store, config)
  } finally {
    server.close()
    clearInterval(pruneTimer)
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main(process.argv[2]).catch(() => {
    console.error(
      'Platform logging service stopped. Check configuration, storage and journal access.',
    )
    process.exitCode = 1
  })
}
