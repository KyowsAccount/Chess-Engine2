#!/usr/bin/env node
// Junta o explorador (datagen explore) e as armadilhas (armadilhas.mjs) nos dados do app e da página inicial.
//
//   node tools/lichess/montar.mjs explore.tsv armadilhas.json AAAA-MM PARTIDAS
//
// Grava app/src/gente.js (lances por posição e faixa de rating) e docs/herois.js (os quebra-cabeças da abertura do
// site). Só contagens e posições: nenhum PGN, nome ou id de partida.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_POSICOES = 1500, MIN_PARTE = 0.01, HEROIS = 12;
const [tsv, traps, month, games] = process.argv.slice(2);
if (!tsv || !traps || !month || !games) {
  console.error('Uso: node tools/lichess/montar.mjs explore.tsv armadilhas.json AAAA-MM PARTIDAS');
  process.exit(2);
}
const require = createRequire(import.meta.url);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { loadCore } = require(path.join(root, 'app/test/helpers.cjs'));
const { keyOf } = require(path.join(root, 'app/src/util.js'));
const core = loadCore();

// chave (peças, vez, roque) -> { fen, moves: Map(uci -> 12 contagens: 4 faixas × brancas, empates, pretas) }
const positions = new Map();
for (const line of fs.readFileSync(tsv, 'utf8').split('\n')) {
  if (!line) continue;
  const [fen, move, band, w, d, b] = line.split('\t');
  const key = keyOf(fen);
  if (!positions.has(key)) positions.set(key, { fen, moves: new Map() });
  if (fen.split(' ')[3] !== '-') positions.get(key).fen = fen;   // a chave ignora en passant: vale a FEN que o permite
  const moves = positions.get(key).moves;
  if (!moves.has(move)) moves.set(move, new Array(12).fill(0));
  [w, d, b].forEach((n, i) => { moves.get(move)[+band * 3 + i] += +n; });
}

const total = (counts) => counts.reduce((s, n) => s + n, 0);
const sum = (p) => [...p.moves.values()].reduce((s, c) => s + total(c), 0);
const data = JSON.parse(fs.readFileSync(traps, 'utf8'));
if (data.resumo.confirmadas === null) {   // sem juiz, gravaria uma página sem armadilhas dizendo que foram confirmadas
  console.error('as armadilhas não passaram pelo juiz (rode armadilhas.mjs com --juiz): nada foi gravado');
  process.exit(1);
}
const confirmed = data.armadilhas.filter((t) => t.confirmada && t.linha.length > 1);
const comArmadilha = new Set(confirmed.map((t) => keyOf(t.fen)));   // entram mesmo sendo pouco jogadas
const gente = {};
for (const [key, p] of [...positions].sort((a, b) => sum(b[1]) - sum(a[1])).filter(([key], i) => i < MAX_POSICOES || comArmadilha.has(key))) {
  const all = sum(p);
  gente[key] = [...p.moves].filter(([, c]) => total(c) / all >= MIN_PARTE).sort((a, b) => total(b[1]) - total(a[1]))
    .flatMap(([move, c]) => { const step = core.step(p.fen, move); return step ? [[move, step.san, c]] : []; });
  // os lances raros vão somados, sem nome: as porcentagens do app usam o total de verdade, como as do site
  const shown = new Set(gente[key].map(([move]) => move)), rest = new Array(12).fill(0);
  for (const [move, c] of p.moves) if (!shown.has(move)) c.forEach((n, i) => { rest[i] += n; });
  if (total(rest)) gente[key].push(['', '', rest]);
}

const armadilhas = {};
for (const t of confirmed) {
  (armadilhas[keyOf(t.fen)] ||= []).push({ u: t.move, perda: t.perdaJuiz, mate: t.mate, linha: t.linhaSan });
}

const mes = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
const fonte = `${(+games).toLocaleString('pt-BR')} partidas do Lichess de ${mes} (licença CC0), sem bullet.`
  + ` Armadilhas apontadas pelo Mapinguari e confirmadas pelo Stockfish 19.`;
fs.writeFileSync(path.join(root, 'app/src/gente.js'), '// Gerado por tools/lichess/montar.mjs. Não editar à mão.\n'
  + `const GENTE = ${JSON.stringify(gente)};\nconst ARMADILHAS = ${JSON.stringify(armadilhas)};\nconst GENTE_FONTE = ${JSON.stringify(fonte)};\n`);

// Quebra-cabeças: a posição depois do erro; a pessoa acha o castigo. Os mais jogados primeiro, um por posição.
// Fica de fora o castigo que só recaptura a peça que acabou de chegar: não há o que procurar.
const herois = [];
const seen = new Set();
const faixas = ['até 1399', 'de 1400 a 1799', 'de 1800 a 2199', 'de 2200 ou mais'];
for (const t of confirmed.filter((x) => x.linha[1].slice(2, 4) !== x.move.slice(2, 4)).map((x) => ({ ...x, pior: x.bands.reduce((a, b) => (b.jogos > a.jogos ? b : a)) }))
  .sort((a, b) => b.pior.jogos - a.pior.jogos)) {
  if (herois.length >= HEROIS || seen.has(keyOf(t.fen))) continue;
  seen.add(keyOf(t.fen));
  const after = core.step(t.fen, t.move);
  herois.push({
    fen: after.fen, legais: after.legal, erro: { uci: t.move, san: t.san }, castigo: t.linha[1], castigoSan: t.linhaSan[1],
    depois: core.step(after.fen, t.linha[1]).fen, linha: t.linhaSan.slice(1), parte: Math.round(100 * t.pior.parte), faixa: faixas[t.pior.faixa], jogos: t.pior.jogos,
    perda: t.perdaJuiz, mate: t.mate,
  });
}
fs.writeFileSync(path.join(root, 'docs/herois.js'), '// Gerado por tools/lichess/montar.mjs. Não editar à mão.\n'
  + `const HEROIS = ${JSON.stringify({ fonte, resumo: data.resumo, herois })};\n`);
console.log(`gente.js: ${Object.keys(gente).length} posições, ${Object.keys(armadilhas).length} com armadilha; herois.js: ${herois.length}`);
