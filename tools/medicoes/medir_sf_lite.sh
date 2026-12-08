#!/usr/bin/env bash
# Mede o Stockfish lite do site (WebAssembly, rede neural pequena) contra o Stockfish 19 completo nativo, os dois com
# o MESMO UCI_Elo e o mesmo relógio. Se o lite jogar como o completo, o placar fica perto de 50%; abaixo disso, o lite
# vale menos do que o número do UCI_Elo. Guarda TUDO em tools/medicoes/logs/ (comando, data, commit, saída inteira).
#
# Uso: [ELO_LITE=N] tools/medicoes/medir_sf_lite.sh ELO PARTIDAS CONTROLE_DE_TEMPO [CONCORRENCIA] [SEMENTE]
#   ELO = 1320..3190 (os dois limitados a esse Elo) ou "livre" (lite sem limite contra o completo em 3190)
#   ELO_LITE (opcional) = Elo só do lite, para conferir uma compensação (ex.: lite em 2295 contra o completo em 2200)
#   ex.: tools/medicoes/medir_sf_lite.sh 2200 40 10000+200 3 1000
# Deixe a máquina parada: a força depende do tempo de CPU.
set -euo pipefail
cd "$(dirname "$0")/../.."

elo=${1:?Elo (1320 a 3190) ou livre}; partidas=${2:?partidas}; tc=${3:?controle de tempo, ex. 10000+200}
conc=${4:-3}; semente=${5:-1000}; elo_lite=${ELO_LITE:-$elo}
SF=${STOCKFISH:-/opt/stockfish19/stockfish}
mkdir -p tools/medicoes/logs
nome="$elo"; [ "$elo_lite" != "$elo" ] && nome="${elo}-lite${elo_lite}"
log="tools/medicoes/logs/sflite-${nome}-${partidas}p-tc${tc}-s${semente}.log"

base=(--engine2-option Threads=1 --engine2-option Hash=16 --engine2-option "Move Overhead=20")
lite=(--engine1-option Threads=1 --engine1-option Hash=16 --engine1-option "Move Overhead=20")
if [ "$elo" = livre ]; then
  lim1=(); lim2=(--engine2-option UCI_LimitStrength=true --engine2-option UCI_Elo=3190)
else
  lim1=(--engine1-option UCI_LimitStrength=true --engine1-option "UCI_Elo=$elo_lite")
  lim2=(--engine2-option UCI_LimitStrength=true --engine2-option "UCI_Elo=$elo")
fi

cmd=(tools/target/release/chess-tools play
  --engine1 tools/medicoes/sf_lite.sh "${lite[@]}" "${lim1[@]}"
  --engine2 "$SF" "${base[@]}" "${lim2[@]}"
  --games "$partidas" --tc "$tc" --seed "$semente" --concurrency "$conc")

{
  echo "# $(date -u +%Y-%m-%dT%H:%M:%SZ)  commit $(git rev-parse --short HEAD)  $(nproc) núcleos"
  echo "# motor 1: Stockfish 19 lite (WebAssembly, Node $(node --version)); motor 2: $("$SF" <<< 'quit' | head -1) nativo"
  echo "# comando: ${cmd[*]}"
  echo
  set +e; "${cmd[@]}"; status=$?; set -e
  echo; echo "# saída da ferramenta: $status (0 = nenhuma falha de nenhum lado)"
} 2>&1 | tee "$log"
echo "registrado em $log"
