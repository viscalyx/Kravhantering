#!/usr/bin/env bash
set -euo pipefail

# This VM keeps Podman's run root on the retained data disk. Aardvark appends
# endpoints to an existing network file, even if its gateway is from a prior VM.
run_root="$(podman info --format '{{.Store.RunRoot}}')"
records="${run_root}/networks/aardvark-dns/krav-otel"
[[ -f "${records}" ]] || exit 0

snapshot="$(cat -- "${records}")"
attached="$(podman ps --all --filter network=krav-otel --filter status=running \
  --filter status=paused --format '{{.ID}}')"
[[ -z "${attached}" ]] || exit 0

# A concurrent network attachment writes under the same Netavark lock.
exec 9>>"${run_root}/networks/aardvark.lock"
flock -x 9
if [[ -f "${records}" && "$(<"${records}")" == "${snapshot}" ]]; then
  rm -- "${records}"
fi
