// Táticas do artigo do chess.com que o Lichess não marca como tema: reconhecidas pela linha de solução.
// `lances` começa pelo lance de quem resolve; os índices pares são dele, os ímpares são as respostas.
// Cada regra é uma definição nossa (está no comentário dela); serve para juntar exemplos, não é a última palavra.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
export const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// O motor do site: o mesmo WebAssembly que a página publicada carrega.
export function carregarCore() {
  const html = fs.readFileSync(path.join(RAIZ, 'docs', 'jogar.html'), 'utf8');
  const b64 = html.match(/id="wasm-b64">([A-Za-z0-9+/=]+)</)[1];
  return require(path.join(RAIZ, 'app', 'src', 'core.js')).makeCore(b64);
}
let core = null;

const VALOR = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const casa = (s) => (s.charCodeAt(0) - 97) + 8 * (s[1] - 1);
const corDe = (p) => (p === p.toUpperCase() ? 'w' : 'b');
const tipo = (p) => p.toLowerCase();

function tabuleiro(fen) {
  const t = new Array(64).fill(null);
  fen.split(' ')[0].split('/').forEach((linha, i) => {
    let col = 0;
    for (const c of linha) {
      if (c >= '1' && c <= '8') col += +c;
      else t[(7 - i) * 8 + col++] = c;
    }
  });
  return t;
}

// Casas das peças de `cor` que atacam a casa `alvo`.
function atacantes(t, alvo, cor) {
  const ax = alvo % 8, ay = alvo >> 3, r = [];
  const olhar = (dx, dy, serve) => {
    const x = ax + dx, y = ay + dy;
    if (x < 0 || x > 7 || y < 0 || y > 7) return;
    const p = t[8 * y + x];
    if (p && corDe(p) === cor && serve(tipo(p))) r.push(8 * y + x);
  };
  const dy = cor === 'w' ? -1 : 1;  // o peão ataca para a frente, então está "atrás" do alvo
  olhar(-1, dy, (k) => k === 'p'); olhar(1, dy, (k) => k === 'p');
  for (const [a, b] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]) olhar(a, b, (k) => k === 'n');
  for (const [a, b] of [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]) {
    olhar(a, b, (k) => k === 'k');
    for (let n = 1; n < 8; n++) {
      const x = ax + a * n, y = ay + b * n;
      if (x < 0 || x > 7 || y < 0 || y > 7) break;
      const p = t[8 * y + x];
      if (!p) continue;
      if (corDe(p) === cor && (tipo(p) === 'q' || tipo(p) === (a && b ? 'b' : 'r'))) r.push(8 * y + x);
      break;
    }
  }
  return r;
}

const rei = (t, cor) => t.indexOf(cor === 'w' ? 'K' : 'k');

// Aplica a linha e anota o que aconteceu em cada lance. null se algum lance for ilegal.
export function narrar(fen, lances) {
  core ||= carregarCore();
  const passos = [];
  let atual = fen, status = 0;
  for (const lance of lances) {
    const prox = core.step(atual, lance);
    if (!prox) return null;
    const antes = tabuleiro(atual), depois = tabuleiro(prox.fen);
    const de = casa(lance), para = casa(lance.slice(2));
    const peca = antes[de], cor = corDe(peca), outra = cor === 'w' ? 'b' : 'w';
    const enPassant = tipo(peca) === 'p' && de % 8 !== para % 8 && !antes[para];
    const capturada = enPassant ? (cor === 'w' ? 'p' : 'P') : antes[para];
    const xeque = atacantes(depois, rei(depois, outra), cor);
    passos.push({ de, para, peca, capturada, antes, depois, fen: prox.fen, cor,
      xeque, descoberto: xeque.some((s) => s !== para) });
    atual = prox.fen; status = prox.status;
  }
  return { passos, status };
}

