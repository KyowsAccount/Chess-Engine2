#!/usr/bin/env bash
# Autojogo em vários processos para treinar a rede (ADR 0003). O cabeçalho de cada arquivo leva o commit do datagen,
# por isso a árvore precisa estar limpa. Pode interromper quando quiser: cada partida vai inteira para o disco.
#   tools/nnue/gerar.sh PASTA POSICOES_POR_PROCESSO [PROCESSOS=5] [NOS=5000] [SEMENTE_INICIAL=1]
set -euo pipefail
cd "$(dirname "$0")/../.."
out="$1"
each="$2"
procs="${3:-5}"
nodes="${4:-5000}"
seed="${5:-1}"
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "árvore suja: faça o commit antes"; exit 1; }
commit=$(git rev-parse --short HEAD)
cmake --build build --target datagen -j 1 >/dev/null
mkdir -p "$out"
for i in $(seq 0 $((procs - 1))); do
  s=$((seed + i))
  [ -e "$out/autojogo-$s.txt" ] && { echo "$out/autojogo-$s.txt já existe"; exit 1; }
  ./build/datagen play "$out/autojogo-$s.txt" "$each" "$nodes" "$s" "mapinguari $commit" 2>"$out/autojogo-$s.log" &
done
# No Windows, prioridade abaixo do normal: o computador continua usável.
command -v powershell >/dev/null && powershell -NoProfile -Command \
  "Start-Sleep 2; Get-Process datagen -ErrorAction SilentlyContinue | ForEach-Object { \$_.PriorityClass = 'BelowNormal' }"
wait
