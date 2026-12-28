#!/usr/bin/env node
// Monta o livro do app (app/src/book-data.js) e o repertório legível (docs/repertorio.md).
//
//   node tools/livro/montar-livro.mjs analisar --juiz stockfish.exe [--nucleos 2]   retomável (dados/analises.jsonl)
//   node tools/livro/montar-livro.mjs gerar                           escreve o livro com o que já foi analisado
//
// Fontes: tools/livro/fonte/*.tsv (lichess-org/chess-openings, CC0: nomes e linhas de teoria) e dados/contagens-*.js.gz
// (lances comuns em partidas reais). Quem escolhe o lance é o juiz, um Stockfish rodado à parte: em cada posição o motor
// do app joga só o que está a até MARGIN centipeões do melhor. Nenhum código nem rede do Stockfish entra no Mapinguari.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import readline from 'node:readline';
import zlib from 'node:zlib';
import { traduzir } from './traduzir.mjs';

const require = createRequire(import.meta.url);
const { loadCore } = require('../../app/test/helpers.cjs');
const { sanToUci } = require('../../app/src/pgn.js');
const { bookKey } = require('../../app/src/book.js');

const here = (p) => new URL(p, import.meta.url);
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const CACHE = here('./dados/analises.jsonl');

const MARGIN = 12;                    // o motor joga lances a até isto do melhor (centipeões do juiz)
const THEORY_LOSS = 100, FLOOR = -150; // lance de teoria ganha o selo Livro se não perde mais que isto nem fica pior que o piso
const EXPAND_PLY = 12;                // até aqui, a resposta fora da teoria ganha também a continuação do adversário
const DEPTH_PLY = 10;                 // até aqui o livro segue mesmo fora da teoria (meios-lances)
const gaps = { positions: 0, theory: 0 };  // o que faltou na última caminhada
const COMMON_PLY = 11, COMMON_MIN = 50, COMMON_SHARE = 0.08;  // lance comum: tanto de partidas e tanto das passagens
// Fora da teoria e já na volta ('fim') são as linhas que quase ninguém alcança: busca mais barata.
const nodesFor = (ply, kind) => (kind === 'fim' ? 100000 : ply <= 10 ? 800000 : 400000);

const core = loadCore();
const pos = new Map();  // chave -> { fen, ply, theory:Set, common:Set, name }
const node = (fen, ply) => {
  const key = bookKey(fen);
  if (!pos.has(key)) pos.set(key, { fen, ply, theory: new Set(), common: new Set(), name: '' });
  return pos.get(key);
};
const after = (fen, uci) => core.step(fen, uci);

// ---------- árvore: teoria (nomes) e lances comuns (partidas) ----------
function readTheory() {
  const lines = [];
  for (const f of 'abcde') {
    for (const row of fs.readFileSync(here(`./fonte/${f}.tsv`), 'utf8').trim().split(/\r?\n/).slice(1)) {
      const [eco, name, pgn] = row.split('\t');
      let fen = START, ply = 0;
      const moves = [];
      for (const san of pgn.trim().split(/\s+/)) {
        if (/^\d+\./.test(san)) continue;
        const uci = sanToUci(fen, core.legal(fen).moves, san);
        if (!uci) throw new Error(`lance ilegal em ${eco} ${name}: ${san}`);
        const n = node(fen, ply);
        n.theory.add(uci);
        moves.push({ fen, uci, san });
        fen = after(fen, uci).fen;
        ply++;
      }
      const end = node(fen, ply);
      if (!end.name) end.name = traduzir(name);
      lines.push({ eco, name, moves, end: fen });
    }
  }
  // Posições do meio sem nome próprio herdam o último nome do caminho.
  for (const line of lines) {
    let last = '';
    for (const { fen } of line.moves) { const n = node(fen, 0); if (n.name) last = n.name; else n.name = last; }
  }
  return lines;
}

// Formato dos dados: "lance:contagem(filhos) lance:contagem".
function parseCounts(text) {
  let i = 0;
  const list = () => {
    const out = [];
    while (i < text.length && text[i] !== ')') {
      const m = /^([a-h][1-8][a-h][1-8][qrbn]?):(\d+)/.exec(text.slice(i, i + 24));
      if (!m) { i++; continue; }
      i += m[0].length;
      const item = { uci: m[1], n: +m[2], kids: [] };
      if (text[i] === '(') { i++; item.kids = list(); i++; }
      out.push(item);
    }
    return out;
  };
  return list();
}

