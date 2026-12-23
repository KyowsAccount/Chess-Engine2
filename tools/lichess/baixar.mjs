#!/usr/bin/env node
// Lê um mês do banco de partidas do Lichess (database.lichess.org, licença CC0) direto da rede, filtra e grava uma
// linha por partida: "rating_medio resultado lance lance ...". Para quando juntar o número pedido, sem baixar o resto.
//
//   node tools/lichess/baixar.mjs 2026-11 400000 saida.txt [rating_minimo]
//
// Fora: bullet (menos de 180 s estimados = base + 40 × incremento), BOTs, partidas com menos de 10 meios-lances e sem
// resultado. Nenhum nome, id ou relógio é gravado.
import fs from 'node:fs';
import readline from 'node:readline';
import { Readable } from 'node:stream';
import zlib from 'node:zlib';

const [month, wanted, out, minRating = '0'] = process.argv.slice(2);
if (!/^\d{4}-\d{2}$/.test(month || '') || !(+wanted > 0) || !out) {
  console.error('Uso: node tools/lichess/baixar.mjs AAAA-MM PARTIDAS SAIDA [rating_minimo]');
  process.exit(2);
}
const url = `https://database.lichess.org/standard/lichess_db_standard_rated_${month}.pgn.zst`;
const abort = new AbortController();
const res = await fetch(url, { signal: abort.signal, headers: { 'User-Agent': 'pgn-downloader' } });
if (!res.ok) throw new Error(`${res.status} em ${url}`);

const source = Readable.fromWeb(res.body);
const text = source.pipe(zlib.createZstdDecompress());
source.on('error', (error) => {   // o abort() do fim passa por aqui; qualquer outra queda tem de aparecer
  if (error.name === 'AbortError') return;
  console.error(`o download caiu: ${error.message}`);
  process.exit(1);
});
const file = fs.createWriteStream(out);
let tags = {};
let read = 0, kept = 0;

function keep(movetext) {
  const white = +tags.WhiteElo, black = +tags.BlackElo;
  if (!white || !black || (white + black) / 2 < +minRating) return;
  if (tags.WhiteTitle === 'BOT' || tags.BlackTitle === 'BOT' || tags.Termination === 'Abandoned') return;
  const clock = /^(\d+)\+(\d+)$/.exec(tags.TimeControl || '');
  if (!clock || +clock[1] + 40 * +clock[2] < 180) return;
  if (!['1-0', '0-1', '1/2-1/2'].includes(tags.Result)) return;
  // Comentários {…} (relógio e avaliação), números de lance, NAGs e o resultado saem; sobram os lances.
  const sans = movetext.replace(/\{[^}]*\}/g, ' ').split(/\s+/)
    .filter((t) => t && !/^(\d+\.+|\$\d+|1-0|0-1|1\/2-1\/2|\*)$/.test(t));
  if (sans.length < 10) return;
  file.write(`${Math.round((white + black) / 2)} ${tags.Result} ${sans.join(' ')}\n`);
  kept++;
}

for await (const line of readline.createInterface({ input: text, crlfDelay: Infinity })) {
  if (line.startsWith('[')) {
    const tag = /^\[(\w+) "(.*)"\]$/.exec(line);
    if (tag) tags[tag[1]] = tag[2];
  } else if (line) {
    keep(line);
    tags = {};
    if (++read % 200000 === 0) console.error(`lidas ${read}, guardadas ${kept}`);
    if (kept >= +wanted) break;
  }
}
abort.abort();
file.end(() => {
  console.error(`pronto: lidas ${read}, guardadas ${kept} -> ${out}`);
  process.exit(0);
});
