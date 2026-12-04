import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const digest = char => `sha256:${char.repeat(64)}`
const vendor = name => ({
  name,
  image: `registry.example/${name}`,
  tag: 'reviewed',
  manifestDigest: digest('a'),
  imageId: digest('b'),
})

function installSmoke(scope, { missingDigest = false, wrongId = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'smoke-images-'))
  try {
    fs.mkdirSync(path.join(root, 'current'))
    fs.writeFileSync(
      path.join(root, 'current/container-stack.lock.json'),
      JSON.stringify({
        schemaVersion: 2,
        services: [
          'app-runtime',
          'db-job',
          'nginx',
          'sqlserver',
          'keycloak',
        ].map(vendor),
      }),
    )
    fs.writeFileSync(
      path.join(root, 'current/container-hsa-integration-support.lock.json'),
      JSON.stringify({
        schemaVersion: 1,
        services: [{ ...vendor('kong'), manifestDigest: digest('d') }],
      }),
    )
    return spawnSync(
      'bash',
      ['-s', '--', path.resolve('scripts/containers/production-smoke.sh')],
      {
        input: String.raw`
          source "$1"
          SERVICE_HOME="$INSTALL_ROOT"
          prepare_service_user() { :; }
          install_archive() { :; }
          node() { :; }
          load_project_image() { :; }
          render_runtime_configuration() {
            printf '%s\n' "APP_RUNTIME_IMAGE_REF=$APP_RUNTIME_IMAGE_REF" \
              "DB_JOB_IMAGE_REF=$DB_JOB_IMAGE_REF" "NGINX_IMAGE_REF=$NGINX_IMAGE_REF" \
              "SQLSERVER_IMAGE_REF=$SQLSERVER_IMAGE_REF" \
              "KEYCLOAK_IMAGE_REF=$KEYCLOAK_IMAGE_REF" >"$CONFIG_ROOT/release.env"
          }
          assert_generated_quadlet_service() { :; }
          service_systemctl() {
            if [[ "$1" == start ]]; then
              if [[ "$SMOKE_SCOPE" == release ]]; then
                sed -n '/^Image=/p' \
                  "$SERVICE_HOME/.config/containers/systemd/kravhantering-ci-kong.container"
              fi
              printf 'start %s\n' "$2"
              exit 0
            fi
          }
          podman() {
            case "$1" in
              pull)
                printf '%s\n' "$*"
                [[ "$*" != *nginx*@* || "$MISSING_DIGEST" == false ]]
                ;;
              image)
                case "$5" in
                  '{{.Digest}}') printf '%s\n' "$LOCKED_DIGEST" ;;
                  '{{.Id}}')
                    case "$3" in
                      */nginx:reviewed|*/nginx*@*)
                        if [[ "$3" != *@* || "$WRONG_ID" == true ]]; then
                          printf '%s\n' "$MOVED_ID"
                        else
                          printf '%s\n' "$LOCKED_ID"
                        fi
                        ;;
                      *) printf '%s\n' "$LOCKED_ID" ;;
                    esac
                    ;;
                  *) return 1 ;;
                esac
                ;;
              *) return 1 ;;
            esac
          }
          export -f podman
          as_service() {
            case "$1" in
              */kravhantering-images.sh)
                shift
                bash containers/production/bin/kravhantering-images.sh "$@"
                ;;
              */kravhantering-quadlet.sh) : ;;
              *) "$@" ;;
            esac
          }
          for prefix in APP_RUNTIME DB_JOB DEMO_SEED HSA_DIRECTORY_MOCK \
            HSA_MTLS_PROVISIONER HSA_PERSON_LOOKUP_ADAPTER; do
            printf -v "$prefix"_IMAGE_REF 'localhost/%s:candidate' "$prefix"
            printf -v "$prefix"_IMAGE_ID '%s' "$LOCKED_ID"
          done
          printf '{"version":"1.0.0"}\n' >"$INSTALL_ROOT/current/DEPLOYMENT-MANIFEST.json"
          up fixture.tar.gz
        `,
        encoding: 'utf8',
        timeout: 10_000,
        env: {
          ...process.env,
          LOCKED_DIGEST: digest('a'),
          LOCKED_ID: digest('b'),
          MISSING_DIGEST: String(missingDigest),
          MOVED_ID: digest('c'),
          PRODUCTION_SMOKE_CONFIG_ROOT: root,
          PRODUCTION_SMOKE_EVIDENCE_DIR: root,
          PRODUCTION_SMOKE_INSTALL_ROOT: root,
          PRODUCTION_SMOKE_SCOPE: scope,
          WRONG_ID: String(wrongId),
          NGINX_IMAGE_REF: 'registry.example/nginx:reviewed',
          SQLSERVER_IMAGE_REF: 'registry.example/sqlserver:reviewed',
          KEYCLOAK_IMAGE_REF: 'registry.example/keycloak:reviewed',
          KONG_IMAGE_REF: 'registry.example/kong:reviewed',
        },
      },
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
}

describe('production smoke vendor images', () => {
  it.each(['core', 'release'])(
    'starts %s smoke with the locked images even when a vendor tag moved',
    scope => {
      const result = installSmoke(scope)
      expect(result.status, result.stderr).toBe(0)
      const services = ['nginx', 'sqlserver', 'keycloak']
      const pulls = services.map(
        name =>
          `pull --platform linux/amd64 registry.example/${name}:reviewed@${digest('a')}`,
      )
      expect(result.stdout).toContain(
        `Verified nginx (registry.example/nginx:reviewed@${digest('a')})`,
      )
      if (scope === 'release') {
        pulls.push(
          `pull --platform linux/amd64 registry.example/kong:reviewed@${digest('d')}`,
        )
        expect(result.stdout).toContain(
          `Image=registry.example/kong:reviewed@${digest('d')}`,
        )
      }
      expect(result.stdout.match(/^pull .*$/gm)?.sort()).toEqual(pulls.sort())
      expect(result.stdout).toContain('start kravhantering-sqlserver.service')
    },
  )

  it('fails an unavailable locked pull without retrying the tag or starting services', () => {
    const result = installSmoke('core', { missingDigest: true })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(
      `registry.example/nginx:reviewed@${digest('a')}`,
    )
    expect(result.stdout.match(/^pull .*nginx.*$/gm)).toEqual([
      `pull --platform linux/amd64 registry.example/nginx:reviewed@${digest('a')}`,
    ])
    expect(result.stdout).not.toContain('start ')
  })

  it('checks the loaded image ID before starting services', () => {
    const result = installSmoke('core', { wrongId: true })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(
      `nginx image ID ${digest('c')} does not match locked ${digest('b')}`,
    )
    expect(result.stdout).not.toContain('start ')
  })
})
