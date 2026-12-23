#!/usr/bin/env bash
# ASan + UBSan no fuzzer e TSan no motor. SÓ LINUX, e NÃO TESTADO: o PC de desenvolvimento é Windows com MinGW, que não tem
# libasan (g++ -fsanitize=address falha com "cannot find -lasan"), e não há clang nem WSL lá.
# Uso: scripts/sanitizers.sh [posições=1000000]
set -euo pipefail
cd "$(dirname "$0")/.."
n="${1:-1000000}"
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT

# Memória e comportamento indefinido: o fuzzer joga partidas aleatórias, corrompe FENs e faz buscas curtas.
g++ -std=c++17 -O1 -g -fsanitize=address,undefined -fno-sanitize-recover=all -D_GLIBCXX_ASSERTIONS \
  engine/tests/fuzz.cpp engine/src/bitboard.cpp engine/src/position.cpp engine/src/movegen.cpp \
  engine/src/eval.cpp engine/src/search.cpp engine/src/nnue.cpp -o "$out/fuzz_asan"
"$out/fuzz_asan" "$n" 1

# Corrida de dados: busca longa e troca do Hash no meio dela (o achado F3 do relatório de 17/12, que só o TSan prova).
cmake -DENTRADA=engine/nets/mapinguari-g1.mnue -DSAIDA="$out/gerado/rede_embutida.h" -P engine/cmake/embutir.cmake
g++ -std=c++17 -O1 -g -fsanitize=thread -pthread -I"$out/gerado" engine/src/*.cpp -o "$out/motor_tsan"
{ printf 'position startpos\ngo infinite\n'; sleep 2; printf 'setoption name Hash value 8\n'; sleep 1; printf 'stop\nquit\n'; } \
  | "$out/motor_tsan"
echo "sanitizers: sem erro"
