#!/usr/bin/env bash
# SPRT de uma ideia da busca: commit NOVO contra commit ANTIGO, os dois congelados em versions/ (nada do que se edita
# durante o teste muda o resultado). Uso, da raiz:  tools/medicoes/sprt_ideia.sh <novo> <antigo> <nome>
# Log completo, PGN e config.json (para retomar) em build/sprt/<nome>/; o resumo vai para tools/medicoes/logs/.
# Retomar um teste interrompido: repetir o mesmo comando.
# Protocolo fixo da Fase 2: 8+0,08, 5 em paralelo, UHO, semente 1, [0, 5], teto de 6000 rodadas (12000 partidas).
# EVAL_NOVO=rede.mnue: o lado "novo" joga com essa rede e o "antigo" com a avaliação padrão do commit dele, ou seja,
# a rede embutida (mesmo commit nos dois lados mede só a avaliação); FASE=3 no nome do resumo.
# CONC=4 deixa núcleos livres para trabalhar durante o teste (o número entra no nome do resumo).
set -euo pipefail
conc="${CONC:-5}"
fase="${FASE:-2}"
cd "$(dirname "$0")/../.."
root="$(pwd)"
extra=()
sha=""
if [[ -n "${EVAL_NOVO:-}" ]]; then sha=$(sha256sum "$EVAL_NOVO" | cut -c1-16); fi
novo=$(git rev-parse --short "$1^{commit}")
antigo=$(git rev-parse --short "$2^{commit}")
nome="$3"
tools="$HOME/Tools"
fc="$tools/fastchess/fastchess-windows-x86-64/fastchess.exe"
livro="$(cygpath -m "$tools/books/UHO_Lichess_4852_v1.epd")"
a="$(cygpath -m "$(scripts/build_version.sh "$novo")")"; a="${a%.exe}.exe"
b="$(cygpath -m "$(scripts/build_version.sh "$antigo")")"; b="${b%.exe}.exe"
dir="build/sprt/$nome"
mkdir -p "$dir"
params="$novo $antigo $conc $sha"
if [[ -f "$dir/params.txt" && "$(cat "$dir/params.txt")" != "$params" ]]; then
  echo "este teste começou com outros parâmetros ($(cat "$dir/params.txt")); use outro nome"; exit 1
fi
if [[ -n "$sha" ]]; then
  cp "$EVAL_NOVO" "$dir/rede.mnue"   # retreinar durante o teste não muda o resultado
  extra=(option.EvalFile="$(cygpath -m "$root/$dir/rede.mnue")")
  # uma rede recusada deixaria o teste medir clássica contra clássica, calado
  saida=$(printf 'setoption name EvalFile value %s\nquit\n' "${extra[0]#option.EvalFile=}" | "$a")
  if grep -q "info string erro" <<<"$saida"; then echo "rede recusada: $saida"; exit 1; fi
fi
echo "$params" > "$dir/params.txt"
cd "$dir"
if [[ -f config.json ]]; then
  "$fc" -config file=config.json >> completo.log 2>&1
else
  "$fc" -engine cmd="$a" name=novo ${extra[@]+"${extra[@]}"} -engine cmd="$b" name=antigo -each tc=8+0.08 option.Hash=16 \
    -openings file="$livro" format=epd order=random -srand 1 \
    -sprt elo0=0 elo1=5 alpha=0.05 beta=0.05 model=logistic -rounds 6000 -repeat -concurrency "$conc" -ratinginterval 50 \
    -draw movenumber=60 movecount=10 score=15 -resign movecount=5 score=1000 \
    -pgnout file=jogos.pgn > completo.log 2>&1
fi
resumo="$root/tools/medicoes/logs/fase$fase-sprt-$nome-$novo-contra-$antigo-c$conc-tc8+0.08-s1.log"
{
  echo "novo=$novo antigo=$antigo tc=8+0.08 concorrencia=$conc livro=UHO_Lichess_4852_v1.epd semente=1 sprt=[0,5] teto=12000${sha:+ rede=$(basename "$EVAL_NOVO") sha256=$sha}"
  echo "estouros de tempo, lances ilegais ou quedas: $(grep -cE 'loses on time|makes an illegal move|disconnects|connection stalls' completo.log || true)"
  # o último bloco de resultados e o veredito, sem os avisos repetidos
  awk '/^Results of /{bloco=""; dentro=1} dentro{bloco=bloco $0 "\n"} END{printf "%s", bloco}' completo.log \
    | grep -vE '^(Warning|Info|Position|Moves|Started|Finished game)'
} > "$resumo"
cat "$resumo"
