#!/usr/bin/env bash
# Compila o motor para WebAssembly (build-wasm/engine.wasm).
# Precisa de: cmake (só para gerar o cabeçalho da rede), clang-18, lld-18, libc++-18-dev-wasm32, libclang-rt-18-dev-wasm32 e wasi-libc
# (apt-get install -y lld-18 libc++-18-dev-wasm32 libclang-rt-18-dev-wasm32 wasi-libc).
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p build-wasm
# A rede vai dentro do módulo. O site ainda usa a g1 (o motor nativo já usa a g2): trocar aqui junto com os Elos
# remedidos e apontar test_wasm.mjs de volta para search_baseline_rede.txt.
cmake -DENTRADA=engine/nets/mapinguari-g1.mnue -DSAIDA=build-wasm/gerado/rede_embutida.h -P engine/cmake/embutir.cmake
# -msimd128 dobra a velocidade da conta da rede (mesmos lances e nós). Em troca, pede Chrome 91, Firefox 89 ou Safari 16.4;
# nos mais antigos o app avisa que o motor não carregou (app/src/main.js).
# No Windows, sem pacote do sistema: CXX, SYSROOT e TARGET apontam para o wasi-sdk (docs/ambiente.md).
"${CXX:-clang++-18}" --target="${TARGET:-wasm32-wasi}" --sysroot="${SYSROOT:-/usr}" -stdlib=libc++ -std=c++17 -O2 -flto -DNDEBUG -msimd128 \
  -fno-exceptions -fno-rtti -Wall -Wextra -mexec-model=reactor \
  -Wl,--no-entry -Wl,--strip-all -Wl,-z,stack-size=8388608 -Wl,--initial-memory=33554432 \
  engine/src/bitboard.cpp engine/src/position.cpp engine/src/movegen.cpp engine/src/nnue.cpp \
  engine/src/eval.cpp engine/src/search.cpp engine/wasm/wasm_api.cpp \
  -I build-wasm/gerado -o build-wasm/engine.wasm
ls -la build-wasm/engine.wasm | awk '{print "engine.wasm:", $5, "bytes"}'
