// Confere o livro de aberturas: toda linha precisa ser legal e os nomes não podem se repetir.
const { loadCore, check, finish } = require('./helpers.cjs');
const { BOOK_LINES } = require('../src/book-lines.js');
const { keyOf } = require('../src/util.js');

const core = loadCore();
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const book = core.buildBook(BOOK_LINES, START);

check(`${BOOK_LINES.length} linhas, nenhuma com lance ilegal`, book.errors.length === 0, book.errors);
check('nenhuma linha repetida', new Set(BOOK_LINES.map((l) => l[1])).size === BOOK_LINES.length);
const count = Object.keys(book.names).length;
check(`posições no livro (${count})`, count > 300);
check('1.e4 está no livro', (book.next[keyOf(START)] || []).includes('e2e4'));
check('após 1.e4 há várias respostas', (book.next[keyOf('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1')] || []).length >= 6);
const nameAfter = (fen) => book.names[keyOf(fen)];
check('nome após 1.e4', nameAfter('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1') === 'Abertura do peão do rei');
check('nome após 1.e4 e5', nameAfter('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2') === 'Partida aberta');
check('nome após 1.e4 e5 2.Nf3', nameAfter('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2') === 'Abertura do cavalo do rei');
check('nome após 3.Bb5 (Ruy Lopez)', nameAfter('r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3') === 'Ruy Lopez');
check('nome após 1.e4 c5', nameAfter('rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq c6 0 2') === 'Defesa siciliana');
check('posição fora do livro não tem nome', book.names[keyOf('rnbqkbnr/pppppppp/8/8/8/5P2/PPPPP1PP/RNBQKBNR b KQkq - 0 1')] === undefined);
finish();
