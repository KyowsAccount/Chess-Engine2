#!/usr/bin/env node
// Mede o selo Brilhante do app, com o motor do site (build-wasm/engine.wasm):
//   problemas: sacrifícios de verdade dos problemas do Lichess (a solução é o único lance bom). Quantos ganham o selo?
//   partidas:  lances que o app chama de Brilhante em partidas. Quantos o Stockfish confirma?
//
//   node tools/medicoes/brilhantes.mjs problemas
//   node tools/medicoes/brilhantes.mjs partidas ARQUIVO.pgn QUANTAS --juiz stockfish.exe
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import readline from 'node:readline';

const require = createRequire(import.meta.url);
const { loadCore } = require('../../app/test/helpers.cjs');
const { labelPly, winChance, BRILLIANT } = require('../../app/src/labels.js');
const { parsePgn, sanToUci } = require('../../app/src/pgn.js');
const { parseFen, sq } = require('../../app/src/util.js');

const core = loadCore();
const DEPTH = 12, VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// MIN_GAP muda o corte da folga só nesta medição (0 = todos os candidatos, para escolher o número pelos dados).
if (process.env.MIN_GAP !== undefined) BRILLIANT.minGap = +process.env.MIN_GAP;

// Folga do lance sobre o melhor outro lance, em chance de vitória, numa profundidade (para escolher o corte).
async function gapAt(depth, fen, uci) {
  const lines = await analyzeAt(depth)(fen);
  const mine = lines.find((l) => l.pv[0] === uci), other = lines.find((l) => l.pv[0] !== uci);
  return mine && other ? +(winChance(mine.score) - winChance(other.score)).toFixed(3) : null;
}

const cache = new Map();
const analyzeAt = (depth) => async (fen) => {
  const key = `${depth}|${fen}`;
  if (!cache.has(key)) cache.set(key, core.analyze(fen, depth, 0, 2));
  return cache.get(key);
};
const engine = { material: async (f) => core.material(f), step: async (f, m) => core.step(f, m), legal: async (f) => (core.legal(f) || {}).moves || null };

async function label(fenBefore, uci, inCheck) {
  const s = core.step(fenBefore, uci);
  return labelPly({
    analyze: analyzeAt(DEPTH), confirm: analyzeAt(DEPTH + 4), engine, fenBefore, fenAfter: s.fen, uci,
    moverIsWhite: fenBefore.split(' ')[1] === 'w', legalCount: core.legal(fenBefore).moves.length, inBook: false,
    afterStatus: s.status, prev: { status: inCheck ? 1 : 0, legalCount: 1 },
  });
}

// O adversário pode tomar, depois deste lance, uma peça de pelo menos 3 pontos?
function pieceEnPrise(fenAfter) {
  const { board } = parseFen(fenAfter);
  return core.legal(fenAfter).moves.some((m) => { const v = board[sq(m.slice(2, 4))]; return v && VALUE[v.toLowerCase()] >= 3; });
}

async function puzzles() {
  const rows = fs.readFileSync(new URL('./taticas/posicoes.tsv', import.meta.url), 'utf8').trim().split(/\r?\n/).slice(1).map((l) => l.split('\t'));
  let total = 0, hit = 0;
  const missed = {};
  for (const [, , id, , fen0, moves, themes] of rows) {
    if (!themes.includes('sacrifice')) continue;
    const list = moves.split(' ');
    let fen = core.step(fen0, list[0]).fen;
    for (let k = 1; k < list.length; k += 2) {
      const sign = fen.split(' ')[1] === 'w' ? 1 : -1;
      // Sacrifício aceito na própria solução: a resposta toma uma peça e, depois do meu lance seguinte, sigo 2 pontos atrás.
      if (k + 2 < list.length) {
        const a = core.step(fen, list[k]).fen;
        const target = parseFen(a).board[sq(list[k + 1].slice(2, 4))];
        const b = core.step(core.step(a, list[k + 1]).fen, list[k + 2]).fen;
        if (target && VALUE[target.toLowerCase()] >= 3 && sign * (core.material(fen) - core.material(b)) >= 2) {
          total++;
          const r = await label(fen, list[k], false);
          if (r.id === 'brilhante') { hit++; if (process.env.VERBOSE) console.log(JSON.stringify({ id, g12: await gapAt(DEPTH, fen, list[k]), g16: await gapAt(DEPTH + 4, fen, list[k]) })); }
          else { const why = `${r.id}${r.loss > 0.02 ? ' (perda > 2%)' : ''}`; missed[why] = (missed[why] || 0) + 1; if (process.env.VERBOSE) console.log('não viu', id, list[k], fen, r.id, r.loss.toFixed(3), r.gap?.toFixed(3)); }
        }
      }
      if (k + 1 >= list.length) break;
      fen = core.step(core.step(fen, list[k]).fen, list[k + 1]).fen;
    }
  }
  console.log(`sacrifícios verdadeiros: ${total}; com selo Brilhante: ${hit} (${(100 * hit / total).toFixed(0)}%)`);
  console.log('sem o selo, o que receberam:', missed);
}

