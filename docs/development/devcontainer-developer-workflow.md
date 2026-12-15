# Dev Container Developer Workflow

This document covers Dev Container-specific developer workflows that are too
detailed for `CONTRIBUTING.md`.

## Configurations

Use **Kravhantering Development** for normal work.

Use **Kravhantering Development (Elevated)** only when VS Code agent sandboxing
needs elevated container permissions such as `SYS_ADMIN` and
`seccomp=unconfined`. The elevated configuration lives at
[.devcontainer/elevated/devcontainer.json](../../.devcontainer/elevated/devcontainer.json).

Both profiles create missing environment files before Compose starts. The host
initialization script copies `.devcontainer/.env.example` to `.devcontainer/.env`,
then uses `.devcontainer/.env` to seed `.devcontainer/elevated/.env`. Existing
files are preserved.

When invoking Docker Compose directly, run the initialization script from the
repository root first:

```bash
sh .devcontainer/initialize-env.sh
```

When changing local database settings for the elevated profile, keep the two
files in sync. The services read the parent file, and Compose resolves variables
such as `MSSQL_SA_PASSWORD` from the elevated project directory.

## GitHub Token Forwarding

Both devcontainer profiles forward two GitHub tokens from the environment that
launches VS Code:

- `GH_TOKEN` supplies the classic personal access token used by the Codex
  GitHub MCP server.
- `COPILOT_GITHUB_TOKEN` supplies the fine-grained personal access token used
  by GitHub Copilot CLI. The token requires the account-level
  `Copilot Requests` permission.

GitHub Copilot CLI checks `COPILOT_GITHUB_TOKEN` before `GH_TOKEN`, so the
classic token is never selected for Copilot authentication when both variables
are available. See the
[Copilot CLI authentication guide](https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/authenticate-copilot-cli)
for token setup. Keep both values in the workstation's secure credential store;
do not put them in the repository, `.devcontainer/.env`, or a shell profile.

Processes running as `vscode` inside the container, including workspace tasks
and remote extensions, can read the forwarded values. Use only trusted
devcontainers, workspaces, tasks, and extensions, and use short-lived,
least-privilege tokens.

After adding or rotating either variable, rebuild or reopen the devcontainer so
the VS Code remote extension host and its child processes receive the current
values.

## Codex CLI

Both devcontainer profiles install the Codex CLI for the `vscode` user.
After changes to the container tooling, rebuild the devcontainer and verify
the installation inside it:

```bash
codex --version
codex app-server daemon version
```

Codex keeps configuration, authentication, sessions, skills, and plugins under
`/home/vscode/.codex`. On every creation or rebuild, both profiles merge
`.devcontainer/codex-config.toml` into `config.toml` with the trust and
permission settings required inside the devcontainer. The merge preserves
unrelated personal settings. Shared project defaults, including the model,
MCP servers, status line, and terminal title, live in `.codex/config.toml` and
apply in every trusted development environment.

Every container start runs `codex app-server daemon start` before the other
startup hooks. If the daemon cannot start, the startup command fails before
database setup. Check the Dev Containers startup log and retry the command
inside the container after correcting the cause.

## Claude Code

Creation and rebuilding also install the latest Claude Code release in
`~/.local/bin` for the `vscode` user. If you use it, run `claude` in the
container and sign in. Its sign-in, settings, and history stay in the
container's `/home/vscode/.claude`, including its `.claude.json`, because both
profiles set `CLAUDE_CONFIG_DIR` to that directory. The `claude-state` named
volume keeps it across rebuilds. The host's Claude Code files are not shared.

Shared project settings, including the status line, live in
`.claude/settings.json` and `.claude/statusline.sh`. Repository skills live in
`.agents/skills`; run the `sync-ai-skills` and `sync-ai-instructions` skills
to copy them and `.github/instructions` into the ignored `.claude/skills` and
`.claude/rules` folders that Claude Code reads.

### Permissions and Auto Mode

