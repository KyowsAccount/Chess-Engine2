#!/usr/bin/env bash
# Verificação rápida de tudo (~45 s): compila o motor e a ferramenta, roda os
# testes do motor (perft, UCI, busca determinística), os testes do juiz em Rust,
# a análise (go infinite, stop, MultiPV) e a prova de que o juiz e o verificador
# reprovam motores defeituosos. Uso: scripts/verify.sh
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== motor: compilar =="
cmake -S engine -B build -G Ninja >/dev/null
cmake --build build

echo "== motor: ctest (perft_quick, perft_keys, uci_tactics, search_baseline, perft_full) =="
ctest --test-dir build --output-on-failure

echo "== motor em WebAssembly: compilar e conferir com os números do nativo =="
engine/wasm/build.sh
node --no-warnings engine/wasm/test_wasm.mjs | tail -3

echo "== app: livro de aberturas e rótulos dos lances (motor em WebAssembly) =="
node --no-warnings app/test/book.test.cjs | tail -2
node --no-warnings app/test/robustez.test.cjs | tail -2
node --no-warnings app/test/labels.test.cjs | tail -2
node --no-warnings app/test/levels.test.cjs | tail -2
node --no-warnings app/test/pgn.test.cjs | tail -2
node --no-warnings app/test/import.test.cjs | tail -2
node --no-warnings app/test/deepen.test.cjs | tail -2
node --no-warnings app/test/stockfish.test.cjs | tail -2
node --no-warnings tools/livro/traduzir.test.mjs | tail -2
node tools/nnue/inicios.test.mjs | tail -2

echo "== app: montar o arquivo único e jogar nele num navegador de verdade =="
python3 app/build.py
node app/test/e2e.cjs | tail -2
echo "== app: Stockfish no site (servidor local de docs/, Chromium de verdade) =="
node app/test/e2e_stockfish.cjs | tail -2
echo "== app: análise de partidas (PGN, Lichess e Chess.com com as APIs simuladas) =="
node app/test/e2e_analise.cjs | tail -2
node app/test/e2e_site.cjs | tail -2

echo "== ferramenta Rust: compilar e testar =="
(cd tools && cargo build --release -q && cargo test --release -q)

echo "== juiz: reprova motores falsos e aprova o real =="
bash tools/tests/negative.sh tools/target/release/chess-tools build/chess_engine

echo "== opções por motor (nomes validados, UCI_Elo exige UCI_LimitStrength) =="
bash tools/tests/options.sh tools/target/release/chess-tools

echo "== análise: go infinite, stop, MultiPV (motor real, juiz independente) =="
tools/target/release/chess-tools check-analysis --engine build/chess_engine

echo "== análise: o verificador reprova motores falsos =="
bash tools/tests/negative_analysis.sh tools/target/release/chess-tools build/chess_engine

echo "TUDO OK"
