#!/usr/bin/env node
// "Armadilhas": lances que muita gente joga numa posição e que perdem muito. O Mapinguari acha; o Stockfish confere.
//
//   node tools/lichess/armadilhas.mjs explore.tsv saida.json --motor build/chess_engine.exe [--juiz stockfish.exe]
//        [--min-jogos 100] [--min-parte 0.08] [--perda 150]
//
// explore.tsv vem de `datagen explore`. Um candidato é um lance com pelo menos MIN_JOGOS partidas e MIN_PARTE do total
// numa faixa de rating. É armadilha se perde PERDA centipeões em relação ao melhor, numa posição que não estava perdida,
// e deixa quem o jogou pelo menos RUIM centipeões atrás (deixar passar um mate e continuar ganhando não é armadilha).
// O juiz (Stockfish, GPL, usado como programa externo e nunca redistribuído) mede a mesma perda: "confirmada" diz se
// ele concorda. A saída traz a taxa de concordância.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import readline from 'node:readline';

const require = createRequire(import.meta.url);
const NOS = 300000, NOS_JUIZ = 600000;

const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1]; };
const motor = option('--motor'), juiz = option('--juiz');
const MIN_JOGOS = +(option('--min-jogos') || 100), MIN_PARTE = +(option('--min-parte') || 0.08);
const PERDA = +(option('--perda') || 150), PERDA_JUIZ = 100, RUIM = 100;
const [input, output] = args;
if (!input || !output || !motor) {
  console.error('Uso: node tools/lichess/armadilhas.mjs explore.tsv saida.json --motor MOTOR [--juiz STOCKFISH]');
  process.exit(2);
}

function uci(file) {
  const child = spawn(path.resolve(file), [], { stdio: ['pipe', 'pipe', 'ignore'] });
  const lines = readline.createInterface({ input: child.stdout });
  let waiting = null;
  let last = null;
  child.on('error', (error) => { console.error(`${file}: ${error.message}`); process.exit(1); });
  child.on('exit', (code) => { if (waiting) { console.error(`${file} saiu no meio da análise (código ${code})`); process.exit(1); } });
  lines.on('line', (line) => {
    const info = / score (cp|mate) (-?\d+).* pv (.+)$/.exec(line);
    if (line.startsWith('info') && info && !/ (lowerbound|upperbound) /.test(line)) {
      const value = +info[2];
      last = { cp: info[1] === 'cp' ? value : Math.sign(value) * (10000 - Math.abs(value)), pv: info[3].split(' ') };
    }
    const done = line.startsWith('bestmove') || line === 'readyok';
    if (done && waiting) { const next = waiting; waiting = null; next(last); }  // next pode registrar a espera seguinte
  });
  const send = (text) => child.stdin.write(text + '\n');
  return {
    // Nota (de quem joga) e linha principal; com `only`, só aquele lance na raiz.
    search(fen, nodes, only) {
      return new Promise((resolve) => {
        waiting = () => {
          last = null;
          waiting = resolve;
          send(`position fen ${fen}`);
          send(`go nodes ${nodes}${only ? ` searchmoves ${only}` : ''}`);
        };
        send('ucinewgame');
        send('isready');
      });
    },
    quit: () => send('quit'),
  };
}

// posição -> faixa -> lance -> [brancas, empates, pretas]
const positions = new Map();
for (const line of fs.readFileSync(input, 'utf8').split('\n')) {
  if (!line) continue;
  const [fen, move, band, w, d, b] = line.split('\t');
  if (!positions.has(fen)) positions.set(fen, [new Map(), new Map(), new Map(), new Map()]);
  positions.get(fen)[+band].set(move, [+w, +d, +b]);
}

const candidates = new Map(); // "fen lance" -> { fen, move, bands: [{faixa, jogos, parte, pontos}] }
for (const [fen, bands] of positions) {
  bands.forEach((moves, faixa) => {
    const total = [...moves.values()].reduce((s, r) => s + r[0] + r[1] + r[2], 0);
    for (const [move, [w, d, b]] of moves) {
      const jogos = w + d + b;
      if (jogos < MIN_JOGOS || jogos / total < MIN_PARTE) continue;
      const key = `${fen} ${move}`;
      if (!candidates.has(key)) candidates.set(key, { fen, move, bands: [] });
      const mine = fen.split(' ')[1] === 'w' ? w : b; // pontos de quem fez o lance
      candidates.get(key).bands.push({ faixa, jogos, parte: jogos / total, pontos: (mine + d / 2) / jogos });
    }
  });
}
console.error(`${positions.size} posições, ${candidates.size} lances populares para analisar`);

// Notação (SAN) para a página, calculada pelo mesmo núcleo do site.
const { loadCore } = require('../../app/test/helpers.cjs');
const core = loadCore();
const engine = uci(motor);
const judge = juiz ? uci(juiz) : null;
const bestOf = new Map();
const found = [];
let done = 0;
for (const c of candidates.values()) {
  if (!bestOf.has(c.fen)) bestOf.set(c.fen, await engine.search(c.fen, NOS));
  const best = bestOf.get(c.fen);
  if (++done % 200 === 0) console.error(`${done}/${candidates.size}, ${found.length} armadilhas`);
  if (best.cp < -100 || best.pv[0] === c.move) continue;
  const played = await engine.search(c.fen, NOS, c.move);
  if (best.cp - played.cp < PERDA || played.cp > -RUIM) continue;
  found.push({ ...c, melhor: best.pv[0], perda: best.cp - played.cp, mate: played.cp <= -9000, linha: played.pv.slice(0, 6) });
}
engine.quit();

let concordam = null;
if (judge) {
  concordam = 0;
  for (const t of found) {
    const best = await judge.search(t.fen, NOS_JUIZ);
    const played = await judge.search(t.fen, NOS_JUIZ, t.move);
    t.perdaJuiz = best.cp - played.cp;
    t.confirmada = t.perdaJuiz >= PERDA_JUIZ && played.cp <= -RUIM;
    if (t.confirmada) { concordam++; t.melhor = best.pv[0]; t.mate = played.cp <= -9000; t.linha = played.pv.slice(0, 6); }
  }
  judge.quit();
}

const san = (fen, move) => core.step(fen, move).san;
for (const t of found) {
  t.san = san(t.fen, t.move);
  t.melhorSan = san(t.fen, t.melhor);
  let fen = t.fen;
  t.linhaSan = t.linha.map((move) => {
    const step = core.step(fen, move);
    fen = step.fen;
    return step.san;
  });
}
found.sort((a, b) => Math.max(...b.bands.map((x) => x.jogos)) - Math.max(...a.bands.map((x) => x.jogos)));
const resumo = { posicoes: positions.size, lancesAnalisados: candidates.size, achadas: found.length, confirmadas: concordam };
fs.writeFileSync(output, JSON.stringify({ resumo, armadilhas: found }));
console.error(JSON.stringify(resumo));
