import { execFile, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import {
  inspectKongCandidate,
  kongCandidatePlatform,
} from '../kong/candidate-image.mjs'

const execFileAsync = promisify(execFile)
const composeFile = fileURLToPath(new URL('compose.yml', import.meta.url))
const lifecycle = fileURLToPath(new URL('lifecycle.sh', import.meta.url))

async function main() {
  const [candidate, ...extra] = process.argv.slice(2)
  if (!candidate || extra.length > 0) {
    throw new Error('Pass one digest-pinned Kong image reference.')
  }
  const identity = await inspectKongCandidate(candidate)
  const project = `hsa-kong-candidate-${randomUUID()}`
  const env = {
    ...process.env,
    COMPOSE_PROJECT_NAME: project,
    HSA_MTLS_HELPER_TAG: project,
    HSA_MTLS_KONG_IMAGE: candidate,
    HSA_MTLS_KONG_PLATFORM: kongCandidatePlatform,
    HSA_MTLS_LIFETIME: 'ephemeral',
  }
  const compose = ['compose', '-f', composeFile]
  const { stdout } = await execFileAsync(
    'docker',
    [...compose, 'config', '--images'],
    { env },
  )
  const helperImages = [
    ...new Set(
      stdout.split(/\s+/u).filter(image => image.endsWith(`:${project}`)),
    ),
  ]
  console.log(`Testing ${candidate} (${identity.imageId}) in ${project}.`)
  const child = spawn(lifecycle, ['ensure'], { env, stdio: 'inherit' })
  const forwardInterrupt = () => child.kill('SIGINT')
  const forwardTermination = () => child.kill('SIGTERM')
  process.on('SIGINT', forwardInterrupt)
  process.on('SIGTERM', forwardTermination)
  try {
    await new Promise((resolve, reject) => {
      child.once('error', reject)
      child.once('exit', (code, signal) => {
        if (code === 0) resolve()
        else
          reject(new Error(`HSA topology probe exited with ${signal ?? code}.`))
      })
    })
  } finally {
    try {
      await execFileAsync(
        'docker',
        [...compose, '--profile', '*', 'down', '--volumes', '--remove-orphans'],
        { env },
      )
    } finally {
      // A failed build can leave only some of the run's helper tags.
      await Promise.all(
        helperImages.map(async image => {
          const { stdout } = await execFileAsync('docker', [
            'image',
            'ls',
            '--quiet',
            image,
          ])
          if (stdout.trim()) {
            await execFileAsync('docker', ['image', 'rm', image])
          }
        }),
      )
      process.off('SIGINT', forwardInterrupt)
      process.off('SIGTERM', forwardTermination)
    }
  }
}

main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
