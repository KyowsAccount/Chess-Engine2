// Confere o leitor de PGN contra partidas REAIS do Lichess e do Chess.com, baixadas por você (não vão no repositório).
// Todo lance de todo jogo de xadrez padrão tem de virar um lance legal, e o resultado tem de bater com o fim da partida.
//
// Uso: node app/test/real_games.cjs [--lichess arquivo.ndjson] [--chesscom mes.json]...
//   Lichess:   curl -A "um-nome-de-cliente/1.0" -H "Accept: application/x-ndjson" \
//                "https://lichess.org/api/games/user/USUARIO?max=80&moves=true&tags=true&opening=true" -o lichess.ndjson
//              (o Lichess bloqueia o User-Agent padrão do curl; navegadores não têm esse problema)
//   Chess.com: curl -A "um-nome-de-cliente/1.0" "https://api.chess.com/pub/player/USUARIO/games/AAAA/MM" -o mes.json
const fs = require('node:fs');
const { loadCore } = require('./helpers.cjs');
const { parsePgn, gameSetup, replayGame } = require('../src/pgn.js');

const args = process.argv.slice(2), files = [];
for (let i = 0; i < args.length; i += 2) {
  if (!['--lichess', '--chesscom'].includes(args[i]) || !args[i + 1]) { console.log('uso: node app/test/real_games.cjs [--lichess arquivo.ndjson] [--chesscom mes.json]...'); process.exit(2); }
  files.push([args[i].slice(2), args[i + 1]]);
}
if (!files.length) { console.log('Nenhum arquivo informado: nada a conferir (veja o cabeçalho deste arquivo).'); process.exit(0); }

const core = loadCore();
const legalFn = (fen) => core.legal(fen), stepFn = (fen, uci) => core.step(fen, uci);

(async () => {
  let ok = 0, recusadas = 0, erros = 0, plies = 0;
  const mortes = [], variantes = {};
  for (const [fonte, arquivo] of files) {
    const raw = fs.readFileSync(arquivo, 'utf8');
    const jogos = fonte === 'lichess'
      ? raw.split('\n').filter(Boolean).map((l) => { const g = JSON.parse(l); return { id: g.id, variant: g.variant, fen: g.initialFen, sans: (g.moves || '').split(' ').filter(Boolean), result: g.winner ? (g.winner === 'white' ? '1-0' : '0-1') : '1/2-1/2', aborted: g.status === 'aborted' || g.status === 'noStart' }; })
      : JSON.parse(raw).games.map((g) => { const [p] = parsePgn(g.pgn); return { id: g.url, variant: g.rules, fen: p.tags.FEN, sans: p.sans, result: p.result, pgnVariant: p.tags.Variant, tags: p.tags }; });
    let n = 0;
    for (const j of jogos) {
      n++;
      const setup = gameSetup({ tags: { Variant: j.variant === 'chess' || j.variant === 'standard' ? '' : j.variant, FEN: j.fen } });
      if (setup.error) { recusadas++; variantes[j.variant] = (variantes[j.variant] || 0) + 1; continue; }
      if (!j.sans.length) { recusadas++; variantes['sem lances'] = (variantes['sem lances'] || 0) + 1; continue; }
      const r = await replayGame({ fen: setup.fen, sans: j.sans, legalFn, stepFn });
      plies += r.plies.length;
      const last = r.plies[r.plies.length - 1];
      let problema = r.error ? `lance ${r.error.index + 1} (${r.error.san}): ${r.error.text}` : null;
      if (!problema && last && last.status === 2) {                  // terminou em xeque-mate: o resultado tem de bater
        const esperado = last.white ? '1-0' : '0-1';
        if (j.result !== esperado) problema = `xeque-mate mas o resultado é ${j.result}`;
      }
      if (!problema && last && last.status === 3 && j.result !== '1/2-1/2') problema = `afogamento mas o resultado é ${j.result}`;
      if (problema) { erros++; mortes.push(`${fonte} ${j.id}: ${problema}`); } else ok++;
    }
    console.log(`${fonte} ${arquivo}: ${n} partidas lidas`);
  }
  console.log(`\nxadrez padrão repetido sem erro: ${ok} partidas (${plies} lances) | recusadas por variante: ${recusadas} ${JSON.stringify(variantes)} | com problema: ${erros}`);
  for (const m of mortes.slice(0, 15)) console.log('  PROBLEMA ' + m);
  process.exit(erros ? 1 : 0);
})();
