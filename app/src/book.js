// Livro de aberturas: consulta os dados de book-data.js (gerados por tools/livro/montar-livro.mjs).
// Três coisas separadas por posição: o NOME, os lances que o motor JOGA (os melhores pela análise funda) e os lances de
// TEORIA que ganham o selo Livro (lance de nome conhecido mas ruim tem nome e não tem selo).

if (typeof module !== 'undefined' && typeof keyOf === 'undefined') { var { keyOf } = require('./util.js'); }

// Chave curta da posição (peças, vez, roques e a casa de en passant): mistura de 53 bits (cyrb53) em base 36.
// O motor só escreve a casa de en passant no FEN quando um peão pode capturar, então ela só separa posições diferentes.
function bookKey(fen) {
  const ep = fen.split(' ')[3];
  const s = ep === '-' ? keyOf(fen) : `${keyOf(fen)} ${ep}`;
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

// data = { names: [...], pos: { chave: [índice do nome ou -1, "lances do motor", "lances de teoria"] } }
function makeBook(data) {
  const at = (fen) => data.pos[bookKey(fen)];
  const list = (s) => (s ? s.split(' ') : []);
  return {
    name: (fen) => { const e = at(fen); return e && e[0] >= 0 ? data.names[e[0]] : ''; },
    replies: (fen) => { const e = at(fen); return e ? list(e[1]) : []; },
    isTheory: (fenBefore, uci) => { const e = at(fenBefore); return !!e && list(e[2]).includes(uci); },
  };
}

if (typeof module !== 'undefined') module.exports = { bookKey, makeBook };
