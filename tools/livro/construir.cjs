#!/usr/bin/env node
// Monta o livro de partidas reais a partir dos PGN baixados por tools/livro/baixar.sh.
// Uso: node tools/livro/construir.cjs PASTA_COM_OS_PGN [SAIDA=app/src/book-real.js]
// Os filtros e limites abaixo foram fixados em tools/medicoes/fase6.md ANTES de baixar qualquer partida.
// A saída guarda só lances e contagens por posição: nenhum PGN, nome, id de partida ou id da FIDE.
const fs = require('node:fs');
const path = require('node:path');
const { loadCore } = require('../../app/test/helpers.cjs');
const { parsePgn, sanToUci } = require('../../app/src/pgn.js');
const { keyOf } = require('../../app/src/util.js');

const MAX_PLIES = 12, MIN_GAME_PLIES = 12;
const MIN_COUNT = +(process.env.MIN_COUNT || 8), MIN_SHARE = +(process.env.MIN_SHARE ?? 0.03);   // 8 e 3% são os do protocolo; os dados guardados usam 2 e 0 (para refazer livros com outros limites)
const MIN_ELO = +(process.env.MIN_ELO || 2300);   // 2300 é o do protocolo; as outras variantes (2500, 2700) vêm da emenda 2
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const dir = process.argv[2];
const out = process.argv[3] || path.join(__dirname, '../../app/src/book-real.js');
if (!dir) { console.error('Uso: node tools/livro/construir.cjs PASTA_COM_OS_PGN [SAIDA]'); process.exit(2); }

const core = loadCore();
const stats = new Map();   // chave da posição -> Map(uci -> contagem)
const fenOf = new Map();   // chave da posição -> um FEN dela
const vistos = new Set(), conta = { arquivos: 0, lidas: 0, repetidas: 0, filtradas: 0, curtas: 0, sanRuim: 0, usadas: 0 };

for (const f of fs.readdirSync(dir).filter((n) => /^[pet]\d+\.pgn$/.test(n)).sort()) {
  conta.arquivos++;
  for (const g of parsePgn(fs.readFileSync(path.join(dir, f), 'utf8'))) {
    conta.lidas++;
    const t = g.tags, id = t.GameId || t.Site;
    if (id && vistos.has(id)) { conta.repetidas++; continue; }
    if (id) vistos.add(id);
    const ok = (!t.Variant || t.Variant === 'Standard') && !t.FEN && ['1-0', '0-1', '1/2-1/2'].includes(g.result)
      && +t.WhiteElo >= MIN_ELO && +t.BlackElo >= MIN_ELO && t.WhiteTitle !== 'BOT' && t.BlackTitle !== 'BOT';
    if (!ok) { conta.filtradas++; continue; }
    if (g.sans.length < MIN_GAME_PLIES) { conta.curtas++; continue; }
    let fen = START, bad = false;
    const passos = [];
    for (let k = 0; k < MAX_PLIES; k++) {
      const uci = sanToUci(fen, core.legal(fen).moves, g.sans[k]);
      if (!uci) { bad = true; break; }
      passos.push([keyOf(fen), fen, uci]);
      fen = core.step(fen, uci).fen;
    }
    if (bad) { conta.sanRuim++; continue; }
    conta.usadas++;
    for (const [key, f0, uci] of passos) {
      if (!stats.has(key)) { stats.set(key, new Map()); fenOf.set(key, f0); }
      const m = stats.get(key); m.set(uci, (m.get(uci) || 0) + 1);
    }
  }
}

// Árvore compacta: "uci:contagem" e, entre parênteses, o que vem depois. Cada posição é escrita uma vez (as transposições
// são juntadas na hora de carregar, pela chave da posição).
const emitidas = new Set();
let nos = 0, ignorados = 0;
function emite(key) {
  const m = stats.get(key);
  if (!m || emitidas.has(key)) return '';
  emitidas.add(key);
  const total = [...m.values()].reduce((a, b) => a + b, 0);
  const itens = [...m].filter(([, n]) => n >= MIN_COUNT && n >= MIN_SHARE * total).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  return itens.map(([uci, n]) => {
    // A chave da posição não leva a casa de en passant; um lance dessa captura pode não valer no FEN que guardei para a chave. Ignora e conta.
    const info = core.step(fenOf.get(key), uci);
    if (!info) { ignorados++; return ''; }
    nos++;
    const sub = emite(keyOf(info.fen));
    return `${uci}:${n}${sub ? `(${sub})` : ''}`;
  }).filter(Boolean).join(' ');
}
const tree = emite(keyOf(START));
const raiz = [...(stats.get(keyOf(START)) || [])].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([u, n]) => `${u} ${(100 * n / conta.usadas).toFixed(0)}%`).join(', ');

fs.writeFileSync(out, `// Livro de partidas reais: lances e contagens por posição, tirados de partidas do Lichess entre jogadores com Elo >= ${MIN_ELO}.
// GERADO por tools/livro/construir.cjs (não edite à mão). Profundidade máxima: ${MAX_PLIES} meios-lances; um lance só entra com pelo menos
// ${MIN_COUNT} jogadas e ${Math.round(MIN_SHARE * 100)}% das passagens pela posição. Formato: "lance:contagem" e, entre parênteses, os lances seguintes. Sem nomes nem ids.
const BOOK_TREE = '${tree}';

if (typeof module !== 'undefined') module.exports = { BOOK_TREE };
`);
console.log(JSON.stringify(conta), `\nposições com dados: ${stats.size}  lances no livro: ${nos}  posições escritas: ${emitidas.size}`);
console.log(`primeiros lances mais comuns: ${raiz}`);
console.log(`tamanho da saída: ${(fs.statSync(out).size / 1024).toFixed(1)} KB (${out})`);
