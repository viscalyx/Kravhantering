#!/bin/sh
set -eu

cd "$(dirname "$0")"

copy_missing_env() (
    source_file=$1
    target_file=$2

    if [ -e "$target_file" ] || [ -L "$target_file" ]; then
        exit 0
    fi

    # Publish a complete copy without replacing a file another start has created.
    mkdir -p tmp
    temporary_file=$(mktemp tmp/devcontainer-env.XXXXXX)
    trap 'rm "$temporary_file"' EXIT
    cp -p "$source_file" "$temporary_file"
    if ! ln "$temporary_file" "$target_file" 2>/dev/null && [ ! -f "$target_file" ]; then
        printf 'Could not create %s\n' "$target_file" >&2
        exit 1
    fi
)

copy_missing_env .env.example .env
copy_missing_env .env elevated/.env
