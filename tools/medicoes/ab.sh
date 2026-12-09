#!/usr/bin/env bash
# Mede uma versão nova do motor contra uma versão de referência (protocolo em tools/medicoes/fase5.md) e guarda TUDO em
# tools/medicoes/logs/: o comando exato, a data, o commit e a saída inteira da ferramenta.
#
# Uso: tools/medicoes/ab.sh NOME_DA_VERSAO CAMINHO_DA_VERSAO CAMINHO_DA_REFERENCIA [PARTIDAS] [SEMENTE] [CONTROLE_DE_TEMPO]
#   ex.: tools/medicoes/ab.sh tt build/chess_engine /tmp/versoes/base 400 1000 1000+20
# Deixe a máquina parada: a força depende do tempo de CPU.
set -euo pipefail
cd "$(dirname "$0")/../.."

nome=${1:?nome da versão (ex.: tt)}; nova=${2:?caminho da versão}; ref=${3:?caminho da referência}
partidas=${4:-400}; semente=${5:-1000}; tc=${6:-1000+20}
refnome=$(basename "$ref")
mkdir -p tools/medicoes/logs
log="tools/medicoes/logs/ab-${nome}-contra-${refnome}-${partidas}p-tc${tc}-s${semente}.log"

cmd=(tools/target/release/chess-tools play --engine1 "$nova" --engine2 "$ref"
  --games "$partidas" --tc "$tc" --seed "$semente" --concurrency 3)

{
  echo "# $(date -u +%Y-%m-%dT%H:%M:%SZ)  commit $(git rev-parse --short HEAD)  $(nproc) núcleos"
  echo "# versão: $nome ($(sha256sum "$nova" | cut -c1-12))  referência: $refnome ($(sha256sum "$ref" | cut -c1-12))"
  echo "# comando: ${cmd[*]}"
  echo
  set +e; "${cmd[@]}"; status=$?; set -e
  echo; echo "# saída da ferramenta: $status (0 = nenhuma falha de nenhum lado)"
} 2>&1 | tee "$log" | grep -E "^# versão|Motor 1 \(|Placar do motor 1|Falhas do motor|RESULTADO"
echo "registrado em $log"
