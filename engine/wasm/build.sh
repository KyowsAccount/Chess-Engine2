#!/usr/bin/env bash
# Compila o motor para WebAssembly (build-wasm/engine.wasm).
# Precisa de: clang-18, lld-18, libc++-18-dev-wasm32, libclang-rt-18-dev-wasm32 e wasi-libc
# (apt-get install -y lld-18 libc++-18-dev-wasm32 libclang-rt-18-dev-wasm32 wasi-libc).
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p build-wasm
# No Windows, sem pacote do sistema: CXX, SYSROOT e TARGET apontam para o wasi-sdk (docs/ambiente.md).
"${CXX:-clang++-18}" --target="${TARGET:-wasm32-wasi}" --sysroot="${SYSROOT:-/usr}" -stdlib=libc++ -std=c++17 -O2 -DNDEBUG \
  -fno-exceptions -fno-rtti -Wall -Wextra -mexec-model=reactor \
  -Wl,--no-entry -Wl,--strip-all -Wl,-z,stack-size=8388608 -Wl,--initial-memory=33554432 \
  engine/src/bitboard.cpp engine/src/position.cpp engine/src/movegen.cpp engine/src/nnue.cpp \
  engine/src/eval.cpp engine/src/search.cpp engine/wasm/wasm_api.cpp \
  -o build-wasm/engine.wasm
ls -la build-wasm/engine.wasm | awk '{print "engine.wasm:", $5, "bytes"}'