export function motivos(fen, lances) {
  const n = narrar(fen, lances);
  if (!n) return [];
  const { passos, status } = n;
  const meus = passos.filter((_, i) => i % 2 === 0);
  const nos = meus[0].cor, eles = nos === 'w' ? 'b' : 'w';
  const fim = passos[passos.length - 1].depois;
  const m = [];

  if (status === 3) m.push('afogamento');

  if (status === 2 && passos.length % 2 === 1) {
    const k = rei(fim, eles), dando = atacantes(fim, k, nos);
    const perto = [];  // o rei e as casas vizinhas que não estão ocupadas pelo próprio dono
    for (let s = 0; s < 64; s++) {
      if (Math.abs(s % 8 - k % 8) <= 1 && Math.abs((s >> 3) - (k >> 3)) <= 1 && (s === k || !fim[s] || corDe(fim[s]) === nos)) perto.push(s);
    }
    const juntas = new Set(perto.flatMap((s) => atacantes(fim, s, nos)).filter((s) => tipo(fim[s]) !== 'k'));
    // Apoiado (definição do artigo): a dama encostada no rei, protegida por outra peça.
    const d = dando[0];
    const apoiado = dando.length === 1 && tipo(fim[d]) === 'q' && perto.includes(d) && atacantes(fim, d, nos).length > 0;
    // Sufocado: cavalo, e o rei sem nenhuma casa vizinha livre das próprias peças.
    const sufocado = tipo(fim[d]) === 'n' && perto.length === 1;
    if (apoiado) m.push('mate apoiado');
    // Coordenado: duas peças ou mais (fora o rei) cercando.
    else if (!sufocado && juntas.size >= 2) m.push('mate coordenado');
  }

  // Perpétuo: só xeques, três ou mais, e a posição volta.
  if (meus.length >= 3 && meus.every((p) => p.xeque.length)) {
    const chaves = meus.map((p) => p.fen.split(' ').slice(0, 2).join(' '));
    if (new Set(chaves).size < chaves.length) m.push('xeque perpétuo');
  }

  // Moinho: a mesma peça descobre xeque pelo menos duas vezes.
  let atual = null, vezes = 0;
  for (const p of meus) {
    if (p.de !== atual) vezes = 0;
    if (p.descoberto && ++vezes >= 2) { m.push('moinho'); break; }
    atual = p.para;
  }

  for (let i = 1; i < passos.length; i += 2) {
    const caiu = passos[i].capturada;
    if (!caiu) continue;
    const antes = passos[i - 1].capturada, depois = passos[i + 1]?.capturada;
    const levou = [antes, depois].filter(Boolean).map(tipo);
    if (tipo(caiu) === 'q' && !levou.includes('q')) m.push('sacrifício de dama');
    // Troca (no sentido do artigo): a torre pelo cavalo ou pelo bispo.
    if (tipo(caiu) === 'r' && !levou.includes('r') && !levou.includes('q') && levou.some((k) => k === 'n' || k === 'b')) {
      m.push('sacrifício de troca');
    }
  }

  // Desesperado: a peça já ia cair, leva algo menor antes e cai.
  for (let i = 0; i + 1 < passos.length; i += 2) {
    const p = passos[i], resposta = passos[i + 1];
    if (!p.capturada || resposta.para !== p.para || VALOR[tipo(p.capturada)] >= VALOR[tipo(p.peca)]) continue;
    const ataca = atacantes(p.antes, p.de, eles);
    const perdida = ataca.length && (ataca.some((s) => VALOR[tipo(p.antes[s])] < VALOR[tipo(p.peca)]) || !atacantes(p.antes, p.de, nos).length);
    if (perdida) m.push('desesperado');
  }

  // Simplificação: pelo menos duas peças (não peões) trocadas e, no fim, poucas peças e material a favor.
  const trocadas = meus.filter((p) => p.capturada && tipo(p.capturada) !== 'p').length;
  const respostas = passos.filter((p, i) => i % 2 && p.capturada && tipo(p.capturada) !== 'p').length;
  if (trocadas >= 2 && respostas >= 1) {
    let saldo = 0, pecas = 0;
    for (const x of fim) {
      if (!x || tipo(x) === 'k') continue;
      saldo += (corDe(x) === nos ? 1 : -1) * VALOR[tipo(x)];
      if (tipo(x) !== 'p') pecas++;
    }
    if (saldo >= 2 && pecas <= 3) m.push('simplificação');
  }

  return [...new Set(m)];
}
