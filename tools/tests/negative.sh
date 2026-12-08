#!/usr/bin/env bash
# Uso: negative.sh <chess-tools> <motor-real>
# Prova que o juiz CONSEGUE reprovar: cada motor falso tem que dar saída 1 e a
# mensagem certa; o controle positivo (motor real) tem que dar saída 0.
set -u
runner="$1"; real="$2"; here="$(cd "$(dirname "$0")" && pwd)"; fail=0

expect_fail() {  # arquivo, texto esperado na saída
  out="$("${runner}" play --engine1 "${here}/$1" --engine2 "${real}" --games 1 --tc 300+0 --random-plies 0 2>&1)"; code=$?
  if [[ ${code} -eq 1 ]] && grep -q "$2" <<<"${out}"; then
    echo "OK    $1 reprovado com \"$2\" (saída ${code})"
  else
    echo "ERRO  $1: saída ${code}, esperava 1 e \"$2\""; echo "${out}" | tail -6 | sed 's/^/      | /'; fail=$((fail + 1))
  fi
}

expect_fail fake_illegal.sh "LANCE ILEGAL"
expect_fail fake_slow.sh "ESTOURO DE TEMPO"
expect_fail fake_hang.sh "ESTOURO DE TEMPO"
expect_fail fake_crash.sh "FALHA DO MOTOR"

out="$("${runner}" play --engine1 "${real}" --games 2 --tc 300+10 --seed 3 2>&1)"; code=$?
if [[ ${code} -eq 0 ]] && grep -q "RESULTADO: OK" <<<"${out}"; then
  echo "OK    controle positivo (motor real) aprovado (saída ${code})"
else
  echo "ERRO  controle positivo: saída ${code}"; echo "${out}" | tail -8 | sed 's/^/      | /'; fail=$((fail + 1))
fi

echo "${fail} falha(s)."
[[ ${fail} -eq 0 ]]