// Juiz: Stockfish como régua externa. Devolve [{ uci, score }] do ponto de vista de quem joga.
function makeJudge(path) {
  const p = spawn(path);
  const rl = readline.createInterface({ input: p.stdout });
  let lines = {}, done = null;
  rl.on('line', (l) => {
    const m = l.match(/ multipv (\d+) score (cp|mate) (-?\d+).* pv (\S+)/);
    if (m && !/bound/.test(l)) lines[m[1]] = { uci: m[4], score: { type: m[2], value: +m[3] } };
    if (l.startsWith('bestmove') && done) done(Object.keys(lines).sort((a, b) => a - b).map((k) => lines[k]));
  });
  p.stdin.write('setoption name Threads value 1\nsetoption name MultiPV value 3\n');
  return {
    search: (fen, extra = '') => new Promise((res) => { lines = {}; done = res; p.stdin.write(`position fen ${fen}\ngo nodes 1500000 ${extra}\n`); }),
    close: () => p.stdin.write('quit\n'),
  };
}

async function games(file, count, judgePath) {
  const judge = makeJudge(judgePath);
  const all = parsePgn(fs.readFileSync(file, 'utf8'));
  const every = Math.max(1, Math.floor(all.length / count));
  let plies = 0, tested = 0, given = 0, confirmed = 0;
  const rows = [];
  for (let g = 0; g < all.length && g / every < count; g += every) {
    let fen = all[g].tags.FEN || START, inCheck = false;
    for (const san of all[g].sans) {
      const uci = sanToUci(fen, core.legal(fen).moves, san);
      if (!uci) break;
      const s = core.step(fen, uci);
      plies++;
      if (s.status < 2 && core.legal(fen).moves.length > 1 && pieceEnPrise(s.fen)) {
        tested++;
        const r = await label(fen, uci, inCheck);
        if (r.id === 'brilhante') {
          given++;
          const top = await judge.search(fen);
          const mine = top.find((l) => l.uci === uci) || (await judge.search(fen, `searchmoves ${uci}`))[0];
          const other = top.find((l) => l.uci !== uci);
          const loss = winChance(top[0].score) - winChance(mine.score);
          const gap = other ? winChance(mine.score) - winChance(other.score) : 1;
          if (loss <= 0.02 && gap >= 0.10) confirmed++;
          rows.push({ partida: g, fen, lance: uci, g12: await gapAt(DEPTH, fen, uci), g16: await gapAt(DEPTH + 4, fen, uci), perdaNoJuiz: +loss.toFixed(3), folgaNoJuiz: +gap.toFixed(3) });
        }
      }
      fen = s.fen;
      inCheck = s.status === 1;
    }
  }
  judge.close();
  console.log(`lances: ${plies}; com peça ao alcance: ${tested}; com selo Brilhante: ${given}; confirmados pelo juiz: ${confirmed}`);
  for (const r of rows) console.log(JSON.stringify(r));
}

const [mode, file, count] = process.argv.slice(2);
if (mode === 'problemas') await puzzles();
else if (mode === 'partidas' && process.argv.includes('--juiz')) await games(file, +count, process.argv[process.argv.indexOf('--juiz') + 1]);
else { console.error('uso: brilhantes.mjs problemas | partidas ARQUIVO.pgn QUANTAS --juiz STOCKFISH'); process.exit(2); }
