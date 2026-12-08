#!/usr/bin/env bash
# Uso: uci_tactics.sh <binario-do-motor>
# Testa o protocolo UCI e se a busca "enxerga" o básico. Um motor que só joga
# lances legais ao acaso passaria no teste de partidas, mas não neste.
set -u

engine="$1"
fail=0

# Sem "quit": o motor termina a busca com limite sozinho ao fim da entrada.
run() { printf '%s\n' "$1" | "${engine}"; }

check() {  # nome, saída, padrão esperado (grep -E)
  if printf '%s\n' "$2" | grep -Eq "$3"; then
    printf 'OK    %s\n' "$1"
  else
    printf 'ERRO  %s (esperava /%s/)\n' "$1" "$3"
    printf '%s\n' "$2" | tail -4 | sed 's/^/      | /'
    fail=$((fail + 1))
  fi
}

check "uci responde uciok" "$(run 'uci')" '^uciok$'
check "isready responde readyok" "$(run 'isready')" '^readyok$'
check "uci anuncia a opção MultiPV" "$(run 'uci')" '^option name MultiPV type spin default 1 min 1 max 256$'

# Mate em 1: Ta8#.
out="$(run $'position fen 6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1\ngo depth 3')"
check "mate em 1 (Ta8): lance" "${out}" '^bestmove a1a8$'
check "mate em 1 (Ta8): placar" "${out}" 'score mate 1 '

# Mate do pastor: Dxf7#.
out="$(run $'position fen r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4\ngo depth 3')"
check "mate do pastor (Dxf7)" "${out}" '^bestmove h5f7$'

# Dama adversária sem proteção: Cxd5.
out="$(run $'position fen 4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1\ngo depth 3')"
check "ganha a dama pendurada (Cxd5)" "${out}" '^bestmove c3d5$'

# Quem joga já está em mate / afogado: não há lance, responde 0000.
check "posição de mate: bestmove 0000" \
  "$(run $'position fen R5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1\ngo depth 3')" '^bestmove 0000$'
check "posição afogada: bestmove 0000" \
  "$(run $'position fen 7k/5Q2/6K1/8/8/8/8/8 b - - 0 1\ngo depth 3')" '^bestmove 0000$'

# Lance ilegal em "position ... moves" é recusado e a posição anterior fica.
check "recusa lance ilegal" \
  "$(run $'position startpos moves e2e5\nd')" 'info string erro: lance ilegal e2e5'

# Fim da entrada com "go infinite" rodando: o motor precisa parar a busca e sair
# (senão ficaria pendurado para sempre) e ainda responder com um lance.
out="$(printf 'position startpos\ngo infinite\n' | timeout 3 "${engine}"; echo "saida=$?")"
check "EOF com go infinite: imprime bestmove" "${out}" '^bestmove [a-h][1-8][a-h][1-8]'
check "EOF com go infinite: encerra sem travar" "${out}" '^saida=0$'

# Controle de tempo: com 300 ms no relógio responde rápido (bem antes de 300 ms).
start=$(date +%s%N)
out="$(run $'position startpos\ngo wtime 300 btime 300')"
elapsed=$(( ($(date +%s%N) - start) / 1000000 ))
check "go wtime/btime responde com lance" "${out}" '^bestmove [a-h][1-8][a-h][1-8][qrbn]?$'
if [[ "${elapsed}" -lt 300 ]]; then
  printf 'OK    relógio de 300 ms: respondeu em %s ms\n' "${elapsed}"
else
  printf 'ERRO  relógio de 300 ms: levou %s ms\n' "${elapsed}"
  fail=$((fail + 1))
fi

echo "${fail} falha(s)."
[[ "${fail}" -eq 0 ]]
