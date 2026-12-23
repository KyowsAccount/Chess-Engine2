#!/usr/bin/env node
// Extrai posições "tranquilas" de partidas reais para o ajuste da avaliação (Fase 7, tools/medicoes/fase7.md).
// Uso: node tools/avaliacao/extrair.cjs PASTA_COM_OS_PGN SAIDA.bin [MOTOR=build/chess_engine]
// Os PGN ficam FORA do repositório (têm nomes e ids da FIDE); a saída só tem peças, fase e resultado (nada de nomes nem ids) e também fica fora.
//
// Filtros (fixados no protocolo): partida padrão, valendo Elo, sem robôs, Termination "Normal", os dois com Elo >= 2300, pelo menos 14 meios-lances;
// posição depois do meio-lance 12, sem xeque, último lance sem captura nem promoção, e avaliação estática IGUAL à da busca de capturas
// (comando `eval` do motor) para quem joga E para o lado trocado (tranquila dos dois lados; emenda 5). No máximo 10 posições por partida, sorteadas com semente fixa.
//
// Registro de 92 bytes: partida u32 | resultado u8 (0 pretas, 1 empate, 2 brancas) | quem joga u8 (0 brancas) | fase u8 | n u8 |
//   32 x u16 (casa-índice da peça: (tipo-1)*64 + casa vista das brancas, com 0x8000 se for peça preta; 0xFFFF = vazio) | avaliação do motor i32 (de quem joga) |
//   16 x i8: contagem de cada termo de EvalTerm (brancas menos pretas), pedida ao motor (comando `evalfeat`). Também escreve SAIDA.bin.fens (um FEN por registro, na mesma ordem; fora do repositório).
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const readline = require('node:readline');
const { loadCore } = require('../../app/test/helpers.cjs');
const { parsePgn, sanToUci } = require('../../app/src/pgn.js');

const MIN_ELO = 2300, MIN_PLIES = 14, FIRST_PLY = 12, MAX_PER_GAME = 10, RECORD = 92, NTERMS = 16;
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const [dir, out, motor = path.join(__dirname, '../../build/chess_engine')] = process.argv.slice(2);
if (!dir || !out) { console.error('Uso: node tools/avaliacao/extrair.cjs PASTA_COM_OS_PGN SAIDA.bin [MOTOR]'); process.exit(2); }