function readCommon(file) {
  const js = zlib.gunzipSync(fs.readFileSync(here(`./dados/${file}`))).toString('utf8');
  const tree = parseCounts(/BOOK_TREE = '([^']*)'/.exec(js)[1]);
  const walk = (items, fen, ply) => {
    const n = pos.get(bookKey(fen));
    if (!n || ply > COMMON_PLY) return;
    const total = items.reduce((s, x) => s + x.n, 0);
    for (const { uci, n: count, kids } of items) {
      const next = after(fen, uci);
      if (!next) continue;
      if (!n.theory.has(uci) && n.theory.size && count >= COMMON_MIN && count >= COMMON_SHARE * total) {
        n.common.add(uci);
        const child = node(next.fen, ply + 1);
        if (!child.name) child.name = n.name;
      }
      walk(kids, next.fen, ply + 1);
    }
  };
  walk(tree, START, 0);
}

// ---------- juiz ----------
function makeJudge(path, threads) {
  const p = spawn(path);
  const rl = readline.createInterface({ input: p.stdout });
  let block = null, last = [], done = null;
  rl.on('line', (l) => {
    // Vale o último bloco inteiro de uma mesma profundidade, com todas as linhas exatas e lances diferentes. Numa parada
    // no meio, a linha cortada chega só como limite e a impressão final mistura profundidades, o que perdia um lance bom.
    const m = l.match(/^info depth (\d+) .*? multipv (\d+) score (cp|mate) (-?\d+) (.*?)pv (\S+)/);
    if (m) {
      const [, depth, k, type, v, extra, move] = m;
      if (k === '1') block = { depth, lines: [] };
      if (block && (block.depth !== depth || extra.includes('bound') || block.lines.some(([u]) => u === move))) block = null;
      if (block) {
        block.lines.push([move, type === 'cp' ? +v : (+v > 0 ? 30000 - +v : -30000 - +v)]);
        if (block.lines.length >= last.length) last = [...block.lines];
      }
    }
    if (l.startsWith('bestmove') && done) done(last);
  });
  p.on('exit', () => { if (done) done([]); });
  p.stdin.write(`setoption name Threads value ${threads}\nsetoption name Hash value 64\n`);
  const go = (fen, multipv, nodes, only = []) => new Promise((resolve) => {
    block = null; last = [];
    done = resolve;
    p.stdin.write(`setoption name MultiPV value ${multipv}\nposition fen ${fen}\ngo nodes ${nodes}${only.length ? ` searchmoves ${only.join(' ')}` : ''}\n`);
  });
  return {
    async analyze(n, kind) {
      const nodes = nodesFor(n.ply, kind), top = await go(n.fen, 4, nodes);
      const missing = [...n.theory].filter((u) => !top.some(([x]) => x === u));
      return missing.length ? top.concat(await go(n.fen, missing.length, nodes / 2, missing)) : top;
    },
    close: () => p.stdin.write('quit\n'),
  };
}

