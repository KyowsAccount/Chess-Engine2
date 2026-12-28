#!/usr/bin/env bash
# Motor mais rápido (uns 13% neste PC) com otimização guiada por perfil: compila, roda o bench para anotar o que o motor mais
# usa e compila de novo com essas anotações. Mesmos lances e nós do build normal. Sai em build-pgo/.
set -euo pipefail
cd "$(dirname "$0")/.."
perfil="$PWD/build-pgo/perfil"
command -v cygpath >/dev/null && perfil="$(cygpath -m "$perfil")"
compilar() {
  cmake -S engine -B build-pgo -G Ninja -DCMAKE_CXX_FLAGS="$1" -DCMAKE_EXE_LINKER_FLAGS="$1" >/dev/null
  cmake --build build-pgo --target chess_engine --clean-first
}
rm -rf build-pgo/perfil
compilar "-fprofile-generate=$perfil"
printf 'bench 13\nquit\n' | build-pgo/chess_engine >/dev/null
compilar "-fprofile-use=$perfil"
printf 'bench 13\nquit\n' | build-pgo/chess_engine | grep -E "Nodes"
