#!/usr/bin/env sh
exec node --no-warnings "$(dirname "$0")/harvest.mjs" "$@"
