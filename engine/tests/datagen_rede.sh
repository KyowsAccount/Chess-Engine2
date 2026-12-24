#!/usr/bin/env bash
# Uso: datagen_rede.sh <datagen> <motor>
# Os rótulos de treino têm de sair da mesma busca e da mesma rede do motor: com os mesmos nós, a mesma nota.
set -u
datagen="$1"
motor="$2"
tmp="$(mktemp -d)"
trap 'rm -rf "${tmp}"' EXIT
fail=0

# Brancas a jogar (a nota do arquivo é do ponto de vista delas) e posições calmas, que o datagen aceita gravar.
for fen in 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2' \
           'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4' \
           'r2q1rk1/ppp2ppp/2np1n2/2b1p1B1/2B1P1b1/2NP1N2/PPP2PPP/R2Q1RK1 w - - 6 8'; do
  printf '%s | 0 | ?\n' "${fen}" > "${tmp}/in.txt"
  "${datagen}" label "${tmp}/in.txt" "${tmp}/out.txt" 5000 teste 2>/dev/null
  do_datagen="$(grep -v '^#' "${tmp}/out.txt" | awk -F' [|] ' '{print $2}')"
  do_motor="$(printf 'position fen %s\ngo nodes 5000\n' "${fen}" | "${motor}" | grep -o 'score cp -\{0,1\}[0-9]*' | tail -1 | awk '{print $3}')"
  if [ -n "${do_datagen}" ] && [ "${do_datagen}" = "${do_motor}" ]; then
    printf 'OK    nota %s igual à do motor\n' "${do_motor}"
  else
    printf 'ERRO  datagen deu "%s", motor deu "%s" em %s\n' "${do_datagen}" "${do_motor}" "${fen}"
    fail=1
  fi
done
exit "${fail}"
