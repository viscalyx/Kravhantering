import { execFile } from 'node:child_process'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { inspectKongCandidate } from '../../containers/kong/candidate-image.mjs'

vi.mock('node:child_process', () => ({ execFile: vi.fn() }))

const repository = 'docker.io/kong/kong-gateway'
const manifestDigest = `sha256:${'a'.repeat(64)}`
const imageId = `sha256:${'b'.repeat(64)}`
const candidate = `${repository}:candidate@${manifestDigest}`

function mockManifest(manifest) {
  vi.mocked(execFile).mockImplementationOnce((_program, _args, callback) => {
    callback(null, { stdout: JSON.stringify(manifest) })
  })
}

afterEach(() => vi.resetAllMocks())

describe('Kong candidate image', () => {
  it('reads the config identity for the requested platform manifest', async () => {
    mockManifest({ schemaVersion: 2, config: { digest: imageId } })

    await expect(inspectKongCandidate(candidate)).resolves.toEqual({
      image: repository,
      imageId,
      manifestDigest,
    })
    expect(execFile).toHaveBeenCalledWith(
      'docker',
      ['buildx', 'imagetools', 'inspect', '--raw', candidate],
      expect.any(Function),
    )
  })

  it('rejects a tag without a digest before querying the registry', async () => {
    await expect(inspectKongCandidate(`${repository}:latest`)).rejects.toThrow(
      'pinned by SHA-256 digest',
    )
    expect(execFile).not.toHaveBeenCalled()
  })

  it.each([
    { schemaVersion: 2, manifests: [] },
    { schemaVersion: 2, config: { digest: 'unknown' } },
    { schemaVersion: 1, config: { digest: imageId } },
  ])(
    'rejects a manifest without the expected config identity',
    async manifest => {
      mockManifest(manifest)
      await expect(inspectKongCandidate(candidate)).rejects.toThrow(
        'platform manifest digest',
      )
    },
  )
})