// ---------- percurso ----------
// Por ordem de profundidade, para uma parada no meio já deixar as aberturas principais prontas.
// papel: 'teoria' (está na árvore), 'resposta' (o motor saiu da teoria: ver o que o adversário joga), 'fim' (a volta dele).
// Antes de DEPTH_PLY todo lance gravado para o motor jogar leva a uma posição da fila, então o livro não acaba ali.
async function walk(analyze) {
  const queue = [[{ key: bookKey(START), role: 'teoria' }]], seen = new Set(), out = new Map();
  gaps.positions = gaps.theory = 0;
  const push = (fen, ply, role) => {
    node(fen, ply);  // cria a posição se o caminho saiu da árvore
    (queue[ply] ||= []).push({ key: bookKey(fen), role });
  };
  for (let ply = 0; ply < queue.length; ply++) {
    for (const { key, role } of queue[ply] || []) {
      const n = pos.get(key);
      if (seen.has(key)) continue;
      seen.add(key);
      const legal = core.legal(n.fen);
      if (!legal.moves.length) { out.set(key, { n, replies: [], theory: [] }); continue; }
      const kind = n.theory.size || n.common.size ? 'teoria' : role;  // teoria alcançada por outra ordem de lances
      const moves = await analyze(key, n, kind);
      if (!moves || !moves.length) { gaps.positions++; continue; }
      const score = new Map(moves);
      gaps.theory += [...n.theory].filter((u) => !score.has(u)).length;
      // Os lances do motor saem só da busca principal (as 4 primeiras entradas): as dos lances de teoria, pedidas à parte,
      // têm metade dos nós e não se comparam com margem tão pequena.
      const sorted = moves.slice(0, 4).sort((a, b) => b[1] - a[1]);
      const best = sorted[0][1];
      let replies = sorted.filter(([, s]) => s >= best - MARGIN).map(([u]) => u);
      if (ply < DEPTH_PLY && kind !== 'teoria') replies = replies.slice(0, kind === 'resposta' ? 2 : 1);
      const theory = [...n.theory].filter((u) => score.has(u) && score.get(u) >= best - THEORY_LOSS && score.get(u) >= FLOOR);
      out.set(key, { n, replies, theory, best });
      for (const u of [...n.theory, ...n.common]) push(after(n.fen, u).fen, ply + 1, 'teoria');
      if (kind === 'resposta') {
        for (const [u, s] of sorted.slice(0, 2)) if (s >= best - 30) push(after(n.fen, u).fen, ply + 1, 'fim');
      } else if (kind === 'fim') {
        if (ply < DEPTH_PLY) push(after(n.fen, replies[0]).fen, ply + 1, 'fim');  // linha única, sem ramificar
      } else if (ply <= EXPAND_PLY) {
        for (const u of replies) if (!n.theory.has(u) && !n.common.has(u)) push(after(n.fen, u).fen, ply + 1, 'resposta');
      }
    }
  }
  return out;
}

// O arquivo compactado vai no repositório; o solto é o que a rodada em andamento vai escrevendo.
function readCache() {
  const cache = new Map(), packed = here('./dados/analises.jsonl.gz');
  let text = fs.existsSync(packed) ? zlib.gunzipSync(fs.readFileSync(packed)).toString('utf8') : '';
  if (fs.existsSync(CACHE)) text += fs.readFileSync(CACHE, 'utf8');
  for (const l of text.split('\n')) {
    // A chave sai do FEN guardado: se bookKey mudar, a análise já feita continua valendo.
    try { const r = JSON.parse(l); cache.set(bookKey(r.fen), r.m); } catch { /* vazia ou cortada por uma parada: analisa de novo */ }
  }
  return cache;
}

// ---------- saída ----------
function writeBook(out) {
  const names = [], index = new Map(), entries = {};
  for (const [key, { n, replies, theory }] of out) {
    if (n.name && !index.has(n.name)) { index.set(n.name, names.length); names.push(n.name); }
    entries[key] = [n.name ? index.get(n.name) : -1, replies.join(' '), theory.join(' ')];
  }
  fs.writeFileSync(here('../../app/src/book-data.js'), `// GERADO por tools/livro/montar-livro.mjs. Não edite à mão.
// Nomes e linhas de teoria: lichess-org/chess-openings (CC0). pos: chave -> [nome, lances do motor, lances com selo Livro].
const BOOK_DATA = ${JSON.stringify({ names, pos: entries })};

if (typeof module !== 'undefined') module.exports = { BOOK_DATA };
`);
  return { posicoes: out.size, nomes: names.length };
}

const fmt = (cp) => (Math.abs(cp) > 20000 ? (cp > 0 ? 'mate para as brancas' : 'mate para as pretas') : `${cp >= 0 ? '+' : '-'}${(Math.abs(cp) / 100).toFixed(1).replace('.', ',')}`);
const numbered = (sans, from = 0) => sans.map((s, i) => { const p = from + i; return p % 2 === 0 ? `${p / 2 + 1}.${s}` : i === 0 ? `${(p + 1) / 2}...${s}` : s; }).join(' ');

// Linha principal do repertório a partir de uma posição: o melhor lance de cada lado enquanto o livro souber.
function mainLine(out, fen, ply, max = 14) {
  const sans = [];
  for (let i = 0; i < max; i++) {
    const e = out.get(bookKey(fen));
    if (!e || !e.replies.length) break;
    const next = after(fen, e.replies[0]);
    if (!next) break;
    sans.push(next.san);
    fen = next.fen;
  }
  return numbered(sans, ply);
}

