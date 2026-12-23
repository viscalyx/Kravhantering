#!/usr/bin/env bash
# Run on a connected preparation host after verifying the deployment bundle.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
name="${1:?expected nginx or kong}"
archive="${2:?expected output OCI archive path or --load}"
case "$name" in
  nginx) lock="$root/container-stack.lock.json" ;;
  kong) lock="$root/container-hsa-integration-support.lock.json" ;;
  *) exit 2 ;;
esac
patch="$root/vendor-patches/$name"
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT

service="$(jq -er --arg name "$name" \
  '[.services[] | select(.name == $name)] | select(length == 1) | .[0]' "$lock")"
source="$(jq -er '.source | select(test("^docker://[^@]+@sha256:[a-f0-9]{64}$"))' <<<"$service")"
ref="$(jq -er '.image + ":" + .tag' <<<"$service")"
if [[ "$archive" == --load ]]; then
  target="${3:?expected a site image reference}"
  if [[ "$target" != "$ref" ]]; then
    podman pull --platform linux/amd64 "$target"
    exit
  fi
  archive="$work/image.tar"
fi
digest="$(jq -er '.manifestDigest | select(test("^sha256:[a-f0-9]{64}$"))' <<<"$service")"
test "$(jq -er '.manifests | select(length == 1) | .[0].digest' "$patch/index.json")" = "$digest"
manifest="$patch/blobs/sha256/${digest#sha256:}"
printf '%s  %s\n' "${digest#sha256:}" "$manifest" | sha256sum --check
test "$(jq -er '.config.digest' "$manifest")" = "$(jq -er '.imageId' <<<"$service")"

skopeo --override-os linux --override-arch amd64 copy "$source" "oci:$work"
cp -R "$patch/blobs" "$patch/index.json" "$work/"
# The copy validates the referenced blobs and fails if any base layer differs.
skopeo copy --preserve-digests "oci:$work" "oci:$work/result:$ref"
tar -C "$work/result" -cf "$archive" oci-layout index.json blobs
if [[ "$2" == --load ]]; then
  podman load -i "$archive"
else
  printf 'Load %s with podman load -i %s\n' "$ref" "$archive"
fi
