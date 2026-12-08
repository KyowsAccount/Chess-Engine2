#!/usr/bin/env bash
# Uso: negative_analysis.sh <chess-tools> <motor-real>
# Prova que o verificador de análise CONSEGUE reprovar: cada motor falso tem que
# dar saída 1 com a mensagem do defeito; o motor real tem que passar.
set -u
runner="$1"; real="$2"; here="$(cd "$(dirname "$0")" && pwd)"; fail=0

expect_fail() {  # modo, trecho do cenário, texto esperado na saída
  out="$("${runner}" check-analysis --engine "${here}/fake_a_$1.sh" --only "$2" 2>&1)"; code=$?
  if [[ ${code} -eq 1 ]] && grep -q -- "$3" <<<"${out}"; then
    echo "OK    fake_a_$1 reprovado em \"$2\" com \"$3\""
  else
    echo "ERRO  fake_a_$1: saída ${code}, esperava 1 e \"$3\""; echo "${out}" | tail -4 | sed 's/^/      | /'; fail=$((fail + 1))
  fi
}

expect_fail instant     "go infinite + stop"       "respondeu bestmove sozinho"
expect_fail nostop      "go infinite + stop"       "ERRO"
expect_fail slowstop    "go infinite + stop"       "stop levou"
expect_fail illegalpv   "go infinite + stop"       "é inválido"
expect_fail doublebest  "go infinite + stop"       "2 linhas bestmove"
expect_fail blocking    "isready durante a busca"  "isready levou"
expect_fail multipv_dup "MultiPV 3 (posição"       "mesmo lance"

out="$("${runner}" check-analysis --engine "${real}" 2>&1)"; code=$?
if [[ ${code} -eq 0 ]]; then echo "OK    controle positivo (motor real): $(tail -1 <<<"${out}")"
else echo "ERRO  controle positivo: saída ${code}"; echo "${out}" | tail -6 | sed 's/^/      | /'; fail=$((fail + 1)); fi

echo "${fail} falha(s)."
[[ ${fail} -eq 0 ]]
