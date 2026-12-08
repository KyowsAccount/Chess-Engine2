#!/usr/bin/env bash
# Mede um nível do app contra o Stockfish 19 com a força limitada (UCI_Elo) e guarda TUDO em tools/medicoes/logs/:
# o comando exato, a data, o controle de tempo, as opções do Stockfish e a saída completa da ferramenta.
# O nível é jogado pelo adaptador app/test/levels_uci.cjs: o mesmo código e o mesmo motor WebAssembly do app.
#
# Uso: tools/medicoes/medir_nivel.sh NIVEL ELO_DO_STOCKFISH PARTIDAS CONTROLE_DE_TEMPO [CONCORRENCIA] [SEMENTE]
#   ex.: tools/medicoes/medir_nivel.sh medio 1500 40 20000+200 2 1000
# Requisitos: build do WebAssembly (engine/wasm/build.sh), tools/target/release/chess-tools e o Stockfish em $STOCKFISH.
# Deixe a máquina parada nos níveis por tempo (forte, maximo): a força deles depende da CPU.
set -euo pipefail
cd "$(dirname "$0")/../.."

nivel=${1:?nível (iniciante, casual, medio, forte, maximo)}; elo=${2:?Elo do Stockfish (1320 a 3190)}
partidas=${3:?partidas}; tc=${4:?controle de tempo, ex. 20000+200}; conc=${5:-2}; semente=${6:-1000}
SF=${STOCKFISH:-/opt/stockfish19/stockfish}
mkdir -p tools/medicoes/logs
log="tools/medicoes/logs/${nivel}-sf${elo}-${partidas}p-tc${tc}-s${semente}.log"

cmd=(tools/target/release/chess-tools play
  --engine1 app/test/levels_uci.sh --engine1-option "Level=$nivel"
  --engine2 "$SF" --engine2-option Threads=1 --engine2-option Hash=16 --engine2-option "Move Overhead=20"
  --engine2-option UCI_LimitStrength=true --engine2-option "UCI_Elo=$elo"
  --games "$partidas" --tc "$tc" --seed "$semente" --concurrency "$conc")

{
  echo "# $(date -u +%Y-%m-%dT%H:%M:%SZ)  commit $(git rev-parse --short HEAD)  $(nproc) núcleos"
  echo "# $("$SF" <<< 'quit' | head -1)"
  echo "# comando: ${cmd[*]}"
  echo
  set +e; "${cmd[@]}"; status=$?; set -e
  echo; echo "# saída da ferramenta: $status (0 = nenhuma falha de nenhum lado)"
} 2>&1 | tee "$log"
echo "registrado em $log"