The project's `permissions.allow` list in `.claude/settings.json` allows
`Bash`, `Edit`, and `WebFetch`, so those tools run without prompts in Manual
and Accept edits mode. Auto mode, the starting permission mode for terminal
sessions since Claude Code v2.1.283, drops the blanket `Bash` rule and sends
shell commands to its classifier instead. The narrow rules in the same list,
such as `Bash(git *)`, `Bash(gh *)`, read-only commands like `Bash(grep *)`,
and `Bash(npm ci)`, stay in effect in auto mode and run without classifier
review, including `git push` and `gh api` calls. The project's `deny` rules
block force pushes and `gh repo delete` in every mode.

Auto mode can still deny a command with `Classifier unavailable` when the
classifier gives no verdict, or with a rule name such as `[PII Data Handling]`
when it reads files outside the working directory. Retry the first; for the
second, see [Review denials](https://code.claude.com/docs/en/auto-mode-config#review-denials).

#### Optional: Skip Permission Checks in the Container

You can start your Claude Code sessions in `bypassPermissions` mode instead.
Nothing prompts and no classifier runs, apart from a few built-in exceptions;
the project's `deny` rules still apply, and its `allow` rules have no effect.
Claude Code ignores this mode in `.claude/settings.json`, so each developer
decides whether to enable it in their personal settings. Enable it only in the
dev container, where `CLAUDE_CONFIG_DIR` keeps the setting out of your host's
Claude Code configuration:

```bash
jq '.permissions.defaultMode = "bypassPermissions"' ~/.claude/settings.json \
  > ~/.claude/settings.json.new && mv ~/.claude/settings.json.new ~/.claude/settings.json
```

The setting applies to new sessions. A session started with
`--permission-mode auto` still runs in auto mode. To undo it, remove
`permissions.defaultMode` from `~/.claude/settings.json`.

The project's `WorktreeCreate` hook, `.claude/worktree-create.sh`, places every
worktree Claude Code creates (subagent isolation, `claude --worktree`, and
background sessions) outside the checkout: under
`/mnt/krav-azure-dev-data/.worktrees` when that directory exists, otherwise
under `${TMPDIR:-/tmp}/kravhantering-worktrees`. Each worktree gets the branch
`wt/<name>` from the current `HEAD`. Claude Code leaves these worktrees in
place; remove them with `git worktree remove <path>` and delete the branch.

## Local HTTPS Development

The devcontainer includes `mkcert`. Use it inside the container to create the
HTTPS certificates expected by `npm run dev:https`:

```bash
mkdir -p certificates
mkcert \
  -key-file ./certificates/localhost-key.pem \
  -cert-file ./certificates/localhost.pem \
  localhost 127.0.0.1 ::1
```

The repository's `.gitignore` already excludes `certificates` and `*.pem`.

The HTTPS server uses `https://localhost:4443`. The committed Keycloak client
and app settings use HTTP on port 3000, so authenticated HTTPS development
also requires adding these values to the local `kravhantering-app` client:

- Valid redirect URI: `https://localhost:4443/api/auth/callback`.
- Web origin: `https://localhost:4443`.
- Valid post-logout redirect URI: `https://localhost:4443/`.

Keep the existing HTTP values for normal development. See the
[auth developer workflow](./auth-developer-workflow.md) for local Keycloak
access. Start the HTTPS server with matching command-scoped app settings:

```bash
AUTH_OIDC_REDIRECT_URI=https://localhost:4443/api/auth/callback \
AUTH_OIDC_POST_LOGOUT_REDIRECT_URI=https://localhost:4443/ \
NEXT_PUBLIC_SITE_URL=https://localhost:4443 \
npm run dev:https
```

Generating certificates inside the container does not make the host browser
trust them. Export the public CA certificate from the directory printed by
`mkcert -CAROOT`, then import it into the host or browser trust store:

```bash
cp "$(mkcert -CAROOT)/rootCA.pem" certificates/rootCA.pem
```

Copy only `rootCA.pem`; keep the CA private key inside the container. See the
[mkcert documentation](https://github.com/FiloSottile/mkcert#installing-the-ca-on-other-systems)
for importing the CA on another system. If you prefer not to trust the local
CA, use `npm run dev` over HTTP instead.

## Stale `.next/` Cache After Route Changes

If routes return unexpected 404 responses after adding, moving, or renaming
route folders under `app/`, cached build output may be stale.

Fix: start the dev server with a clean cache.

```sh
npm run dev:fresh
```

This is equivalent to `npm run kill:port && npm run clean && npm run dev`: it
stops any process on port 3000, removes `.next/` and `out/`, then runs
`next dev`. Use it after a `git pull` or branch switch that reshuffles route
folders. Use plain `npm run dev` for normal work so Turbopack can keep its
incremental compile cache.

## Supporting Services

Both devcontainer profiles start the local SQL Server and Keycloak services.
Every container start also runs `npm run db:setup`, which resets the local
database, applies migrations, and seeds required and demo data. Local database
edits are lost on restart; export anything you need to retain before restarting
or rebuilding. If automatic setup fails, the startup hook retries once, then
logs a warning; a running container alone does not confirm that database setup
succeeded. Inspect the database logs, correct the cause, and rerun
`npm run db:setup`. For detailed database and auth workflows, use:

- [SQL Server Developer Workflow](./sql-server-developer-workflow.md)
- [Auth developer workflow](./auth-developer-workflow.md)

Both profiles also start the HSA mock, Adapter, and Kong with mTLS between
services. Startup checks renew certificates when needed. For verification and
troubleshooting, use the
[HSA integration guide](../integrations/hsa-person-lookup-integration.md).

AI provider credentials are configured through Admin Center, which stores
encrypted provider-secret revisions. Both profiles provision the ignored root
keyring at `.local/ai-provider-secret-keyring.json` during container creation
and preserve an existing valid keyring. Do not replace that file to resolve a
startup validation error: existing secrets depend on it. See
[AI Connections Operations](../operations/ai-connections.md#external-root-keyring)
for validation and rotation guidance.

### Local capacity dashboard

Both devcontainer profiles start Grafana, Prometheus, Loki, Tempo and the
OpenTelemetry Collector alongside SQL Server and Keycloak. The devcontainer
app sends OTLP to `http://otel-collector:4318` on its private network.
For a standalone personal development host, use
`docker compose -f docker-compose.otel.yml up -d`.

Open [Grafana](http://localhost:3300) or use its forwarded address in the
VS Code **Ports** view. Sign in with username `ada.admin` and password
`devpass`. Both devcontainer profiles and standalone development Compose
create this local Grafana administrator on a new volume. The login matches
the application's development login, but Grafana manages the account separately.
Use these public credentials only in development. Test and production
environments require their own credentials.

Grafana keeps existing accounts when a volume is reused. If you have an older
volume, sign in with its existing administrator and update the login in
**Profile** and the password under **Change password**.

Open **Dashboards → Kravhantering** for the development dashboards and
**Alerting → Alert rules** for active rules. These are provisioned before
application traffic arrives. Metrics, logs and traces appear as the app
handles requests. Developers can configure their own notification channels;
viewing alert state requires only Grafana access.

If another stack uses the default host ports, set `OTEL_GRAFANA_HOST_PORT`,
`OTEL_GRPC_HOST_PORT` and `OTEL_HTTP_HOST_PORT` before starting Compose
(defaults 3300, 14317 and 14318). For a host app, set
`OTEL_EXPORTER_OTLP_ENDPOINT` to the matching loopback HTTP address.

## Codex Network Sandbox

The devcontainer initializes `/home/vscode/.codex/config.toml` from
`.devcontainer/codex-config.toml`. The template trusts `/workspace` and selects
the `kravhantering-development` permission profile. It grants write access to
the repository's `.codex` configuration and Git metadata, plus the user-level
`~/.codex/skills` directory so repository skills can be synchronized without
opening the rest of the user-level Codex state. It also enables network access
to the local Compose service names used by development checks, including `db`,
`idp`, `kong`, the HSA mock, and loopback.

If Codex cannot reach `db` while the same database command works in a normal
devcontainer terminal, check that this permission profile is loaded. Reload or
restart Codex after changing the user config.
