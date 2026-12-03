import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const digestPattern = 'sha256:[a-f0-9]{64}'
const digest = new RegExp(`^${digestPattern}$`, 'u')
const reference = new RegExp(
  `^(?<name>[a-z0-9][^\\s@]*)@(?<manifestDigest>${digestPattern})$`,
  'u',
)

export const kongCandidatePlatform = 'linux/amd64'

export async function inspectKongCandidate(candidate) {
  const match = reference.exec(candidate)
  if (!match) {
    throw new Error('Expected a Kong image reference pinned by SHA-256 digest.')
  }
  const { name, manifestDigest } = match.groups
  const { stdout } = await execFileAsync('docker', [
    'buildx',
    'imagetools',
    'inspect',
    '--raw',
    candidate,
  ])
  const manifest = JSON.parse(stdout)
  const imageId = manifest.config?.digest
  if (manifest.schemaVersion !== 2 || !digest.test(imageId)) {
    throw new Error('Expected a Kong platform manifest digest.')
  }
  return {
    image: name.replace(/:[^/]+$/u, ''),
    imageId,
    manifestDigest,
  }
}
