#!/usr/bin/env bash
# Mede um nível do app contra OUTRO nível do app (os dois jogados por app/test/levels_uci.cjs, como no app). Serve para
# ligar em cadeia os níveis fracos ao Casual, que foi medido contra o Stockfish: abaixo de 1320 o Stockfish não aceita
# ser limitado, então não há régua direta. O Elo de cada elo da cadeia é o do vizinho mais a diferença medida.
# Guarda TUDO em tools/medicoes/logs/ (comando, data, commit, saída inteira).
#
# Uso: tools/medicoes/medir_cadeia.sh NIVEL_A NIVEL_B PARTIDAS [CONCORRENCIA] [SEMENTE] [CONFIG_A] [CONFIG_B]
#   CONFIG_x = JSON que sobrepõe campos do nível, só para calibrar (piloto). A medição final NÃO usa Config.
#   ex.: tools/medicoes/medir_cadeia.sh inter3 casual 200 3 1000
#        tools/medicoes/medir_cadeia.sh inter3 casual 20 3 500 '{"erro":0.2}' '{}'
set -euo pipefail
cd "$(dirname "$0")/../.."

a=${1:?nível A}; b=${2:?nível B}; partidas=${3:?partidas}; conc=${4:-3}; semente=${5:-1000}
cfa=${6:-}; cfb=${7:-}
tc=20000+200   # os níveis ignoram o relógio; é só folga para a ferramenta
mkdir -p tools/medicoes/logs
tag=""; [ -n "$cfa$cfb" ] && tag="-piloto-$(printf '%s%s' "$cfa" "$cfb" | md5sum | cut -c1-6)"
log="tools/medicoes/logs/cadeia-${a}-contra-${b}-${partidas}p-s${semente}${tag}.log"

cmd=(tools/target/release/chess-tools play
  --engine1 app/test/levels_uci.sh --engine1-option "Level=$a")
[ -n "$cfa" ] && cmd+=(--engine1-option "Config=$cfa")
cmd+=(--engine2 app/test/levels_uci.sh --engine2-option "Level=$b")
[ -n "$cfb" ] && cmd+=(--engine2-option "Config=$cfb")
cmd+=(--games "$partidas" --tc "$tc" --seed "$semente" --concurrency "$conc")

{
  echo "# $(date -u +%Y-%m-%dT%H:%M:%SZ)  commit $(git rev-parse --short HEAD)  $(nproc) núcleos"
  echo "# comando: ${cmd[*]}"
  echo
  set +e; "${cmd[@]}"; status=$?; set -e
  echo; echo "# saída da ferramenta: $status (0 = nenhuma falha de nenhum lado)"
} 2>&1 | tee "$log"
echo "registrado em $log"
