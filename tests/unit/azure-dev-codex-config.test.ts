import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir, userInfo } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const mergerPath = 'scripts/azure-dev/templates/merge-codex-config.py'
const managedConfigPath = 'scripts/azure-dev/templates/codex-config.toml'
const devcontainerConfigPath = '.devcontainer/codex-config.toml'
const azureWorktreePath = '/mnt/krav-azure-dev-data/.worktrees'
const containerToolsPath = '/var/tmp/krav-vscode/container-tools'
const temporaryDirectories: string[] = []
const disabledSystemSkillPaths = [
  '/home/vscode/.codex/skills/.system/plugin-creator/SKILL.md',
  '/home/vscode/.codex/skills/.system/review-agent/SKILL.md',
  '/home/vscode/.codex/skills/.system/skill-creator/SKILL.md',
  '/home/vscode/.codex/skills/.system/skill-installer/SKILL.md',
]
const disabledPluginNames = ['openai-templates', 'plugin-management']
const validateMergedConfigScript = `
import importlib.util
from pathlib import Path
import sys
import tomllib

spec = importlib.util.spec_from_file_location("merge_codex_config", sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
managed = module.load_managed_config(Path(sys.argv[2]).read_text(encoding="utf-8"))
module.validate_merged_config(sys.stdin.read(), managed)
`

function expectDisabledPlugins(content: string) {
  for (const pluginName of disabledPluginNames) {
    expect(content).toMatch(
      new RegExp(
        `\\[plugins\\.(?:"${pluginName}"|${pluginName})\\]\\nenabled = false`,
        'u',
      ),
    )
  }
}

function createTemporaryConfig(content: string) {
  const directory = mkdtempSync(join(tmpdir(), 'krav-codex-config-'))
  temporaryDirectories.push(directory)
  const configPath = join(directory, 'config.toml')
  writeFileSync(configPath, content)
  return configPath
}

