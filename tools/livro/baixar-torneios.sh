#!/usr/bin/env bash
# Baixa partidas de arenas (torneios abertos) finalizadas do Lichess: jogadores de TODOS os níveis, sem escolher ninguém.
# Uso: tools/livro/baixar-torneios.sh PASTA_DE_SAIDA [ARENAS=20]     (a PASTA fica FORA do repositório: os PGN têm nomes)
# Um pedido por vez, 65 s de espera depois de um 429, User-Agent genérico; pode ser retomado. Só xadrez padrão, valendo Elo, bullet/blitz/rapid.
set -u
out=${1:?pasta de saída (fora do repositório)}; n=${2:-20}; ua="chess-analysis-client/1.0"
mkdir -p "$out"
if [ ! -s "$out/arenas.txt" ]; then
  curl -sS -m 60 -A "$ua" -H "Accept: application/json" "https://lichess.org/api/tournament" \
    | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const t of JSON.parse(s).finished||[])if(t.variant&&t.variant.key==="standard"&&t.rated&&["bullet","blitz","rapid"].includes(t.perf&&t.perf.key))console.log(t.id)})' \
    | head -n "$n" > "$out/arenas.txt"
fi
total=$(wc -l < "$out/arenas.txt"); i=0; echo "$total arenas"
while read -r id; do
  i=$((i+1)); f="$out/t$(printf %04d "$i").pgn"; [ -s "$f" ] && continue
  for tentativa in 1 2 3; do
    code=$(curl -sS -m 900 -A "$ua" -H "Accept: application/x-chess-pgn" -o "$f.tmp" -w "%{http_code}" \
      "https://lichess.org/api/tournament/$id/games?moves=true&tags=true&clocks=false&evals=false&opening=false" 2>/dev/null)
    if [ "$code" = 200 ]; then mv "$f.tmp" "$f"; break; fi
    rm -f "$f.tmp"
    if [ "$code" = 429 ]; then echo "429 em $i/$total: esperando 65 s"; sleep 65; else echo "HTTP $code em $i/$total (tentativa $tentativa)"; sleep 5; fi
  done
  echo "$i/$total feitas"; sleep 1
done < "$out/arenas.txt"
echo "torneios-terminado: $(cat "$out"/t*.pgn | grep -c '^\[Event') partidas em $(ls "$out"/t*.pgn | wc -l) arquivos"
