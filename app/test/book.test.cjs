// Livro de aberturas (app/src/book-data.js, gerado por tools/livro/montar-livro.mjs): todo lance dele é legal, o motor
// responde a qualquer primeiro lance, varia de abertura, e lance ruim tem nome mas não tem selo Livro.
const { loadCore, check, finish } = require('./helpers.cjs');
const { BOOK_DATA } = require('../src/book-data.js');
const { makeBook, bookKey } = require('../src/book.js');

const core = loadCore();
const book = makeBook(BOOK_DATA);
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const play = (...moves) => moves.reduce((fen, m) => core.step(fen, m).fen, START);

check('a chave ignora os contadores', bookKey('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')
  === bookKey('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 4 9'));
// Mesmas peças, com e sem captura en passant possível: os lances legais mudam, então a chave também.
const comEp = play('e2e4', 'e7e6', 'e4e5', 'd7d5'), semEp = comEp.replace(' d6 ', ' - ');
check('a chave distingue a posição com captura en passant', comEp !== semEp && bookKey(comEp) !== bookKey(semEp), comEp);

// Percorre toda posição do livro alcançável por qualquer lance legal e confere as duas listas de cada entrada.
const seen = new Set([bookKey(START)]), queue = [START], illegal = [];
while (queue.length) {
  const fen = queue.shift(), legal = core.legal(fen).moves, [, motor, teoria] = BOOK_DATA.pos[bookKey(fen)];
  for (const uci of `${motor} ${teoria}`.split(' ')) if (uci && !legal.includes(uci)) illegal.push(`${fen} ${uci}`);
  for (const uci of book.replies(fen)) if (!legal.includes(uci)) illegal.push(`${fen} replies ${uci}`);  // o que o app joga
  for (const uci of legal) {
    const next = core.step(fen, uci), key = next && bookKey(next.fen);
    if (next && !seen.has(key) && BOOK_DATA.pos[key]) { seen.add(key); queue.push(next.fen); }
  }
}
const entradas = Object.keys(BOOK_DATA.pos).length;
check('nenhum lance do livro é ilegal', illegal.length === 0, illegal.slice(0, 5));
check('a conferência alcança quase todas as entradas do livro', seen.size >= 0.95 * entradas, [seen.size, entradas]);
check('o livro tem milhares de posições alcançáveis', seen.size > 5000, seen.size);

for (const first of core.legal(START).moves) {
  if (!book.replies(play(first)).length) check(`responde a 1.${first}`, false);
}
check('responde a qualquer primeiro lance', core.legal(START).moves.every((m) => book.replies(play(m)).length > 0));

check('o motor não abre com lance ruim', !book.replies(START).some((m) => ['f2f3', 'g2g4', 'b2b4', 'h2h4'].includes(m)), book.replies(START));
check('1.e4 e 1.d4 são teoria e o motor joga ao menos um dos dois',
  book.isTheory(START, 'e2e4') && book.isTheory(START, 'd2d4') && book.replies(START).some((m) => m === 'e2e4' || m === 'd2d4'), book.replies(START));

// Nomes em português, e lance ruim com nome não ganha selo.
check('1.e4 c5 é a Defesa Siciliana', book.name(play('e2e4', 'c7c5')).startsWith('Defesa Siciliana'), book.name(play('e2e4', 'c7c5')));
check('3.Bb5 é a Ruy Lopez', book.name(play('e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5')).startsWith('Ruy Lopez'));
check('o mate do tolo (2.g4) não ganha selo Livro', !book.isTheory(play('f2f3', 'e7e5'), 'g2g4'));

// Contra-ataque: nos gambitos e sistemas, o motor tem resposta pronta.
const gambitos = {
  'gambito do rei': ['e2e4', 'e7e5', 'f2f4'], 'gambito dinamarquês': ['e2e4', 'e7e5', 'd2d4', 'e5d4', 'c2c3'],
  'gambito Evans': ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'b2b4'], 'gambito da dama': ['d2d4', 'd7d5', 'c2c4'],
  'sistema Londres': ['d2d4', 'd7d5', 'g1f3', 'g8f6', 'c1f4'], 'gambito Budapeste': ['d2d4', 'g8f6', 'c2c4', 'e7e5'],
  'gambito letão': ['e2e4', 'e7e5', 'g1f3', 'f7f5'], 'gambito Benko': ['d2d4', 'g8f6', 'c2c4', 'c7c5', 'd4d5', 'b7b5'],
};
for (const [nome, moves] of Object.entries(gambitos)) {
  const fen = play(...moves);
  check(`${nome}: há resposta e nome`, book.replies(fen).length > 0 && book.name(fen) !== '', [book.name(fen), book.replies(fen)]);
}

// Variedade: 50 partidas em que os dois lados seguem o livro.
let seed = 1;
const rng = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const openings = new Set(), plies = [];
for (let g = 0; g < 50; g++) {
  let fen = START, n = 0, name = '';
  for (; n < 40; n++) {
    const legal = core.legal(fen).moves, known = book.replies(fen).filter((m) => legal.includes(m));
    if (!known.length) break;
    fen = core.step(fen, known[Math.floor(rng() * known.length)]).fen;
    name = book.name(fen) || name;
  }
  openings.add(name.split(':')[0]);
  plies.push(n);
}
plies.sort((a, b) => a - b);
check('em 50 partidas aparecem pelo menos 10 aberturas diferentes', openings.size >= 10, [...openings]);
check('o motor segue o livro por 10 lances (meios-lances) ou mais, na mediana', plies[25] >= 10, plies[25]);
console.log(`      posições alcançáveis: ${seen.size}; aberturas em 50 partidas: ${openings.size}; meios-lances de livro (mediana): ${plies[25]}`);
finish();
