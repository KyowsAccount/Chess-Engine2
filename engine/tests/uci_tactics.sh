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

# Xeque no fim do cálculo: quem está em xeque não pode "não fazer nada". Profundidade 1 de propósito.
# Garfo: o cavalo dá xeque no rei e ataca a torre; depois que o rei sai, a torre cai.
out="$(run $'position fen r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1\ngo depth 1')"
check "vê o garfo de cavalo no rei e na torre (Cc7+)" "${out}" '^bestmove b5c7$'

# Mate sufocado vale mais que ganhar a dama de a5.
out="$(run $'position fen 6rk/6pp/8/q5N1/8/8/8/R5K1 w - - 0 1\ngo depth 1')"
check "prefere o mate a ganhar a dama (Cf7#)" "${out}" '^bestmove g5f7$'
check "mate sufocado: placar" "${out}" 'score mate 1 '

# Mate em 3 com xeques (problema 2JvHp do Lichess): sem calcular um lance a mais em xeque, a profundidade 4 não chega lá.
out="$(run $'position fen 1k6/1p2qp2/1p1p4/4pQ2/4P3/2PP2rr/5K2/R4R2 w - - 0 26\ngo depth 4')"
check "acha o mate em 3 que começa com xeque (Ta8+)" "${out}" '^bestmove a1a8$'

# Lances que criam problema (xeque, garfo) vão para o começo da fila: assim são vistos calculando pouco (25E5r).
out="$(run $'position fen 7k/1pr2p2/1q4pp/8/3R1P2/b1B3P1/2K3P1/3R4 w - - 1 33\ngo nodes 3000')"
check "com 3000 posições acha o xeque de torre (Td8+)" "${out}" '^bestmove d4d8$'

# Final contra o rei sozinho: a nota tem de subir quando o rei vai para o canto, senão o motor não progride até o mate.
nota() { printf 'position fen %s\neval\n' "$1" | "${engine}" | awk '/^eval static/ {print $3}'; }
for peca in R Q; do  # em b1 nenhuma das duas dá xeque nas duas posições
  canto="$(nota "7k/8/8/8/8/8/8/1${peca}2K3 w - - 0 1")"; centro="$(nota "8/8/8/4k3/8/8/8/1${peca}2K3 w - - 0 1")"
  check "final com ${peca}: rei no canto vale bem mais que no centro" "$((canto - centro))" '^[1-9][0-9]{2,}$'
done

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

# Controle de tempo: o motor responde com lance ao relógio curto. O TEMPO de resposta é medido em engine/tests/uci_robust.py
# (relogio_de_300_ms_responde_rapido), sem a subida do processo: aqui o `$(...)`, o `date` e o Windows custavam 183 a 980 ms e
# a verificação de 300 ms falhava em 46 de 120 execuções, nos binários novo e antigo (grill:roast da Fase 5, F19).
out="$(run $'position startpos\ngo wtime 300 btime 300')"
check "go wtime/btime responde com lance" "${out}" '^bestmove [a-h][1-8][a-h][1-8][qrbn]?$'

# ---- Repetição ----
# Depois de 1.e4 e5 2.Cf3 Cc6 3.Cg1 Cb8 4.Cf3 Cc6 a posição atual já apareceu duas vezes. Se as brancas jogarem Cg1 de novo,
# a posição seguinte (pretas a jogar) já apareceu antes: a busca tem de ver que é repetição e dar empate (0), com a linha
# de um lance só. Isso só é possível com o histórico do "position ... moves".
HIST='position startpos moves e2e4 e7e5 g1f3 b8c6 f3g1 c6b8 g1f3 b8c6'
FEN3='position fen r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'
out="$(run "setoption name MultiPV value 40"$'\n'"${HIST}"$'\n'"go depth 3")"
check "repetição com o histórico da partida: Cg1 vale empate (cp 0, linha de um lance)" "${out}" 'info depth 3 multipv [0-9]+ score cp 0 nodes [0-9]+( nps [0-9]+)? time [0-9]+ pv f3g1$'
out="$(run "setoption name MultiPV value 40"$'\n'"${FEN3}"$'\n'"go depth 3")"
if printf '%s\n' "${out}" | grep -E 'info depth 3 multipv [0-9]+ score cp 0 .* pv f3g1$' > /dev/null; then
  printf 'ERRO  controle: sem o histórico, Cg1 não pode valer empate\n'; fail=$((fail + 1))
