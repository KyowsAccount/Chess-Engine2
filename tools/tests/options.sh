#!/usr/bin/env bash
# Uso: options.sh <chess-tools>
# Confere o tratamento das opções por motor: nome desconhecido e UCI_Elo sem
# UCI_LimitStrength são recusados ANTES de jogar; nomes certos (em qualquer
# caixa) chegam ao motor com a grafia oficial.
set -u
runner="$1"; here="$(cd "$(dirname "$0")" && pwd)"; fake="${here}/fake_options.sh"; fail=0
log="$(mktemp)"; trap 'rm -f "${log}"' EXIT

run() { FAKE_LOG="${log}" "${runner}" play --engine1 "${fake}" --games 0 "$@" 2>&1; }

expect() {  # descrição, saída esperada, texto esperado, argumentos...
  local desc="$1" code_wanted="$2" text="$3"; shift 3
  : > "${log}"; out="$(run "$@")"; code=$?
  if [[ ${code} -eq ${code_wanted} ]] && grep -q -- "${text}" <<<"${out}"; then echo "OK    ${desc}"
  else echo "ERRO  ${desc}: saída ${code} (esperava ${code_wanted}) e \"${text}\""; echo "${out}" | tail -3 | sed 's/^/      | /'; fail=$((fail + 1)); fi
}

expect "nome de opção com erro de digitação é recusado" 2 'a opção "UCI_ELOO" não existe' --engine1-option UCI_ELOO=1500
expect "UCI_Elo sem UCI_LimitStrength é recusado" 2 'UCI_Elo só vale com UCI_LimitStrength=true' --engine1-option UCI_Elo=1500
expect "UCI_LimitStrength=false com UCI_Elo é recusado" 2 'UCI_Elo só vale' --engine1-option UCI_Elo=1500 --engine1-option UCI_LimitStrength=false
expect "formato sem = é recusado" 2 'use NOME=VALOR' --engine1-option Threads
expect "opção válida é aceita" 0 'RESULTADO: OK' --engine1-option uci_limitstrength=true --engine1-option UCI_ELO=1500 --engine1-option threads=1

# O motor tem que ter recebido os nomes OFICIAIS, na ordem, depois do handshake.
: > "${log}"; run --engine1-option uci_limitstrength=true --engine1-option UCI_ELO=1500 --engine1-option threads=1 >/dev/null
for want in "setoption name UCI_LimitStrength value true" "setoption name UCI_Elo value 1500" "setoption name Threads value 1"; do
  if grep -qxF "${want}" "${log}"; then echo "OK    motor recebeu: ${want}"
  else echo "ERRO  motor NÃO recebeu: ${want}"; sed 's/^/      | /' "${log}" | head -8; fail=$((fail + 1)); fi
done
echo "${fail} falha(s)."
[[ ${fail} -eq 0 ]]