const core = loadCore();
const PHASE = { p: 0, n: 1, b: 1, r: 2, q: 4, k: 0 }, TYPE = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };
const rng = (() => { let a = 20261209; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();

// motor em segundo plano: manda "position fen" + "eval" de um lote e lê as respostas
const eng = spawn(motor, [], { stdio: ['pipe', 'pipe', 'inherit'] });
const lines = readline.createInterface({ input: eng.stdout });
const waiting = [], waitingFeat = [];
eng.stdin.write('setoption name EvalFile value <empty>\n');   // a extração é da avaliação clássica; sem isto o "eval" usa a rede
lines.on('line', (l) => {
  if (l.startsWith('evalfeat ') && waitingFeat.length) waitingFeat.shift()(l);
  else if (l.startsWith('eval ') && waiting.length) waiting.shift()(l);
});
async function feats(fens) {   // contagens dos termos de EvalTerm para cada FEN
  const res = [];
  for (let i = 0; i < fens.length; i += 200) {
    const lote = fens.slice(i, i + 200);
    const ps = lote.map(() => new Promise((ok) => waitingFeat.push(ok)));
    eng.stdin.write(lote.map((f) => `position fen ${f}\nevalfeat\n`).join(''));
    for (let k = 0; k < lote.length; k++) res.push((await ps[k]).split(' ').slice(1).map(Number));
  }
  return res;
}
async function evals(fens) {
  const res = [];
  for (let i = 0; i < fens.length; i += 200) {
    const lote = fens.slice(i, i + 200);
    const ps = lote.map(() => new Promise((ok) => waiting.push(ok)));
    eng.stdin.write(lote.map((f) => `position fen ${f}\neval\n`).join(''));
    for (let k = 0; k < lote.length; k++) {
      const l = await ps[k];
      const m = /^eval static (-?\d+) qs (-?\d+)$/.exec(l);
      res.push([+m[1], +m[2]]);
    }
  }
  return res;
}

function registro(buf, off, game, result, fen, estatica, termos) {
  const [placement, stm] = fen.split(' ');
  buf.writeUInt32LE(game, off); buf.writeUInt8(result, off + 4); buf.writeUInt8(stm === 'w' ? 0 : 1, off + 5);
  let fase = 0, n = 0, rank = 7, file = 0;
  const slots = new Array(32).fill(0xFFFF);
  for (const ch of placement) {
    if (ch === '/') { rank--; file = 0; continue; }
    if (ch >= '1' && ch <= '8') { file += +ch; continue; }
    const low = ch.toLowerCase(), black = ch === low, sq = rank * 8 + file;
    fase += PHASE[low];
    if (n < 32) slots[n++] = ((TYPE[low] - 1) * 64 + (black ? sq ^ 56 : sq)) | (black ? 0x8000 : 0);
    file++;
  }
  buf.writeUInt8(Math.min(fase, 24), off + 6); buf.writeUInt8(n, off + 7);
  for (let i = 0; i < 32; i++) buf.writeUInt16LE(slots[i], off + 8 + 2 * i);
  buf.writeInt32LE(estatica, off + 72);
  for (let i = 0; i < NTERMS; i++) buf.writeInt8(termos[i], off + 76 + i);
}

(async () => {
  const files = fs.readdirSync(dir).filter((n) => /^[pe]\d+\.pgn$/.test(n)).sort();
  const seen = new Set(), cont = { arquivos: files.length, lidas: 0, filtradas: 0, usadas: 0, candidatas: 0, tranquilas: 0, gravadas: 0, sanRuim: 0 };
  const chunks = [], fenLines = []; let gameNo = 0;
  for (const f of files) {
    for (const g of parsePgn(fs.readFileSync(path.join(dir, f), 'utf8'))) {
      cont.lidas++;
      const t = g.tags, id = t.GameId || t.Site;
      if (id && seen.has(id)) continue;
      if (id) seen.add(id);
      const res = { '1-0': 2, '0-1': 0, '1/2-1/2': 1 }[g.result];
      const ok = res !== undefined && (!t.Variant || t.Variant === 'Standard') && !t.FEN && t.Termination === 'Normal'
        && +t.WhiteElo >= MIN_ELO && +t.BlackElo >= MIN_ELO && t.WhiteTitle !== 'BOT' && t.BlackTitle !== 'BOT' && g.sans.length >= MIN_PLIES;
      if (!ok) { cont.filtradas++; continue; }
      let fen = START; const cand = []; let bad = false;
      for (let k = 0; k < g.sans.length; k++) {
        const uci = sanToUci(fen, core.legal(fen).moves, g.sans[k]);
        if (!uci) { bad = true; break; }
        const info = core.step(fen, uci);
        fen = info.fen;
        // posição DEPOIS do meio-lance k+1: precisa de pelo menos FIRST_PLY meios-lances, sem xeque/mate/afogamento e sem captura ou promoção no último lance
        if (k + 1 >= FIRST_PLY && info.status === 0 && !/[x=]/.test(info.san)) cand.push(fen);
      }
      if (bad) { cont.sanRuim++; continue; }
      cont.usadas++; cont.candidatas += cand.length;
      // tranquila dos DOIS lados: a avaliação estática bate com a da busca de capturas na posição e também com o lado de jogar trocado (sem en passant)
      const trocada = (fen) => { const p = fen.split(' '); p[1] = p[1] === 'w' ? 'b' : 'w'; p[3] = '-'; return p.join(' '); };
      const ev = await evals(cand.concat(cand.map(trocada)));
      const quiet = []; for (let i = 0; i < cand.length; i++) if (ev[i][0] === ev[i][1] && ev[cand.length + i][0] === ev[cand.length + i][1]) quiet.push(i);
      cont.tranquilas += quiet.length;
      for (let i = quiet.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [quiet[i], quiet[j]] = [quiet[j], quiet[i]]; }   // sorteio com semente fixa
      const pick = quiet.slice(0, MAX_PER_GAME);
      if (pick.length) {
        const tf = await feats(pick.map((i) => cand[i]));
        const buf = Buffer.alloc(RECORD * pick.length);
        pick.forEach((i, n) => { registro(buf, n * RECORD, gameNo, res, cand[i], ev[i][0], tf[n]); fenLines.push(cand[i]); });
        chunks.push(buf); cont.gravadas += pick.length;
      }
      gameNo++;
    }
  }
  eng.stdin.end(); eng.kill();
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.concat(chunks));
  fs.writeFileSync(out + '.fens', fenLines.join('\n') + '\n');
  fs.writeFileSync(out + '.json', JSON.stringify({ ...cont, partidas: gameNo, registro: RECORD, minElo: MIN_ELO, primeiroLance: FIRST_PLY, maxPorPartida: MAX_PER_GAME }, null, 2));
  console.log(JSON.stringify(cont), `\n${(fs.statSync(out).size / 1e6).toFixed(1)} MB em ${out}`);
})().catch((e) => { console.error(e); process.exit(1); });
