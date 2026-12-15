#!/usr/bin/env bash
set -euo pipefail

SITE_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
BENCHPRESS_DIR="${BENCHPRESS_DIR:-$SITE_DIR/../benchpress}"
IMAGE_NAME=benchpress-dev

if [[ ! -d "$SITE_DIR/node_modules" ]]; then
  npm --prefix "$SITE_DIR" ci --ignore-scripts
fi

podman build \
  --file "$BENCHPRESS_DIR/Dockerfile.dev" \
  --tag "$IMAGE_NAME" \
  "$BENCHPRESS_DIR"

mkdir -p "$SITE_DIR/_site"
npm --prefix "$SITE_DIR" run build:assets
npm --prefix "$SITE_DIR" run dev:assets &
THEME_WATCH_PID=$!
trap 'kill "$THEME_WATCH_PID" 2>/dev/null || true' EXIT INT TERM
podman run --rm --init -it \
  --user "$(id -u):$(id -g)" \
  --publish 8080:8080 \
  -e SITE_URL="http://localhost:8080" \
  -e SITE_BASE_PATH="/" \
  -v "$SITE_DIR/content:/app/content:ro,Z" \
  -v "$SITE_DIR/config:/app/config:ro,Z" \
  -v "$SITE_DIR/theme:/app/theme:Z" \
  -v "$SITE_DIR/.cache/theme-runtime/js:/app/theme/assets/js:ro,Z" \
  -v "$SITE_DIR/.cache/theme-runtime/dependencies:/app/theme/assets/dependencies:ro,Z" \
  -v "$SITE_DIR/_site:/app/_site:Z" \
  "$IMAGE_NAME"
