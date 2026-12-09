#!/usr/bin/env bash
# Baixa partidas de jogadores fortes do Lichess (API pública de partidas) para montar o livro de aberturas.
# Uso: tools/livro/baixar.sh PASTA_DE_SAIDA [JOGADORES_POR_RITMO=100] [PARTIDAS_POR_JOGADOR=250]
# - A PASTA_DE_SAIDA fica FORA do repositório: os PGN brutos têm nomes de jogadores e ids da FIDE e não são commitados.
# - Um pedido por vez, 1 s entre pedidos, 65 s de espera depois de um 429 (regra do Lichess). Pode ser interrompido e retomado
#   (arquivos já baixados são pulados). User-Agent genérico.
# - A lista de jogadores vem do ranking do dia (clássico, rápido e blitz); ela não é guardada no repositório.
set -u
out=${1:?pasta de saída (fora do repositório)}; n=${2:-100}; max=${3:-250}
ua="chess-analysis-client/1.0"
mkdir -p "$out"
if [ ! -s "$out/jogadores.txt" ]; then
  for perf in classical rapid blitz; do
    curl -sS -m 60 -A "$ua" -H "Accept: application/json" "https://lichess.org/api/player/top/$n/$perf" \
      | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const u of JSON.parse(s).users)console.log(u.username)})'
    sleep 2
  done | sort -u > "$out/jogadores.txt"
  date -u +%Y-%m-%d > "$out/data-do-ranking.txt"
fi
total=$(wc -l < "$out/jogadores.txt"); i=0
echo "$total jogadores (ranking de $(cat "$out/data-do-ranking.txt"))"
while read -r user; do
  i=$((i+1)); f="$out/p$(printf %04d "$i").pgn"
  [ -s "$f" ] && continue
  for tentativa in 1 2 3; do
    code=$(curl -sS -m 300 -A "$ua" -H "Accept: application/x-chess-pgn" -o "$f.tmp" -w "%{http_code}" \
      "https://lichess.org/api/games/user/$user?max=$max&rated=true&perfType=classical,rapid,blitz&opening=false&clocks=false&evals=false&moves=true&tags=true" 2>/dev/null)
    if [ "$code" = 200 ]; then mv "$f.tmp" "$f"; break; fi
    rm -f "$f.tmp"
    if [ "$code" = 429 ]; then echo "429 em $i/$total: esperando 65 s"; sleep 65; else echo "HTTP $code em $i/$total (tentativa $tentativa)"; sleep 5; fi
  done
  [ $((i % 25)) -eq 0 ] && echo "$i/$total feitos"
  sleep 1
done < "$out/jogadores.txt"
echo "baixar-terminado: $(cat "$out"/p*.pgn | grep -c '^\[Event') partidas em $(ls "$out"/p*.pgn | wc -l) arquivos"
