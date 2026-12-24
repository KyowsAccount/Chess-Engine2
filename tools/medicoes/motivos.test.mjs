// Confere os detectores de táticas que o Lichess não marca. Uso: node tools/medicoes/motivos.test.mjs
// As posições são mínimas e montadas à mão; o motor confere que todo lance é legal.
import assert from 'node:assert/strict';
import { motivos, narrar } from './motivos.mjs';

const tem = (fen, lances, esperados, proibidos = []) => {
  assert.ok(narrar(fen, lances.split(' ')), `linha ilegal no teste: ${fen} ${lances}`);  // senão um "não marca" passaria à toa
  const m = motivos(fen, lances.split(' '));
  for (const e of esperados) assert.ok(m.includes(e), `faltou "${e}" em ${fen} ${lances}: veio [${m}]`);
  for (const p of proibidos) assert.ok(!m.includes(p), `sobrou "${p}" em ${fen} ${lances}: veio [${m}]`);
};

// Dama encostada no rei e defendida pelo bispo: mate apoiado.
tem('6k1/Q7/5B2/8/8/8/8/6K1 w - - 0 1', 'a7g7', ['mate apoiado'], ['afogamento']);
// Dama a f7 sem xeque e o rei preto sem lance: afogamento.
tem('7k/8/8/8/8/8/5Q2/K7 w - - 0 1', 'f2f7', ['afogamento'], ['mate apoiado']);
// Legado de Philidor: a dama se entrega em g8 e o cavalo dá o mate sufocado.
tem('5r1k/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1', 'b3g8 f8g8 h6f7', ['sacrifício de dama'], ['moinho', 'sacrifício de troca']);
// Torre e bispo: xeque descoberto, volta com xeque, descobre de novo.
tem('7k/pp1p1pR1/5B2/8/8/8/8/6K1 w - - 0 1', 'g7f7 h8g8 f7g7 g8h8 g7d7', ['moinho']);
// Torre por cavalo, e o peão recaptura.
tem('6k1/5p1p/6p1/8/1p6/2n5/8/2R3K1 w - - 0 1', 'c1c3 b4c3', ['sacrifício de troca'], ['sacrifício de dama']);
// Dama por dama é troca, não sacrifício.
tem('3q2k1/5pp1/7p/8/8/8/5PPP/3Q1RK1 w - - 0 1', 'd1d8 g8h7 f1d1', [], ['sacrifício de dama']);
// Três xeques que voltam à mesma posição: xeque perpétuo.
tem('6k1/5p1p/8/8/8/8/8/4Q1K1 w - - 0 1', 'e1e8 g8g7 e8e5 g7g8 e5e8', ['xeque perpétuo'], ['moinho']);
// Cavalo atacado pelo peão de b2 captura o peão de c2 antes de cair: desesperado.
tem('6k1/8/8/8/8/3p4/1pp5/N5K1 w - - 0 1', 'a1c2 d3c2', ['desesperado']);
// O mesmo lance sem ninguém atacando o cavalo não é desesperado.
tem('6k1/8/8/8/8/3p4/2p5/N5K1 w - - 0 1', 'a1c2 d3c2', [], ['desesperado']);
// Duas torres cooperam no mate; uma torre só, contra os peões do próprio rei, não.
tem('7k/R7/8/8/8/8/8/1R4K1 w - - 0 1', 'b1b8', ['mate coordenado'], ['mate apoiado']);
tem('6k1/5ppp/8/8/8/8/8/3R2K1 w - - 0 1', 'd1d8', [], ['mate coordenado']);
// Trocar as duas torres e ficar com bispo a mais: simplificação.
tem('3r2k1/3r1ppp/8/8/8/5B2/3R1PPP/3R2K1 w - - 0 1', 'd2d7 d8d7 d1d7', ['simplificação']);

console.log('ok: detectores de táticas');
