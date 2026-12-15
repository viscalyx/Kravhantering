import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'

let root: string
let records: string
let support: string

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'azure-telemetry-network-'))
  const dns = path.join(root, 'networks', 'aardvark-dns')
  mkdirSync(dns, { recursive: true })
  records = path.join(dns, 'krav-otel')
  support = path.join(dns, 'krav-support')
  writeFileSync(records, 'old gateway\nold endpoint\n')
  writeFileSync(support, 'support gateway\n')
  writeFileSync(
    path.join(root, 'podman'),
    `#!/bin/sh
case "$1" in
  info) echo "$RUN_ROOT" ;;
  ps)
    case "$SCENARIO" in
      active) echo "live-container" ;;
      attach) echo "new endpoint" >> "$RECORDS" ;;
      unavailable) exit 125 ;;
    esac ;;
  *) exit 1 ;;
esac\n`,
    { mode: 0o755 },
  )
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

function prepare(scenario: string) {
  return spawnSync(
    'bash',
    ['scripts/azure-dev/templates/quadlet/krav-otel-prepare-network.sh'],
    {
      env: {
        ...process.env,
        PATH: `${root}:${process.env.PATH}`,
        RUN_ROOT: root,
        RECORDS: records,
        SCENARIO: scenario,
      },
    },
  ).status
}

it('starts an idle telemetry network with fresh DNS and preserves adjacent networks', () => {
  expect(prepare('idle')).toBe(0)
  expect(existsSync(records)).toBe(false)
  expect(prepare('idle')).toBe(0)
  expect(readFileSync(support, 'utf8')).toBe('support gateway\n')
})

it.each([
  ['active', 0, 'old gateway\nold endpoint\n'],
  ['attach', 0, 'old gateway\nold endpoint\nnew endpoint\n'],
  ['unavailable', 125, 'old gateway\nold endpoint\n'],
] as const)(
  'preserves DNS records when the engine reports %s',
  (scenario, status, contents) => {
    expect(prepare(scenario)).toBe(status)
    expect(readFileSync(records, 'utf8')).toBe(contents)
  },
)
