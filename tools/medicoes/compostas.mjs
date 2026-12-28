// Gera exemplos de afogamento e xeque perpétuo, que não aparecem nas soluções do banco do Lichess: posições sorteadas
// (semente fixa) em que o Stockfish diz que UM lance empata e todos os outros perdem, e a linha dele mostra a ideia.
// Uso: node tools/medicoes/compostas.mjs  ->  tools/medicoes/taticas/compostas.tsv
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { RAIZ, carregarCore, narrar } from './motivos.mjs';
import { sorteio } from './taticas.mjs';

const SF = process.env.STOCKFISH
  || path.join(process.env.USERPROFILE || '', 'Tools', 'stockfish19', 'stockfish', 'stockfish-windows-x86-64-universal.exe');
const QUANTAS = 16;          // por tática; metade ajuste, metade conferência
const rng = sorteio(20261225);
const core = carregarCore();

const p = spawn(SF, [], { stdio: ['pipe', 'pipe', 'inherit'] });
let esperar = null, linhas = {};
readline.createInterface({ input: p.stdout }).on('line', (l) => {
  const m = l.match(/ multipv (\d+) score (cp|mate) (-?\d+) (?!lowerbound|upperbound).* pv (.*)$/);
  if (m) linhas[m[1]] = { chance: m[2] === 'mate' ? (+m[3] > 0 ? 1 : 0) : 1 / (1 + 10 ** (-m[3] / 400)), pv: m[4].split(' ') };
  if (esperar && l.startsWith(esperar.pre)) { const r = esperar; esperar = null; r.res(); }
});
const env = (s) => p.stdin.write(s + '\n');
const ate = (pre) => new Promise((res) => { esperar = { pre, res }; });
env('uci'); env('setoption name MultiPV value 2');

async function julgar(fen, nos) {
  env('ucinewgame'); env('isready'); await ate('readyok');
  linhas = {}; env(`position fen ${fen}`); env(`go nodes ${nos}`); await ate('bestmove');
  return [linhas[1], linhas[2]];
}

const casa = () => Math.floor(rng() * 64);
function fenDe(pecas) {
  const t = new Array(64).fill(null);
  for (const [peca, fixa] of pecas) {
    const peao = peca.toLowerCase() === 'p';
    let s = fixa ?? casa();
    for (let n = 0; n < 50 && (t[s] || (peao && (s < 8 || s > 55))); n++) s = casa();
    if (t[s]) return null;
    t[s] = peca;
  }
  const filas = [];
  for (let y = 7; y >= 0; y--) {
    let f = '', vazias = 0;
    for (let x = 0; x < 8; x++) {
      const c = t[8 * y + x];
      if (!c) vazias++;
      else { f += (vazias || '') + c; vazias = 0; }
    }
    filas.push(f + (vazias || ''));
  }
  return `${filas.join('/')} w - - 0 1`;
}

const GERADORES = {
  // Rei branco no canto e uma peça só para se livrar dela.
  afogamento: () => fenDe([['K', [0, 7][Math.floor(rng() * 2)]], [rng() < 0.5 ? 'R' : 'Q'], ['k'], ['q'], ['p']]),
  // Dama sozinha contra dama e torre: sem xeques sem fim, perde.
  'xeque perpétuo': () => fenDe([['K'], ['Q'], ['k'], ['q'], ['r'], ['P'], ['p'], ['p']]),
};

const mostra = (tema, fen, pv) => {
  if (tema === 'afogamento') {
    for (let i = 1; i <= Math.min(9, pv.length); i++) if (narrar(fen, pv.slice(0, i))?.status === 3) return true;
    return false;
  }
  const n = narrar(fen, pv.slice(0, 9));
  const meus = n?.passos.filter((_, i) => i % 2 === 0) || [];
  return meus.length >= 4 && meus.slice(0, 4).every((x) => x.xeque.length);
};

const saida = ['conjunto\ttema_amostra\tid\trating\tfen\tlances\ttemas'];
const fim = Date.now() + 8 * 60000;
for (const [tema, gerar] of Object.entries(GERADORES)) {
  let achadas = 0, vistas = 0;
  const limite = Date.now() + (fim - Date.now()) / (tema === 'afogamento' ? 2 : 1);
  while (achadas < QUANTAS && Date.now() < limite) {
    const fen = gerar();
    if (!fen || !core.legal(fen)?.moves.length) continue;
    vistas++;
    let [a, b] = await julgar(fen, 30000);
    if (!a || !b || a.chance < 0.4 || a.chance > 0.6 || b.chance > 0.2) continue;
    [a, b] = await julgar(fen, 1000000);  // só as promissoras pagam a busca funda
    if (!a || !b || a.chance < 0.45 || a.chance > 0.55 || b.chance > 0.2 || !mostra(tema, fen, a.pv)) continue;
    saida.push([achadas % 2 ? 'conferencia' : 'ajuste', tema, `C${tema[0]}${achadas}`, 0, fen, `- ${a.pv[0]}`, tema].join('\t'));
    achadas++;
  }
  console.log(`${tema}: ${achadas} em ${vistas} posições sorteadas`);
}
env('quit');
fs.writeFileSync(path.join(RAIZ, 'tools', 'medicoes', 'taticas', 'compostas.tsv'), saida.join('\n') + '\n');
