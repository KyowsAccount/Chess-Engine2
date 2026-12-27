#!/usr/bin/env bash
# Autojogo em vários processos para treinar a rede (ADR 0003). O cabeçalho de cada arquivo leva o commit do datagen,
# por isso a árvore precisa estar limpa. Pode interromper quando quiser: cada partida vai inteira para o disco.
#   tools/nnue/gerar.sh PASTA POSICOES_POR_PROCESSO [PROCESSOS=5] [NOS=5000] [SEMENTE_INICIAL=1] [LISTA_DE_INICIOS]
set -euo pipefail
cd "$(dirname "$0")/../.."
out="$1"
each="$2"
procs="${3:-5}"
nodes="${4:-5000}"
seed="${5:-1}"
starts="${6:-}"   # um FEN por linha; use uma PASTA própria para cada fonte
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "árvore suja: faça o commit antes"; exit 1; }
commit=$(git rev-parse --short HEAD)
cmake --build build --target datagen -j 1 >&2
mkdir -p "$out"
for i in $(seq 0 $((procs - 1))); do
  # Semente repetida repete partidas: procura na pasta de saída e em todas as de build/dados.
  usado=$(find build/dados "$out" -name "autojogo-$((seed + i)).txt" 2>/dev/null | head -n 1 || true)
  [ -z "$usado" ] || { echo "semente $((seed + i)) já usada: $usado"; exit 1; }
done
cabecalho="mapinguari $commit"
# A lista fica fora do git: o número de linhas e o sha256 dizem depois qual foi.
[ -z "$starts" ] || cabecalho="$cabecalho linhas=$(grep -c . "$starts") sha256=$(sha256sum "$starts" | cut -c1-16)"
# Roda uma cópia: no Windows, o programa em uso dentro de build/ impede a próxima compilação.
ext=""
[ -e build/datagen.exe ] && ext=".exe"
copia="$out/datagen-$seed$ext"   # nome pela semente: outra geração em andamento na mesma pasta não trava esta
cp "build/datagen$ext" "$copia"
pids=()
for i in $(seq 0 $((procs - 1))); do
  s=$((seed + i))
  "$copia" play "$out/autojogo-$s.txt" "$each" "$nodes" "$s" "$cabecalho" ${starts:+"$starts"} 2>"$out/autojogo-$s.log" &
  pids+=($!)
done
# No Windows, prioridade abaixo do normal: o computador continua usável.
command -v powershell >/dev/null && powershell -NoProfile -Command \
  "Start-Sleep 2; Get-Process datagen* -ErrorAction SilentlyContinue | ForEach-Object { \$_.PriorityClass = 'BelowNormal' }" || true  # se já terminaram, não há o que baixar
falhas=0
for pid in "${pids[@]}"; do wait "$pid" || falhas=$((falhas + 1)); done
[ "$falhas" -eq 0 ] || { echo "$falhas processo(s) do datagen falharam (ver os .log em $out)"; exit 1; }
