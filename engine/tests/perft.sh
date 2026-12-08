#!/usr/bin/env bash
# Uso: perft.sh <binario-do-motor> <quick|full>
# Roda cada linha de perft_suite.txt pelo comando de texto do motor
# ("position fen ..." + "go perft N") e compara o total com o esperado.
# quick = só as linhas "quick"; full = todas.
set -u

engine="$1"
mode="${2:-quick}"
suite="$(dirname "$0")/perft_suite.txt"
fail=0
total=0

while IFS=';' read -r name fen depth expected group; do
  [[ -z "${name}" || "${name}" == \#* ]] && continue
  if [[ "${mode}" == "quick" && "${group}" != "quick" ]]; then continue; fi
  total=$((total + 1))
  out="$(printf 'position fen %s\ngo perft %s\nquit\n' "${fen}" "${depth}" | "${engine}")"
  got="$(printf '%s\n' "${out}" | awk '/^Nodes:/ {print $2}')"
  ms="$(printf '%s\n' "${out}" | awk '/^Time:/ {print $2}')"
  if [[ "${got}" == "${expected}" ]]; then
    printf 'OK    %-16s d%s  %12s nós  %6s ms\n' "${name}" "${depth}" "${got}" "${ms}"
  else
    printf 'ERRO  %-16s d%s  esperado %s, obtido "%s"\n' "${name}" "${depth}" "${expected}" "${got}"
    fail=$((fail + 1))
  fi
done < "${suite}"

echo "${total} casos, ${fail} falha(s)."
[[ "${fail}" -eq 0 ]]
