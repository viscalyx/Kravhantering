#!/usr/bin/env bash
# Throwaway experiment. Use from an installed checkout of the research branch.
set -euo pipefail
cd "$(dirname "$0")/.."

export COMPOSE_PROJECT_NAME="nativejson$(openssl rand -hex 6)"
export MSSQL_SA_PASSWORD="Scratch7$(openssl rand -hex 18)"
export SQLSERVER_HOST_PORT=0
compose=(docker compose -p "$COMPOSE_PROJECT_NAME" --env-file .env.sqlserver.example -f docker-compose.sqlserver.yml)
trap '"${compose[@]}" down --volumes' EXIT
"${compose[@]}" up --wait db
endpoint=$("${compose[@]}" port db 1433)
[[ "$endpoint" =~ ^127\.0\.0\.1:([0-9]+)$ ]]
export DB_PORT="${BASH_REMATCH[1]}"
[[ "$DB_PORT" != 1433 ]]
export DB_HOST=127.0.0.1 DB_ENCRYPT=true DB_TRUST_SERVER_CERTIFICATE=true
export DB_NAME=cleanup_compat_prototype_native_json
export DB_USER=proto_app DB_RUNTIME_USER=proto_app DB_RUNTIME_USERS=proto_app
export DB_PASSWORD="Scratch7$(openssl rand -hex 18)"
export DB_MIGRATION_USER=proto_job DB_MIGRATION_PASSWORD="Scratch7$(openssl rand -hex 18)"
export DB_BOOTSTRAP_ADMIN_USER=sa DB_BOOTSTRAP_ADMIN_PASSWORD="$MSSQL_SA_PASSWORD"
export DB_BOOTSTRAP_APP_USER="$DB_USER" DB_BOOTSTRAP_APP_PASSWORD="$DB_PASSWORD"
export DB_READONLY_USER=proto_browse DB_READONLY_PASSWORD="Scratch7$(openssl rand -hex 18)"
options='encrypt=true&trustServerCertificate=true'
export DATABASE_URL="mssql://$DB_USER:$DB_PASSWORD@$DB_HOST:$DB_PORT/$DB_NAME?$options"
export DATABASE_READONLY_URL="mssql://$DB_READONLY_USER:$DB_READONLY_PASSWORD@$DB_HOST:$DB_PORT/$DB_NAME?$options"
npm run db:setup
node typeorm/native-json-prototype.mjs
node typeorm/native-json-envelope-prototype.mjs

# The SQL test harness resets a second database and creates its own principals.
export SQLSERVER_INTEGRATION_TESTS_URL="mssql://sa:$MSSQL_SA_PASSWORD@$DB_HOST:$DB_PORT/cleanup_compat_prototype_sqltests?$options"
export DB_MIGRATION_USER=sa DB_MIGRATION_PASSWORD="$MSSQL_SA_PASSWORD"
npm run test:sql-integration -- native-json-prototype action-audit-csv-export \
  ai-connections-data-model ai-connection-admin ai-forensic-evidence \
  ai-model-verification-attempts ai-run-coordination archiving-retention \
  deviation-validity mcp-import-validation-quota mcp-import-validation-migration \
  privacy-erasure specification-agreement transient-cleanup
