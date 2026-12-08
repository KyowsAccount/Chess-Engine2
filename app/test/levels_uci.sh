#!/usr/bin/env bash
# Adaptador UCI dos niveis do app (ver levels_uci.cjs). Uso: levels_uci.sh [--engine-option Level=casual]
exec node --no-warnings "$(dirname "$0")/levels_uci.cjs" "$@"
