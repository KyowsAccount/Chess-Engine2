#!/usr/bin/env bash
# Sanidade do medidor (fastchess + SPRT): prova que o teste aceita H1 quando o motor é mesmo melhor, aceita H0 quando é
# pior, e não aceita H1 quando os dois são iguais. Usa o MESMO binário com limites de nós diferentes ("nodes=N" do fastchess).
# Roda em uns 9 minutos (4 núcleos, 3 partidas em paralelo). Resultado da Fase 0: tools/medicoes/logs/fase0-sanidade-sprt.log
#
# Uso: tools/medicoes/sanidade_sprt.sh [binario-do-motor]    (variáveis opcionais: FASTCHESS, BOOK, CONC)
# Atenção: "40000 contra 40001" é um nulo DEGENERADO (o motor só confere o limite de nós a cada 1024 nós, então as duas
# buscas são idênticas). O nulo de verdade é o `make sprt` com o mesmo binário contra uma cópia, usando relógio.
set -u
cd "$(dirname "$0")/../.."
TOOLS="${TOOLS:-${USERPROFILE:-$HOME}/Tools}"
TOOLS="${TOOLS//\\//}"
FASTCHESS="${FASTCHESS:-$TOOLS/fastchess/fastchess-windows-x86-64/fastchess.exe}"
BOOK="${BOOK:-$TOOLS/books/UHO_Lichess_4852_v1.epd}"
CONC="${CONC:-3}"
ENGINE="$(cd "$(dirname "${1:-build/chess_engine.exe}")" && pwd -W 2>/dev/null || pwd)/$(basename "${1:-build/chess_engine.exe}")"

run() {  # nome, nós do novo, nós do antigo, máximo de rodadas
  echo "##### $1 (novo nodes=$2, antigo nodes=$3, máx $4 rodadas)"
  "${FASTCHESS}" -engine cmd="${ENGINE}" name=novo nodes="$2" -engine cmd="${ENGINE}" name=antigo nodes="$3" \
    -each option.Hash=16 -openings file="${BOOK}" format=epd order=random -srand 7 \
    -sprt elo0=0 elo1=5 alpha=0.05 beta=0.05 model=logistic \
    -rounds "$4" -repeat -concurrency "${CONC}" -ratinginterval 100000 2>&1 |
    sed 's/\x1b\[[0-9;]*m//g' | grep -E 'Elo:|Games:|Ptnml|LLR|SPRT|Fatal|Finished match|Total Time' | cut -c1-150
}

run "POSITIVO: 4x mais nos (esperado: H1 aceito)" 40000 10000 400
run "NEGATIVO: 4x menos nos (esperado: H0 aceito)" 10000 40000 400
run "NULO DEGENERADO: 40000 contra 40001 (esperado: nenhum H1)" 40000 40001 250
echo "##### FIM"
