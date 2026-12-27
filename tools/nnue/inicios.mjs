#!/usr/bin/env node
// Monta listas de posições iniciais para o autojogo (6º argumento de tools/nnue/gerar.sh), um FEN por linha.
//
//   node tools/nnue/inicios.mjs livro <saida>     posições do livro do app entre o 6º e o 12º meio-lance
//   node tools/nnue/inicios.mjs taticas <saida>   problemas de AJUSTE, na posição antes do erro do adversário
//   node tools/nnue/inicios.mjs dividir <lista> <treino> <validacao>   separa 1 em cada 10 posições para a validação
//
// As posições de conferência (tools/medicoes/taticas/posicoes.tsv) nunca entram: são a prova de que algo melhorou.
// O gerador rótula tudo com o próprio motor; nenhuma nota do juiz do livro vai para o treino.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const [fonte, saida] = process.argv.slice(2);

if (fonte === 'dividir') {
  // Decide pelo sha1 das quatro primeiras partes do FEN: a mesma posição cai sempre do mesmo lado.
  const [lista, treino, validacao] = process.argv.slice(3);
  if (!validacao) { console.error('uso: inicios.mjs dividir <lista> <treino> <validacao>'); process.exit(2); }
  const partes = [[], []];
  for (const linha of fs.readFileSync(lista, 'utf8').split(/\r?\n/)) {
    if (!linha) continue;
    const chave = linha.split(' ').slice(0, 4).join(' ');
    partes[createHash('sha1').update(chave).digest()[0] < 26 ? 1 : 0].push(linha);
  }
  if (!partes[0].length || !partes[1].length) { console.error('lista pequena demais para dividir'); process.exit(1); }
  fs.writeFileSync(treino, partes[0].join('\n') + '\n');
  fs.writeFileSync(validacao, partes[1].join('\n') + '\n');
  console.log(`treino: ${partes[0].length}; validação: ${partes[1].length}`);
  process.exit(0);
}
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const fens = new Map();  // posição (sem contadores) -> FEN
const juntar = (fen) => fens.set(fen.split(' ').slice(0, 4).join(' '), fen);

if (fonte === 'livro') {
  const { loadCore } = require('../../app/test/helpers.cjs');
  const { BOOK_DATA } = require('../../app/src/book-data.js');
  const { makeBook, bookKey } = require('../../app/src/book.js');
  const core = loadCore(), book = makeBook(BOOK_DATA);
  let camada = [START];
  const vistos = new Set([bookKey(START)]);
  for (let ply = 0; ply < 12; ply++) {
    const proxima = [];
    for (const fen of camada) {
      const legais = core.legal(fen).moves;
      for (const uci of new Set([...book.replies(fen), ...legais.filter((m) => book.isTheory(fen, m))])) {
        const lance = core.step(fen, uci);
        if (!lance || vistos.has(bookKey(lance.fen))) continue;
        vistos.add(bookKey(lance.fen));
        proxima.push(lance.fen);
        if (ply + 1 >= 6) juntar(lance.fen);
      }
    }
    camada = proxima;
  }
} else if (fonte === 'taticas') {
  const linhas = fs.readFileSync(new URL('../medicoes/taticas/posicoes.tsv', import.meta.url), 'utf8').trim().split(/\r?\n/);
  const campos = linhas[0].split('\t'), conjunto = campos.indexOf('conjunto'), fen = campos.indexOf('fen');
  for (const linha of linhas.slice(1)) { const c = linha.split('\t'); if (c[conjunto] === 'ajuste') juntar(c[fen]); }
} else {
  console.error('uso: inicios.mjs livro|taticas <saida> | dividir <lista> <treino> <validacao>');
  process.exit(2);
}
if (!fens.size || !saida) { console.error('nada para gravar'); process.exit(1); }
fs.writeFileSync(saida, [...fens.values()].join('\n') + '\n');
console.log(`${fens.size} posições em ${saida}`);