else
  printf 'OK    controle: sem o histórico (só o FEN), Cg1 não vale empate\n'
fi

# ---- Regra dos 50 lances ----
# Dama e rei contra rei, relógio de 98 meios-lances sem captura nem lance de peão: no ply 2 o relógio chega a 100 e a
# partida é empate, então a nota é 0. Com o relógio zerado a mesma posição vale muito.
out="$(run $'position fen 4k3/8/8/8/8/8/8/3QK3 w - - 98 90\ngo depth 4')"
check "regra dos 50 lances: com o relógio em 98, a nota é empate (cp 0)" "${out}" 'info depth 4 multipv 1 score cp 0 '
out="$(run $'position fen 4k3/8/8/8/8/8/8/3QK3 w - - 0 90\ngo depth 4')"
if printf '%s\n' "${out}" | grep -E 'info depth 4 multipv 1 score cp [0-9]{3,}' > /dev/null; then
  printf 'OK    controle: com o relógio zerado a mesma posição vale muito mais que um empate\n'
else
  printf 'ERRO  controle: com o relógio zerado a nota deveria ser grande e positiva\n'; fail=$((fail + 1))
fi

# ---- Hash ----
check "uci anuncia a opção Hash" "$(run 'uci')" '^option name Hash type spin default 16 min 1 max 1024$'
out="$(run $'setoption name Hash value 1\nposition startpos\ngo depth 6')"
check "Hash de 1 MB: a busca ainda termina com um lance legal" "${out}" '^bestmove [a-h][1-8][a-h][1-8]'

# ---- comando eval (depuração): avaliação estática e a da busca de capturas, de quem joga ----
# Propriedades, não números: os valores mudam quando as tabelas da avaliação mudam (Fase 7).
check "eval na posição inicial (tranquila): estática e busca de capturas dão o mesmo valor" "$(run $'position startpos\neval')" '^eval static (-?[0-9]+) qs \1$'
check "eval com dama de vantagem (tranquila): vale pelo menos 500 para quem tem a dama e os dois valores coincidem" \
  "$(run $'position fen 4k3/7p/8/8/8/8/8/3QK3 w - - 0 1\neval')" '^eval static ([5-9][0-9]{2}|1[0-9]{3}) qs \1$'
check "eval com peão pendurado: a busca de capturas enxerga o que a avaliação estática não vê (os valores diferem)" \
  "$(run $'position fen 8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1\neval' | awk '/^eval/ {print ($3 != $5) ? "difere" : "igual"}')" '^difere$'
check "eval vale para quem joga: a mesma posição com as pretas a jogar vale muito negativo" "$(run $'position fen 4k3/7p/8/8/8/8/8/3QK3 b - - 0 1\neval')" '^eval static -([5-9][0-9]{2}|1[0-9]{3}) qs -\1$'
# comando evalfeat (depuração): 16 contagens de termos; par de bispos na posição inicial vale 0 (dois de cada lado), e a posição só de dama tem as contagens zeradas
check "evalfeat imprime 16 contagens" "$(run $'position startpos\nevalfeat')" '^evalfeat( -?[0-9]+){16}$'
check "evalfeat na posição inicial: tudo simétrico, contagens zeradas" "$(run $'position startpos\nevalfeat')" '^evalfeat( 0){16}$'
check "evalfeat com torre branca em coluna aberta e nenhuma preta: ROOK_OPEN = 1" "$(run $'position fen 4k3/8/8/8/8/8/8/R3K3 w - - 0 1\nevalfeat')" '^evalfeat 0 1 '

echo "${fail} falha(s)."
[[ "${fail}" -eq 0 ]]
