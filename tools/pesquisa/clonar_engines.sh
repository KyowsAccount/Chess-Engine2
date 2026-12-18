#!/usr/bin/env bash
# Reclona as engines estudadas na Fase 1 nos commits fixados em docs/research/dados/versoes-estudadas.md.
# Uso: clonar_engines.sh <pasta-destino> [nome ...]     (sem nomes: todas)
# O código fica FORA do repositório (GPL): escolha uma pasta fora dele. Clone parcial: histórico completo, sem os blobs antigos.
set -euo pipefail
destino="${1:?uso: clonar_engines.sh <pasta-destino> [nome ...]}"; shift || true
tabela="$(dirname "$0")/../../docs/research/dados/versoes-estudadas.md"
mkdir -p "$destino"
# colunas da tabela: | nome | [dono/repo](url) | licença | `hash` | data | commits |
grep -E '^\| [a-z0-9-]+ \|.*`[0-9a-f]{40}`' "$tabela" | while IFS='|' read -r _ nome repo _ hash _; do
  nome="$(echo "$nome" | xargs)"; hash="$(echo "$hash" | tr -d '` ')"
  repo="$(echo "$repo" | sed -E 's/.*\(https:\/\/github.com\/([^)]*)\).*/\1/')"
  if [ "$#" -gt 0 ] && [[ ! " $* " =~ " $nome " ]]; then continue; fi
  [ -d "$destino/$nome" ] && { echo "$nome: já existe, pulado"; continue; }
  GIT_LFS_SKIP_SMUDGE=1 git -c core.longpaths=true clone --filter=blob:none --quiet --no-checkout "https://github.com/$repo" "$destino/$nome"
  # Posiciona o HEAD no hash antes de montar os arquivos: assim o git só baixa os blobs do commit fixado, não os do HEAD atual.
  git -C "$destino/$nome" update-ref --no-deref HEAD "$hash"
  git -C "$destino/$nome" read-tree HEAD
  GIT_LFS_SKIP_SMUDGE=1 git -C "$destino/$nome" checkout-index --all --force
  echo "$nome: $(git -C "$destino/$nome" rev-parse HEAD)"
done
