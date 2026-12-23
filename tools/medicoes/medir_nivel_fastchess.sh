#!/usr/bin/env bash
# Mede um nível do app com o fastchess, contra o Stockfish limitado (UCI_Elo) ou contra outro nível. Faz o mesmo que
# medir_nivel.sh sem precisar do chess-tools (Rust). Mesmo levels.js e mesmo motor WebAssembly do app (build-wasm/engine.wasm).
#
# Sem a opção Seed do adaptador: o fastchess reenvia as opções a cada partida, e uma semente fixa repetiria o mesmo sorteio em
# todas elas (os lances ao acaso deixariam de ser ao acaso). SEMENTE abaixo só escolhe as aberturas.
#
# Uso: FASTCHESS=... STOCKFISH=... LIVRO=8moves_v3.pgn tools/medicoes/medir_nivel_fastchess.sh NIVEL OPONENTE PARTIDAS TC SEMENTE [CONCORRENCIA]
#   OPONENTE: sf:1800 (Stockfish com UCI_Elo 1800) ou o id de outro nível. TC em segundos, ex. 20+0.2.
set -euo pipefail
cd "$(dirname "$0")/../.."
nivel=$1; opp=$2; partidas=$3; tc=$4; semente=$5; conc=${6:-4}
node=$(command -v node)
adaptador="$PWD/app/test/levels_uci.cjs"
if command -v cygpath >/dev/null; then node=$(cygpath -m "$node"); adaptador=$(cygpath -m "$adaptador"); fi  # Windows
a=(-engine cmd="$node" args="$adaptador" name="$nivel" option.Level="$nivel")
if [[ $opp == sf:* ]]; then
  rotulo="sf${opp#sf:}"
  b=(-engine cmd="$STOCKFISH" name="$rotulo" option.Threads=1 option.Hash=16 "option.Move Overhead=20" option.UCI_LimitStrength=true option.UCI_Elo="${opp#sf:}")
else
  rotulo="contra-$opp"
  b=(-engine cmd="$node" args="$adaptador" name="$opp" option.Level="$opp")
fi
mkdir -p tools/medicoes/logs
log="tools/medicoes/logs/rede-$nivel-$rotulo-${partidas}p-tc$tc-s$semente.log"
bruto=$(mktemp)
tmp=$(mktemp -d)
"$FASTCHESS" "${a[@]}" "${b[@]}" -each tc="$tc" -openings file="$LIVRO" format=pgn order=random -srand "$semente" \
  -rounds "$((partidas / 2))" -repeat -concurrency "$conc" -recover -config outname="$tmp/config.json" > "$bruto" 2>&1
{ echo "# $(date -u +%Y-%m-%dT%H:%M:%SZ)  $nivel x $opp, motor do site com a rede (commit $(git rev-parse --short HEAD) mais o levels.js da árvore)"
  echo "# $partidas partidas, tc $tc, livro $(basename "$LIVRO") (ordem aleatória, pareada), semente $semente, concorrencia $conc"
  echo "estouros de tempo, lances ilegais ou quedas: $(grep -cE 'loses on time|makes an illegal move|disconnects|connection stalls' "$bruto" || true)"
  awk '/^Results of /{t=""; d=1} d{t=t $0 "\n"} END{printf "%s", t}' "$bruto" | grep -vE '^(Warning|Info|Position|Moves|Started|Finished|Total Time|$)'
} > "$log"
rm -rf "$bruto" "$tmp"
cat "$log"