function mergeConfig(configPath: string, sourceConfigPath = managedConfigPath) {
  execFileSync('python3', [mergerPath, sourceConfigPath, configPath])
  return readFileSync(configPath, 'utf8')
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

describe('Azure development Codex configuration', () => {
  it('routes Podman to the installing user socket while preserving personal environment values', () => {
    const configPath = createTemporaryConfig(`personality = "pragmatic"

[shell_environment_policy]
inherit = "all"

[shell_environment_policy.set]
PERSONAL_SETTING = "keep me"
EMPTY_SETTING = ""
CONTAINER_HOST = "unix:///old/podman.sock"
`)
    const merged = mergeConfig(configPath)
    const socket = `/run/user/${userInfo().uid}/podman/podman.sock`
    const config = JSON.parse(
      execFileSync(
        'python3',
        [
          '-c',
          'import json, sys, tomllib; print(json.dumps(tomllib.loads(sys.stdin.read())))',
        ],
        {
          input: merged,
          encoding: 'utf8',
        },
      ),
    )

    expect(config.shell_environment_policy).toEqual({
      inherit: 'all',
      set: {
        PERSONAL_SETTING: 'keep me',
        EMPTY_SETTING: '',
        CONTAINER_HOST: `unix://${socket}`,
        XDG_CACHE_HOME: `${containerToolsPath}/cache`,
        BUILDX_CONFIG: `${containerToolsPath}/buildx`,
        PLAYWRIGHT_BROWSERS_PATH: '/home/vscode/.cache/ms-playwright',
      },
    })
    expect(
      config.permissions['kravhantering-development'].network.unix_sockets,
    ).toEqual({ [socket]: 'allow' })
    expect(mergeConfig(configPath)).toBe(merged)
    expect(mergeConfig(configPath)).toBe(merged)
  })

  it('keeps explicitly configured cache and browser paths', () => {
    const configPath = createTemporaryConfig(`
[shell_environment_policy.set]
XDG_CACHE_HOME = "/tmp/custom-cache"
BUILDX_CONFIG = "/tmp/custom-buildx"
PLAYWRIGHT_BROWSERS_PATH = "/tmp/custom-browsers"
`)
    const merged = mergeConfig(configPath)
    expect(merged).toContain('"XDG_CACHE_HOME" = "/tmp/custom-cache"')
    expect(merged).toContain('"BUILDX_CONFIG" = "/tmp/custom-buildx"')
    expect(merged).toContain(
      '"PLAYWRIGHT_BROWSERS_PATH" = "/tmp/custom-browsers"',
    )
    expect(mergeConfig(configPath)).toBe(merged)
  })

  it('resolves the Podman socket for an account with a different UID', () => {
    const merged = execFileSync(
      'python3',
      [
        '-c',
        `
import importlib.util
from pathlib import Path
import sys
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("merger", sys.argv[1])
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
with patch.object(module.os, "getuid", return_value=2042):
    print(module.merge_config("", Path(sys.argv[2]).read_text()))
`,
        mergerPath,
        managedConfigPath,
      ],
      { encoding: 'utf8' },
    )

    expect(merged).toContain(
      '"CONTAINER_HOST" = "unix:///run/user/2042/podman/podman.sock"',
    )
    expect(merged).toContain('"/run/user/2042/podman/podman.sock" = "allow"')
  })

  it.each([
    {
      from: '"CONTAINER_HOST" = "unix://',
      to: '"CONTAINER_HOST" = "wrong://',
      error: 'merged shell environment is incorrect for CONTAINER_HOST',
    },
    {
      from: `"/run/user/${userInfo().uid}/podman/podman.sock" = "allow"`,
      to: `"/run/user/${userInfo().uid}/podman/podman.sock" = "deny"`,
      error: 'merged network permissions are incorrect',
    },
  ])(
    'rejects incorrect Podman configuration: $error',
    ({ from, to, error }) => {
      const configPath = createTemporaryConfig('')
      const merged = mergeConfig(configPath).replace(from, to)
      const result = spawnSync(
        'python3',
        ['-c', validateMergedConfigScript, mergerPath, managedConfigPath],
        { encoding: 'utf8', input: merged },
      )

      expect(result.status).toBe(1)
      expect(result.stderr).toContain(error)
    },
  )

  it.each([
    {
      source: managedConfigPath,
      extraGrants: {
        [azureWorktreePath]: 'write',
        [containerToolsPath]: 'write',
      },
    },
    { source: devcontainerConfigPath, extraGrants: {} },
  ])(
    'preserves the scoped filesystem grants from $source',
    ({ source, extraGrants }) => {
      const configPath = createTemporaryConfig('personality = "pragmatic"\n')
      const merged = mergeConfig(configPath, source)
      const filesystem = JSON.parse(
        execFileSync(
          'python3',
          [
            '-c',
            `import json, sys, tomllib
config = tomllib.loads(sys.stdin.read())
print(json.dumps(config['permissions'][config['default_permissions']]['filesystem']))`,
          ],
          { input: merged, encoding: 'utf8' },
        ),
      )

      expect(filesystem).toEqual({
        '~/.codex/skills': 'write',
        ':workspace_roots': { '.codex': 'write', '.git': 'write' },
        ...extraGrants,
      })
      expect(mergeConfig(configPath, source)).toBe(merged)
    },
  )

  it('rejects a merged configuration that drops the worktree grant', () => {
    const configPath = createTemporaryConfig('')
    const merged = mergeConfig(configPath).replace(
      `"${azureWorktreePath}" = "write"\n`,
      '',
    )
    const validation = spawnSync(
      'python3',
      ['-c', validateMergedConfigScript, mergerPath, managedConfigPath],
      { encoding: 'utf8', input: merged },
    )

    expect(validation.status).toBe(1)
    expect(validation.stderr).toContain(
      'merged filesystem permissions are incorrect',
    )
  })

  it('rejects a managed worktree root without write access', () => {
    const source = createTemporaryConfig(
      readFileSync(managedConfigPath, 'utf8').replace(
        `"${azureWorktreePath}" = "write"`,
        `"${azureWorktreePath}" = "read"`,
      ),
    )
    const configPath = createTemporaryConfig('personality = "pragmatic"\n')
    const result = spawnSync('python3', [mergerPath, source, configPath], {
      encoding: 'utf8',
    })

    expect(result.status).toBe(1)
    expect(result.stderr).toContain(
      `permission ${azureWorktreePath} access must be write`,
    )
    expect(readFileSync(configPath, 'utf8')).toBe('personality = "pragmatic"\n')
  })

  it('merges the managed profile without replacing existing user settings', () => {
    const configPath = createTemporaryConfig(`personality = "pragmatic"
model = "gpt-existing"

[mcp_servers.example]
command = "example"

[plugins.openai-templates]
enabled = true

[projects."/workspace"]
trust_level = "untrusted"
`)

    const firstMerge = mergeConfig(configPath)

    expect(firstMerge).toContain('personality = "pragmatic"')
    expect(firstMerge).toContain('model = "gpt-existing"')
    expect(firstMerge).toContain('[mcp_servers.example]')
    expect(firstMerge).toContain(
      'default_permissions = "kravhantering-development"',
    )
    expect(firstMerge).toContain('[permissions.kravhantering-development]')
    expect(firstMerge).toContain(
      '[permissions.kravhantering-development.filesystem]',
    )
    expect(firstMerge).toContain('"~/.codex/skills" = "write"')
    expect(firstMerge).toContain(
      '[permissions.kravhantering-development.filesystem.":workspace_roots"]',
    )
    expect(firstMerge).toContain('".codex" = "write"')
    expect(firstMerge).toContain('".git" = "write"')
    expect(firstMerge).toContain('allow_local_binding = true')
    expect(firstMerge).toContain('"127.0.0.1" = "allow"')
    expect(firstMerge.match(/\[projects\."\/workspace"\]/g)).toHaveLength(1)
    expect(firstMerge).toContain('trust_level = "trusted"')
    expectDisabledPlugins(firstMerge)
    expect(firstMerge).not.toContain('/plugins/cache/')
    expect(firstMerge.match(/\[\[skills\.config\]\]/g)).toHaveLength(4)
    for (const path of disabledSystemSkillPaths) {
      expect(firstMerge).toContain(`path = "${path}"`)
    }

    expect(mergeConfig(configPath)).toBe(firstMerge)
  })

  it('merges named skills for devcontainers while preserving unmanaged skills', () => {
    const configPath = createTemporaryConfig(`personality = "pragmatic"

[[skills.config]]
name = "plugin-creator"
enabled = true

[[skills.config]]
name = "personal-skill"
enabled = true
`)

    const merged = mergeConfig(configPath, devcontainerConfigPath)

    expectDisabledPlugins(merged)
    expect(merged).not.toContain('/plugins/cache/')
    expect(merged.split('name = "plugin-creator"')).toHaveLength(2)
    expect(merged).toContain('name = "plugin-creator"\nenabled = false')
    expect(merged).toContain('name = "personal-skill"\nenabled = true')
    expect(mergeConfig(configPath, devcontainerConfigPath)).toBe(merged)
  })

  it('migrates a previously copied devcontainer profile', () => {
    const configPath = createTemporaryConfig(`approval_policy = "never"
default_permissions = "kravhantering-devcontainer"

[projects."/workspace"]
trust_level = "trusted"

[permissions.kravhantering-devcontainer]
description = "Old profile"
extends = ":workspace"

[permissions.kravhantering-devcontainer.network]
enabled = true

[mcp_servers.example]
command = "example"
`)

    const merged = mergeConfig(configPath)

    expect(merged).not.toContain('kravhantering-devcontainer')
    expect(merged).toContain(
      'default_permissions = "kravhantering-development"',
    )
    expect(merged).toContain('[mcp_servers.example]')
  })

  it('replaces an enabled managed skill without changing unmanaged skills', () => {
    const managedSkillPath = disabledSystemSkillPaths[0]
    const unmanagedSkillPath = '/home/vscode/.codex/skills/example/SKILL.md'
    const configPath = createTemporaryConfig(`[plugins.openai-templates]
enabled = true

[[skills.config]]
path = "${managedSkillPath}"
enabled = true

[[skills.config]]
path = "${unmanagedSkillPath}"
enabled = true
`)

    const merged = mergeConfig(configPath)

    expect(merged.split(`path = "${managedSkillPath}"`)).toHaveLength(2)
    expect(merged).toContain(`path = "${managedSkillPath}"\nenabled = false`)
    expect(merged).toContain(`path = "${unmanagedSkillPath}"\nenabled = true`)
  })

  it('rejects duplicate managed skill paths during post-merge validation', () => {
    const configPath = createTemporaryConfig('personality = "pragmatic"\n')
    const managedSkillPath = disabledSystemSkillPaths[0]
    const duplicateConfig = `${mergeConfig(configPath)}
[[skills.config]]
path = "${managedSkillPath}"
enabled = true
`

    const validation = spawnSync(
      'python3',
      ['-c', validateMergedConfigScript, mergerPath, managedConfigPath],
      { encoding: 'utf8', input: duplicateConfig },
    )

    expect(validation.status).toBe(1)
    expect(validation.stderr).toContain(
      `merged disabled skill configuration is incorrect for path: ${managedSkillPath}`,
    )
  })
})
