#!/bin/sh
# Build/validate Corporate Syndicate machine assets with headless Blender.
# Usage: assets/build.sh [--validate-only] [--no-previews]
set -e
cd "$(dirname "$0")/.."

BLENDER="${BLENDER_BIN:-/Applications/Blender.app/Contents/MacOS/Blender}"
if [ ! -x "$BLENDER" ]; then
    echo "Blender binary not found at $BLENDER (override with BLENDER_BIN)" >&2
    exit 1
fi

exec "$BLENDER" -b --python tools/blender/build_assets.py -- "$@"
