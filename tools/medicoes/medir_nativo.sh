#!/usr/bin/env bash
# Mede o motor NATIVO (build/chess_engine) contra o Stockfish 19 com a força limitada (UCI_Elo) e guarda TUDO em
# tools/medicoes/logs/: o comando exato, a data, o commit, as opções do Stockfish e a saída inteira da ferramenta.
# É a comparação da seção "Quão forte é" do site.
#
# Uso: tools/medicoes/medir_nativo.sh ELO_DO_STOCKFISH PARTIDAS CONTROLE_DE_TEMPO [CONCORRENCIA] [SEMENTE]
#   ex.: tools/medicoes/medir_nativo.sh 1900 100 2000+30 3 1000
# Deixe a máquina parada: a força depende do tempo de CPU.
set -euo pipefail
cd "$(dirname "$0")/../.."

elo=${1:?Elo do Stockfish (1320 a 3190)}; partidas=${2:?partidas}; tc=${3:?controle de tempo, ex. 2000+30}
conc=${4:-3}; semente=${5:-1000}
SF=${STOCKFISH:-/opt/stockfish19/stockfish}
motor=${MOTOR:-build/chess_engine}
mkdir -p tools/medicoes/logs
log="tools/medicoes/logs/nativo-sf${elo}-${partidas}p-tc${tc}-s${semente}.log"

cmd=(tools/target/release/chess-tools play --engine1 "$motor"
  --engine2 "$SF" --engine2-option Threads=1 --engine2-option Hash=16 --engine2-option "Move Overhead=20"
  --engine2-option UCI_LimitStrength=true --engine2-option "UCI_Elo=$elo"
  --games "$partidas" --tc "$tc" --seed "$semente" --concurrency "$conc")

{
  echo "# $(date -u +%Y-%m-%dT%H:%M:%SZ)  commit $(git rev-parse --short HEAD)  $(nproc) núcleos"
  echo "# motor: $motor ($(sha256sum "$motor" | cut -c1-12)); $("$SF" <<< 'quit' | head -1)"
  echo "# comando: ${cmd[*]}"
  echo
  set +e; "${cmd[@]}"; status=$?; set -e
  echo; echo "# saída da ferramenta: $status (0 = nenhuma falha de nenhum lado)"
} 2>&1 | tee "$log" | grep -E "^# motor|Motor 1 \(|Placar do motor 1|Falhas do motor|RESULTADO"
echo "registrado em $log"
