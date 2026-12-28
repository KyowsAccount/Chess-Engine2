// Adaptador UCI dos níveis do app. Joga com o MESMO código (levels.js) e o MESMO motor (WebAssembly) do app, para que
// as partidas de medição (tools/chess-tools play) meçam exatamente o que o app joga. Só o necessário para partidas:
// uci, isready, ucinewgame, setoption (Level, Seed, Config), position, go (ignora os relógios: o nível manda), quit.
// Uso: chess-tools play --engine1 app/test/levels_uci.sh --engine1-option Level=casual --engine1-option Seed=7 ...
// Config é um JSON que sobrepõe campos do nível, só para calibrar degraus sem mexer no código (ex.: {"erro":0.3,"depth":1}).
// A medição final usa só Level: o que vale é o que está em levels.js.
const readline = require('node:readline');
const { loadCore } = require('./helpers.cjs');
const { LEVELS, chooseEngineMove } = require('../src/levels.js');
const { BOOK_DATA } = require('../src/book-data.js');
const { makeBook } = require('../src/book.js');
const { historyFrom } = require('../src/util.js');

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const core = loadCore();
const book = makeBook(BOOK_DATA);
let level = 'medio', fen = START, fens = [START], moves = [], rng = Math.random, override = {};
const OWN = Object.keys(LEVELS).filter((k) => LEVELS[k].motor !== 'stockfish');  // os níveis do Stockfish não passam por aqui

// Sorteio com semente (mulberry32): a mesma semente repete as mesmas escolhas.
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const send = (s) => process.stdout.write(s + '\n');

function setPosition(tokens) {
  let i = 1;
  if (tokens[i] === 'startpos') { fen = START; i++; }
  else if (tokens[i] === 'fen') { fen = tokens.slice(i + 1, i + 7).join(' '); i += 7; }
  fens = [fen]; moves = [];
  if (tokens[i] === 'moves') for (const m of tokens.slice(i + 1)) { const s = core.step(fen, m); if (!s) break; fen = s.fen; fens.push(fen); moves.push(m); }
}

async function go() {
  const legal = core.legal(fen).moves;
  const uci = await chooseEngineMove({
    fen, cfg: { ...LEVELS[level], ...override }, legal, bookMoves: book.replies(fen), rng,
    history: historyFrom(fens, moves),
    analyze: async (f, d, t, n, h) => core.analyze(f, d, t, n, h),
  });
  send(`bestmove ${uci || '0000'}`);
}

const rl = readline.createInterface({ input: process.stdin });
let queue = Promise.resolve();
rl.on('line', (line) => {
  queue = queue.then(async () => {
    const t = line.trim().split(/\s+/), cmd = t[0];
    if (cmd === 'uci') {
      send('id name Mapinguari-niveis'); send('id author Chess-Engine2 project');
      send(`option name Level type combo default medio ${OWN.map((k) => `var ${k}`).join(' ')}`);
      send('option name Seed type spin default 0 min 0 max 2147483647');
      send('option name Config type string default {}');
      send('uciok');
    } else if (cmd === 'isready') send('readyok');
    else if (cmd === 'setoption') {
      const name = t[2], value = t.slice(4).join(' ');
      if (name.toLowerCase() === 'level' && OWN.includes(value)) level = value;
      else if (name.toLowerCase() === 'config') override = JSON.parse(value);
      else if (name.toLowerCase() === 'seed') rng = +value ? seeded(+value) : Math.random;
    } else if (cmd === 'position') setPosition(t);
    else if (cmd === 'go') await go();
    else if (cmd === 'quit') process.exit(0);
  });
});
rl.on('close', () => queue.then(() => process.exit(0)));
