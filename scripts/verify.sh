#!/usr/bin/env bash
# Verificação rápida de tudo (~20 s): compila o motor e a ferramenta, roda os
# testes do motor (perft e UCI), os testes do juiz em Rust e a prova de que o
# juiz reprova motores defeituosos. Uso: scripts/verify.sh
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== motor: compilar =="
cmake -S engine -B build -G Ninja >/dev/null
cmake --build build

echo "== motor: ctest (perft_quick, uci_tactics, perft_full) =="
ctest --test-dir build --output-on-failure

echo "== ferramenta Rust: compilar e testar =="
(cd tools && cargo build --release -q && cargo test --release -q)

echo "== juiz: reprova motores falsos e aprova o real =="
bash tools/tests/negative.sh tools/target/release/chess-tools build/chess_engine

echo "TUDO OK"
