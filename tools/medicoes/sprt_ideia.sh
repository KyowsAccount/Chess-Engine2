#!/usr/bin/env bash
# SPRT de uma ideia da busca: commit NOVO contra commit ANTIGO, os dois congelados em versions/ (nada do que se edita
# durante o teste muda o resultado). Uso, da raiz:  tools/medicoes/sprt_ideia.sh <novo> <antigo> <nome>
# Log completo, PGN e config.json (para retomar) em build/sprt/<nome>/; o resumo vai para tools/medicoes/logs/.
# Retomar um teste interrompido: repetir o mesmo comando.
# Protocolo: 8+0,08, semente 1, [0, 5]. CONC: partidas ao mesmo tempo (5, ou núcleos - 1 se for menos).
# EVAL_NOVO=rede.mnue e EVAL_ANTIGO=rede.mnue: a rede de cada lado; sem a variável, o lado usa a embutida no commit dele
# (mesmo commit nos dois lados mede só a avaliação). FASE=3 no nome do resumo.
# LIVRO=arquivo .epd ou .pgn: sem ele, 8moves_v3 quando há rede (o UHO passou a gerar dados de treino), senão UHO.
# RODADAS (2 partidas cada): sem ela, 6000; quando há rede, 12000 (+5 Elo pede perto de 15 mil partidas em média).
set -euo pipefail
livres=$(( $(nproc) - 1 ))
conc="${CONC:-$(( livres < 5 ? livres : 5 ))}"
tc=8+0.08
fase="${FASE:-2}"
cd "$(dirname "$0")/../.."
root="$(pwd)"
extra_novo=() extra_antigo=() sha="" sha_antigo=""
if [[ -n "${EVAL_NOVO:-}" ]]; then sha=$(sha256sum "$EVAL_NOVO" | cut -c1-16); fi
if [[ -n "${EVAL_ANTIGO:-}" ]]; then sha_antigo=$(sha256sum "$EVAL_ANTIGO" | cut -c1-16); fi
novo=$(git rev-parse --short "$1^{commit}")
antigo=$(git rev-parse --short "$2^{commit}")
nome="$3"
tools="$HOME/Tools"
fc="$tools/fastchess/fastchess-windows-x86-64/fastchess.exe"
if [[ -n "$sha$sha_antigo" ]]; then
  livro="${LIVRO:-$tools/books/8moves_v3.pgn}" rodadas="${RODADAS:-12000}"
else
  livro="${LIVRO:-$tools/books/UHO_Lichess_4852_v1.epd}" rodadas="${RODADAS:-6000}"
fi
[[ -f "$livro" ]] || { echo "livro não existe: $livro"; exit 1; }
livro="$(cygpath -am "$livro")"   # absoluto: o teste roda de dentro da pasta dele
formato="${livro##*.}"
a="$(cygpath -m "$(scripts/build_version.sh "$novo")")"; a="${a%.exe}.exe"
b="$(cygpath -m "$(scripts/build_version.sh "$antigo")")"; b="${b%.exe}.exe"
dir="build/sprt/$nome"
mkdir -p "$dir"
params="$novo $antigo $conc $sha $sha_antigo $(basename "$livro") $tc $rodadas"
if [[ -f "$dir/params.txt" && "$(cat "$dir/params.txt")" != "$params" ]]; then
  echo "este teste começou com outros parâmetros ($(cat "$dir/params.txt")); use outro nome"; exit 1
fi
# Copia a rede para a pasta do teste (retreinar durante o teste não muda o resultado) e devolve a opção do lado.
rede() {  # <arquivo> <nome da cópia> <binário>
  cp "$1" "$dir/$2"
  local caminho saida
  caminho="$(cygpath -m "$root/$dir/$2")"
  # uma rede recusada deixaria o teste medir o motor contra ele mesmo, calado
  saida=$(printf 'setoption name EvalFile value %s\nquit\n' "$caminho" | "$3")
  if grep -q "info string erro" <<<"$saida"; then echo "rede recusada: $saida" >&2; return 1; fi
  echo "option.EvalFile=$caminho"
}
if [[ -n "$sha" ]]; then opcao=$(rede "$EVAL_NOVO" rede.mnue "$a"); extra_novo=("$opcao"); fi
if [[ -n "$sha_antigo" ]]; then opcao=$(rede "$EVAL_ANTIGO" rede-antiga.mnue "$b"); extra_antigo=("$opcao"); fi
echo "$params" > "$dir/params.txt"
cd "$dir"
if [[ -f config.json ]]; then
  "$fc" -config file=config.json >> completo.log 2>&1
else
  "$fc" -engine cmd="$a" name=novo ${extra_novo[@]+"${extra_novo[@]}"} \
    -engine cmd="$b" name=antigo ${extra_antigo[@]+"${extra_antigo[@]}"} -each tc="$tc" option.Hash=16 \
    -openings file="$livro" format="$formato" order=random -srand 1 \
    -sprt elo0=0 elo1=5 alpha=0.05 beta=0.05 model=logistic -rounds "$rodadas" -repeat -concurrency "$conc" -ratinginterval 50 \
    -draw movenumber=60 movecount=10 score=15 -resign movecount=5 score=1000 \
    -pgnout file=jogos.pgn > completo.log 2>&1
fi
resumo="$root/tools/medicoes/logs/fase$fase-sprt-$nome-$novo-contra-$antigo-c$conc-tc$tc-s1.log"
{
  echo "novo=$novo antigo=$antigo tc=$tc concorrencia=$conc livro=$(basename "$livro") semente=1 sprt=[0,5] teto=$((rodadas * 2))${sha:+ rede=$(basename "$EVAL_NOVO") sha256=$sha}${sha_antigo:+ rede_antiga=$(basename "$EVAL_ANTIGO") sha256=$sha_antigo}"
  echo "estouros de tempo, lances ilegais ou quedas: $(grep -cE 'loses on time|makes an illegal move|disconnects|connection stalls' completo.log || true)"
  # o último bloco de resultados e o veredito, sem os avisos repetidos
  awk '/^Results of /{bloco=""; dentro=1} dentro{bloco=bloco $0 "\n"} END{printf "%s", bloco}' completo.log \
    | grep -vE '^(Warning|Info|Position|Moves|Started|Finished game)'
} > "$resumo"
cat "$resumo"
