#!/usr/bin/env bash
set -euxo pipefail

SITE_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
BENCHPRESS_DIR="../benchpress"
IMAGE_NAME=benchpress-dev

podman build \
  --file "$BENCHPRESS_DIR/Dockerfile.dev" \
  --tag "$IMAGE_NAME" \
  "$BENCHPRESS_DIR"

mkdir -p "$SITE_DIR/_site"
podman run --rm --init -it \
  --user "$(id -u):$(id -g)" \
  --publish 8080:8080 \
  -e SITE_URL="http://localhost:8080" \
  -e SITE_BASE_PATH="/" \
  -v "$SITE_DIR/content:/app/content:ro,Z" \
  -v "$SITE_DIR/config:/app/config:ro,Z" \
  -v "$SITE_DIR/theme:/app/theme:Z" \
  -v "$SITE_DIR/_site:/app/_site:Z" \
  "$IMAGE_NAME"