function writeRepertoire(lines, out) {
  const families = new Map();  // família -> Map(variante -> a linha mais curta)
  for (const l of lines) {
    const [family, rest = ''] = l.name.split(/: (.*)/);
    const variant = rest.split(', ')[0];
    if (!families.has(family)) families.set(family, new Map());
    const v = families.get(family);
    if (!v.has(variant) || v.get(variant).moves.length > l.moves.length) v.set(variant, l);
  }
  const row = (l) => {
    const e = out.get(bookKey(l.end));
    if (!e || !e.replies.length) return null;
    const white = l.end.split(' ')[1] === 'w';
    const sans = e.replies.map((u) => after(l.end, u)?.san).filter(Boolean).join(' ou ');
    return { moves: numbered(l.moves.map((m) => m.san)), who: white ? 'brancas' : 'pretas', sans, eval: fmt(white ? e.best : -e.best), rest: mainLine(out, l.end, l.moves.length) };
  };
  const text = [`# Repertório do Mapinguari

GERADO por \`tools/livro/montar-livro.mjs\`; não edite à mão. Para cada abertura, defesa, sistema ou gambito: os lances que
levam até ela, a resposta que o motor joga ali e como o livro segue. A avaliação é do juiz (Stockfish), em peões, do ponto
de vista das **brancas**: positivo é bom para as brancas. Ela mede a posição com o melhor jogo dos dois lados; nenhum livro
garante vantagem contra defesa certa.
`];
  const sorted = [...families].sort((a, b) => traduzir(a[0]).localeCompare(traduzir(b[0]), 'pt-BR'));
  for (const [family, variants] of sorted) {
    const rows = [...variants].sort((a, b) => a[1].moves.length - b[1].moves.length)
      .map(([variant, l]) => ({ variant: variant ? traduzir(`${family}: ${variant}`).split(': ').slice(1).join(': ') : 'posição inicial', r: row(l) })).filter((x) => x.r);
    if (!rows.length) continue;
    text.push(`\n## ${traduzir(family)}\n\n| Variante | Lances | Quem joga | Resposta do Mapinguari | Continuação no livro | Avaliação |\n|---|---|---|---|---|---|`);
    for (const { variant, r } of rows) text.push(`| ${variant} | ${r.moves} | ${r.who} | ${r.sans} | ${r.rest} | ${r.eval} |`);
  }
  fs.writeFileSync(here('../../docs/repertorio.md'), `${text.join('\n')}\n`);
}

// ---------- principal ----------
const [command] = process.argv.slice(2);
const option = (name, fallback) => { const i = process.argv.indexOf(name); return i < 0 ? fallback : process.argv[i + 1]; };
if (command !== 'analisar' && command !== 'gerar') { console.error('uso: montar-livro.mjs analisar --juiz STOCKFISH | gerar'); process.exit(2); }
const lines = readTheory();
readCommon('contagens-elo2300.js.gz');
readCommon('contagens-torneios-elo1200.js.gz');
const cache = readCache();
console.log(`árvore: ${pos.size} posições (${lines.length} linhas); já analisadas: ${cache.size}`);

if (command === 'analisar') {
  const judge = makeJudge(option('--juiz'), +option('--nucleos', 1));
  const t0 = Date.now();
  let fresh = 0;
  await walk(async (key, n, kind) => {
    const known = cache.get(key);  // sem a nota de algum lance de teoria, a análise guardada não basta: refaz
    if (known && [...n.theory].every((u) => known.some(([x]) => x === u))) return known;
    const moves = await judge.analyze(n, kind);
    if (!moves.length) throw new Error(`o juiz não respondeu em ${n.fen}`);
    cache.set(key, moves);
    fs.appendFileSync(CACHE, `${JSON.stringify({ k: key, fen: n.fen, m: moves })}\n`);
    if (++fresh % 500 === 0) console.log(`${fresh} analisadas, ply ${n.ply}, ${Math.round((Date.now() - t0) / 1000)} s`);
    return moves;
  });
  judge.close();
  console.log(`fim: ${fresh} novas, ${cache.size} no cache`);
} else {
  const out = await walk(async (key) => cache.get(key));
  console.log(writeBook(out));
  writeRepertoire(lines, out);
  console.log(`posições na fila ainda sem análise: ${gaps.positions}; lances de teoria sem nota: ${gaps.theory}`);
}
