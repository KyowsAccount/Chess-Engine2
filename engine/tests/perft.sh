#!/usr/bin/env bash
# Uso: perft.sh <binario-do-motor> <quick|full|keys|deep>
# Roda cada linha de perft_suite.txt pelo comando de texto do motor
# ("position fen ..." + "go perft N") e compara o total com o esperado.
# quick = só as linhas "quick"; full = todas menos as "deep"; deep = só as "deep" (alguns minutos).
# keys = as linhas "quick" com "go perftkeys N": além do total, exige KeyErrors 0 (a chave Zobrist incremental bate com o
# recálculo completo em todo nó, e desfazer o lance devolve a chave de antes).
set -u

engine="$1"
mode="${2:-quick}"
case "${mode}" in quick|full|keys|deep) ;; *) echo "ERRO modo desconhecido: ${mode} (use quick, full, keys ou deep)"; exit 2 ;; esac
suite="$(dirname "$0")/perft_suite.txt"
fail=0
total=0

while IFS=';' read -r name fen depth expected group; do
  [[ -z "${name}" || "${name}" == \#* ]] && continue
  group="${group%$'\r'}"  # com CRLF no arquivo, "quick" nunca batia e o teste passava sem rodar nenhum caso
  if [[ ( "${mode}" == "quick" || "${mode}" == "keys" ) && "${group}" != "quick" ]]; then continue; fi
  if [[ "${mode}" == "full" && "${group}" == "deep" ]]; then continue; fi
  if [[ "${mode}" == "deep" && "${group}" != "deep" ]]; then continue; fi
  total=$((total + 1))
  cmd="perft"; [[ "${mode}" == "keys" ]] && cmd="perftkeys"
  out="$(printf 'position fen %s\ngo %s %s\nquit\n' "${fen}" "${cmd}" "${depth}" | "${engine}")"
  got="$(printf '%s\n' "${out}" | awk '/^Nodes:/ {print $2}')"
  ms="$(printf '%s\n' "${out}" | awk '/^Time:/ {print $2}')"
  if [[ "${mode}" == "keys" ]]; then
    kerr="$(printf '%s\n' "${out}" | awk '/^KeyErrors:/ {print $2}')"
    if [[ "${got}" == "${expected}" && "${kerr}" == "0" ]]; then
      printf 'OK    %-16s d%s  %12s nós  chave Zobrist: 0 divergências\n' "${name}" "${depth}" "${got}"
    else
      printf 'ERRO  %-16s d%s  nós "%s" (esperado %s), divergências de chave "%s"\n' "${name}" "${depth}" "${got}" "${expected}" "${kerr}"
      fail=$((fail + 1))
    fi
    continue
  fi
  if [[ "${got}" == "${expected}" ]]; then
    printf 'OK    %-16s d%s  %12s nós  %6s ms\n' "${name}" "${depth}" "${got}" "${ms}"
  else
    printf 'ERRO  %-16s d%s  esperado %s, obtido "%s"\n' "${name}" "${depth}" "${expected}" "${got}"
    fail=$((fail + 1))
  fi
done < "${suite}"

echo "${total} casos, ${fail} falha(s)."
[[ "${total}" -gt 0 ]] || { echo "ERRO nenhum caso rodou (suíte vazia ou modo desconhecido)"; exit 1; }
[[ "${fail}" -eq 0 ]]
