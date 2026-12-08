#!/usr/bin/env bash
# Compila o motor de um commit, tag ou branch antigo, para comparar versões.
# Uso:  scripts/build_version.sh <ref-do-git>      -> imprime o caminho do binário
#       scripts/build_version.sh --clean           -> apaga as versões compiladas
# Fica em versions/<commit>/ (ignorado pelo git). O commit precisa ter o motor
# com UCI e busca, ou seja, ser da meta 2 em diante.
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ "${1:-}" == "--clean" ]]; then
  for d in versions/*/src; do [[ -d "$d" ]] && git worktree remove --force "$d"; done
  git worktree prune
  rm -rf versions
  echo "versões apagadas"
  exit 0
fi

ref="${1:?uso: scripts/build_version.sh <ref-do-git> | --clean}"
sha="$(git rev-parse --short "${ref}^{commit}")"
dir="versions/${sha}"

if [[ ! -d "${dir}/src" ]]; then
  git worktree add --detach -q "${dir}/src" "${sha}"
fi
if [[ ! -x "${dir}/build/chess_engine" ]]; then
  cmake -S "${dir}/src/engine" -B "${dir}/build" -G Ninja >/dev/null
  cmake --build "${dir}/build" >&2
fi
echo "$(pwd)/${dir}/build/chess_engine"
