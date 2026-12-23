#!/usr/bin/env bash
# Keep the gated manifest, config and single package layer in the deployment
# bundle. The connected preparation host supplies the unchanged vendor layers.
set -euo pipefail

name="${1:?expected nginx or kong}"
archive="${2:?expected candidate OCI archive}"
metadata="${3:?expected Buildx metadata}"
output="${4:?expected patch directory}/$name"
case "$name" in nginx|kong) ;; *) exit 2 ;; esac

digest() {
  jq -er "$1"' | select(test("^sha256:[0-9a-f]{64}$")) | split(":")[1]' "$2"
}

mkdir -p "$output/blobs/sha256"
manifest="$(digest '."containerimage.digest"' "$metadata")"
extract() {
  local blob="blobs/sha256/$1"
  tar -xOf "$archive" "$blob" > "$output/$blob"
  printf '%s  %s\n' "$1" "$output/$blob" | sha256sum --check
}

extract "$manifest"
file="$output/blobs/sha256/$manifest"
config="$(digest '.config.digest' "$file")"
jq -e --arg config "sha256:$config" \
  '(."containerimage.config.digest" // $config) == $config' "$metadata" >/dev/null
extract "$config"
extract "$(digest '.layers[-1].digest' "$file")"
jq -n --arg digest "sha256:$manifest" --argjson size "$(stat -c %s "$file")" \
  '{schemaVersion:2, manifests:[{mediaType:"application/vnd.oci.image.manifest.v1+json",digest:$digest,size:$size}]}' \
  > "$output/index.json"
jq --arg manifest "sha256:$manifest" --arg config "sha256:$config" \
  '.source = ("docker://" + .image + "@" + .manifestDigest)
   | .image = ("localhost/kravhantering/" + .name)
   | .tag = $manifest[7:23] | .manifestDigest = $manifest | .imageId = $config' \
  "containers/$name/image.lock.json" > "$output/image.lock.json"
