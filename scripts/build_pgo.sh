#!/usr/bin/env bash
# Motor mais rápido (uns 13% neste PC) com otimização guiada por perfil: compila, roda o bench para anotar o que o motor mais
# usa e compila de novo com essas anotações. Mesmos lances e nós do build normal. Sai em build-pgo/.
# Com o argumento "bmi2" faz o motor BMI2 (ADR 0009), em build/pgo-bmi2/.
set -euo pipefail
cd "$(dirname "$0")/.."
pasta=build-pgo; bmi2=OFF
[ "${1:-}" = bmi2 ] && { pasta=build/pgo-bmi2; bmi2=ON; }
perfil="$PWD/$pasta/perfil"
command -v cygpath >/dev/null && perfil="$(cygpath -m "$perfil")"
compilar() {
  cmake -S engine -B "$pasta" -G Ninja -DCHESS_BMI2=$bmi2 -DCMAKE_CXX_FLAGS="$1" -DCMAKE_EXE_LINKER_FLAGS="$1" >/dev/null
  cmake --build "$pasta" --target chess_engine --clean-first
}
rm -rf "$pasta/perfil"
compilar "-fprofile-generate=$perfil"
printf 'bench 13\nquit\n' | "$pasta/chess_engine" >/dev/null
compilar "-fprofile-use=$perfil"
printf 'bench 13\nquit\n' | "$pasta/chess_engine" | grep -E "Nodes"
