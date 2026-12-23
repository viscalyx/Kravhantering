import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { readHsaIntegrationVendorLocks } from '../containers/generate-hsa-integration-support-lock.mjs'
import { readVendorLocks } from '../containers/generate-stack-lock.mjs'

const roots = []
afterEach(() => {
  for (const root of roots.splice(0))
    fs.rmSync(root, { recursive: true, force: true })
})

function fixture(name) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vendor-patch-'))
  roots.push(root)
  const layout = path.join(root, 'candidate')
  const blobs = path.join(layout, 'blobs/sha256')
  const archive = path.join(root, 'candidate.tar')
  const metadata = path.join(root, 'build.json')
  const vendorPatches = path.join(root, 'vendor-patches')
  const patch = path.join(vendorPatches, name)
  fs.mkdirSync(blobs, { recursive: true })
  function blob(body) {
    const data = JSON.stringify(body)
    const hash = createHash('sha256').update(data).digest('hex')
    fs.writeFileSync(path.join(blobs, hash), data)
    return { digest: `sha256:${hash}` }
  }
  const config = blob({ architecture: 'amd64' })
  const base = blob('upstream')
  const layer = blob('update')
  const manifest = blob({ config, layers: [base, layer] })
  execFileSync('tar', ['-C', layout, '-cf', archive, 'blobs'])
  fs.writeFileSync(
    metadata,
    JSON.stringify({
      'containerimage.digest': manifest.digest,
      'containerimage.config.digest': config.digest,
    }),
  )
  execFileSync('scripts/containers/stage-vendor-patch.sh', [
    name,
    archive,
    metadata,
    vendorPatches,
  ])
  return { root, patch, vendorPatches, base, config, layer, manifest }
}

describe('vendor package layers', () => {
  it.each([
    ['nginx', readVendorLocks, 'container-stack.lock.json'],
    [
      'kong',
      readHsaIntegrationVendorLocks,
      'container-hsa-integration-support.lock.json',
    ],
  ])(
    'ships only the %s update and reconstructs the locked archive',
    (name, read, file) => {
      const { root, patch, vendorPatches, base, config, layer, manifest } =
        fixture(name)
      const upstream = read()
      const services = read({ vendorPatches })
      const original = upstream.find(entry => entry.name === name)
      const actual = services.find(entry => entry.name === name)
      expect(actual).toMatchObject({
        imageId: config.digest,
        manifestDigest: manifest.digest,
        source: `docker://${original.image}@${original.manifestDigest}`,
      })
      expect(services.filter(entry => entry.name !== name)).toEqual(
        upstream.filter(entry => entry.name !== name),
      )
      expect(fs.readdirSync(path.join(patch, 'blobs/sha256')).sort()).toEqual(
        [config, manifest, layer].map(row => row.digest.slice(7)).sort(),
      )

      fs.writeFileSync(path.join(root, file), JSON.stringify({ services }))
      fs.mkdirSync(path.join(root, 'bin'))
      const helper = path.join(root, 'bin/prepare')
      fs.copyFileSync(
        'containers/production/bin/kravhantering-prepare-vendor.sh',
        helper,
      )
      // Simulate the two transports. The helper joins the layers and validates
      // the locked identities before the final copy.
      fs.writeFileSync(
        path.join(root, 'bin/skopeo'),
        `#!/usr/bin/env bash
set -eu
if [[ "$1" == --override-os ]]; then
  test "$6" = "${actual.source}"
  dir="\${7#oci:}"
  mkdir -p "$dir/blobs/sha256"
  cp "$ROOT/candidate/blobs/sha256/${base.digest.slice(7)}" "$dir/blobs/sha256/"
  touch "$dir/oci-layout"
else
  test "$2" = --preserve-digests
  dir="\${3#oci:}"
  test "$4" = "oci:$dir/result:${actual.image}:${actual.tag}"
  mkdir "$dir/result"
  cp -r "$dir"/{blobs,index.json,oci-layout} "$dir/result"
fi
`,
        { mode: 0o755 },
      )
      const archive = path.join(root, 'result.tar')
      const run = () =>
        execFileSync(helper, [name, archive], {
          env: {
            ...process.env,
            ROOT: root,
            PATH: `${root}/bin:${process.env.PATH}`,
          },
          stdio: 'pipe',
        })
      run()
      expect(
        execFileSync('tar', ['-tf', archive], { encoding: 'utf8' }),
      ).toContain(base.digest.slice(7))
      fs.writeFileSync(
        path.join(patch, 'blobs/sha256', manifest.digest.slice(7)),
        'tampered',
      )
      expect(run).toThrow()
    },
  )

  it.each([
    'name',
    'role',
    'source',
    'image',
    'imageId',
    'tag',
    'manifestDigest',
  ])('refuses a patch with an invalid %s', field => {
    const { vendorPatches, patch } = fixture('nginx')
    const file = path.join(patch, 'image.lock.json')
    const record = JSON.parse(fs.readFileSync(file, 'utf8'))
    fs.writeFileSync(file, JSON.stringify({ ...record, [field]: 'wrong' }))
    expect(() => readVendorLocks({ vendorPatches })).toThrow(
      'Invalid nginx patch',
    )
  })
})
