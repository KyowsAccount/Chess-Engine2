#!/usr/bin/env bash
# Uso: datagen_inicios.sh <datagen>
# Com uma lista de posições iniciais as partidas partem dela; lista que não serve dá erro em vez de rodar para sempre.
set -u
datagen="$1"
tmp="$(mktemp -d)"
trap 'rm -rf "${tmp}"' EXIT
fail=0
check() { if [ "$1" = 0 ]; then printf 'OK    %s\n' "$2"; else printf 'ERRO  %s\n' "$2"; fail=1; fi; }

# Posição equilibrada no lance 30: o autojogo comum nunca chega lá pelo primeiro registro.
printf '%s\n' 'r2q1rk1/ppp2ppp/2np1n2/4p3/4P3/2NP1N2/PPP2PPP/R2Q1RK1 w - - 0 30 | ?' > "${tmp}/ini.txt"
"${datagen}" play "${tmp}/out.txt" 40 500 7 teste "${tmp}/ini.txt" 2>/dev/null
check $? 'gera a partir da lista'
head -1 "${tmp}/out.txt" | grep -q 'inicios=ini.txt'
check $? 'o cabecalho registra a lista usada'
lance="$(grep -v '^#' "${tmp}/out.txt" | head -1 | awk '{print $6}')"
[ "${lance:-0}" -ge 30 ] && [ "${lance:-0}" -le 33 ]
check $? "a primeira posicao vem da lista (lance ${lance:-nenhum})"

# Brancas sem a dama: toda partida cairia no limite de abertura.
printf '%s\n' 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1' > "${tmp}/ruim.txt"
timeout 60 "${datagen}" play "${tmp}/out2.txt" 40 500 7 teste "${tmp}/ruim.txt" 2>/dev/null
codigo=$?
[ "${codigo}" != 0 ] && [ "${codigo}" != 124 ]
check $? "lista so com posicoes desequilibradas para com erro (saida ${codigo})"
"${datagen}" play "${tmp}/out3.txt" 40 500 7 teste "${tmp}/nao-existe.txt" 2>/dev/null
[ $? != 0 ]
check $? 'lista que nao existe para com erro'

# Só os dois reis: a partida já nasce empatada e não registra nada. Antes o laço nunca acabava.
printf '%s\n' '8/8/8/4k3/8/8/4K3/8 w - - 0 1' > "${tmp}/empate.txt"
timeout 60 "${datagen}" play "${tmp}/out4.txt" 40 500 7 teste "${tmp}/empate.txt" 2>/dev/null
codigo=$?
[ "${codigo}" != 0 ] && [ "${codigo}" != 124 ]
check $? "lista so com posicoes empatadas para com erro (saida ${codigo})"
[ ! -e "${tmp}/out4.txt" ]
check $? 'a falha nao deixa um arquivo so com o cabecalho'

cp "${tmp}/out.txt" "${tmp}/antes.txt"
"${datagen}" play "${tmp}/out.txt" 40 500 8 teste "${tmp}/ini.txt" 2>/dev/null
[ $? != 0 ] && cmp -s "${tmp}/out.txt" "${tmp}/antes.txt"
check $? 'nao grava por cima de um arquivo que existe'

# Uma linha boa, uma ruim e uma empatada: as contagens aparecem no fim.
{ cat "${tmp}/ini.txt"; echo 'isto nao e uma posicao'; cat "${tmp}/empate.txt"; } > "${tmp}/misto.txt"
"${datagen}" play "${tmp}/out5.txt" 400 500 7 teste "${tmp}/misto.txt" 2>"${tmp}/log5.txt"
grep -q '1 linha(s) invalida(s)' "${tmp}/log5.txt"
check $? 'conta as linhas invalidas da lista'
grep -Eq '^pronto:.* descartadas=[1-9][0-9]* \(abertura=[0-9]+ sem_registro=[1-9][0-9]*\)' "${tmp}/log5.txt"
check $? "conta as partidas descartadas ($(grep '^pronto' "${tmp}/log5.txt"))"
exit "${fail}"
