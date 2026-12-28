#!/usr/bin/env bash
# Uso: search_baseline.sh <motor> [check|--record] [rede]
# Sem "rede", a avaliação clássica (search_baseline.txt). Com "rede", a rede embutida (search_baseline_rede.txt), Rede nova: regrave com
# "--record rede". O motor do site ainda usa a g1 e compara com search_baseline_site.txt (engine/wasm/test_wasm.mjs).
# A busca é determinística: com profundidade fixa, o lance escolhido e o número
# de nós são sempre os mesmos. Este teste compara com os valores gravados em
# search_baseline.txt e pega qualquer mudança ACIDENTAL na busca (por exemplo,
# numa refatoração). Quando a mudança na busca é proposital (meta 5), regrave
# com --record e diga isso no commit.
set -u

engine="$1"
mode="${2:-check}"
eval_file="<empty>"
file="$(dirname "$0")/search_baseline.txt"
if [[ "${3:-}" == "rede" ]]; then eval_file="<embutida>"; file="$(dirname "$0")/search_baseline_rede.txt"; fi

positions=(
  "startpos;rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1;7"
  "kiwipete;r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1;6"
  "pos3;8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1;8"
  "pos4;r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1;6"
  "pos5;rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8;6"
  "pos6;r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10;6"
)

measure() {  # fen, profundidade -> "lance;nós"
  local out
  out="$(printf 'setoption name EvalFile value %s\nposition fen %s\ngo depth %s\n' "${eval_file}" "$1" "$2" | "${engine}")"
  local best nodes
  best="$(printf '%s\n' "${out}" | awk '/^bestmove/ {print $2}')"
  nodes="$(printf '%s\n' "${out}" | grep -E "^info depth $2 " | head -1 | sed -n 's/.* nodes \([0-9]*\).*/\1/p')"
  # Motor quebrado ou inexistente: sem isto o --record gravava "lance vazio;nós vazio" e o check seguinte dava OK.
  [[ -n "${best}" && "${nodes}" =~ ^[0-9]+$ ]] || return 1
  printf '%s;%s' "${best}" "${nodes}"
}

if [[ "${mode}" == "--record" ]]; then
  tmp="${file}.new"  # só substitui o baseline se as 6 medidas deram certo
  : > "${tmp}"
  for p in "${positions[@]}"; do
    IFS=';' read -r name fen depth <<<"${p}"
    m="$(measure "${fen}" "${depth}")" || { echo "ERRO ${name}: o motor não devolveu lance e nós"; rm -f "${tmp}"; exit 1; }
    echo "${name};${fen};${depth};${m}" | tee -a "${tmp}"
  done
  mv "${tmp}" "${file}"
  exit 0
fi

fail=0
total=0
while IFS=';' read -r name fen depth best nodes; do
  [[ -z "${name}" || "${name}" == \#* ]] && continue
  nodes="${nodes%$'\r'}"
  total=$((total + 1))
  got="$(measure "${fen}" "${depth}")"
  if [[ "${got}" == "${best};${nodes}" ]]; then
    printf 'OK    %-10s d%s  %s  %s nós\n' "${name}" "${depth}" "${best}" "${nodes}"
  else
    printf 'ERRO  %-10s d%s  esperado %s;%s, obtido %s\n' "${name}" "${depth}" "${best}" "${nodes}" "${got}"
    fail=$((fail + 1))
  fi
done < "${file}"
echo "${fail} diferença(s)."
# Arquivo ausente, vazio ou com linhas a menos: antes o script saía com sucesso sem comparar nada.
if [[ "${total}" -ne "${#positions[@]}" ]]; then
  echo "ERRO o baseline tem ${total} posições, esperava ${#positions[@]} (arquivo ausente ou incompleto)"
  exit 1
fi
[[ "${fail}" -eq 0 ]]
