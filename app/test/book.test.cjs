// Confere o livro de aberturas: toda linha precisa ser legal e os nomes não podem se repetir.
const { loadCore, check, finish } = require('./helpers.cjs');
const { BOOK_LINES } = require('../src/book-lines.js');
const { BOOK_TREE } = require('../src/book-real.js');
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

// ---------- livro de partidas reais (árvore de lances e contagens, por cima do livro à mão) ----------
const E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
const mini = core.buildBook(BOOK_LINES, START, 'e2e4:10(e7e5:6 c7c5:4) d2d4:6');
check('árvore pequena: pesos = contagens, e os lances só do livro à mão ficam com o menor peso da posição',
  JSON.stringify(mini.next[keyOf(START)].slice(0, 2)) === '["e2e4","d2d4"]' && mini.weights[keyOf(START)].slice(0, 2).join() === '10,6'
  && mini.next[keyOf(START)].includes('c2c4') && mini.weights[keyOf(START)][mini.next[keyOf(START)].indexOf('c2c4')] === 6, [mini.next[keyOf(START)], mini.weights[keyOf(START)]]);
check('árvore pequena: segue a posição depois de 1.e4 (e5 pesa 6, c5 pesa 4, os outros do livro à mão pesam 4)',
  mini.next[keyOf(E4)].slice(0, 2).join() === 'e7e5,c7c5' && mini.weights[keyOf(E4)].slice(0, 2).join() === '6,4' && mini.weights[keyOf(E4)].slice(2).every((w) => w === 4), [mini.next[keyOf(E4)], mini.weights[keyOf(E4)]]);
const semArvore = core.buildBook(BOOK_LINES, START);
check('sem árvore o livro é o de sempre: sem pesos, todos os lances valem o mesmo', Object.keys(semArvore.weights).length === 0 && JSON.stringify(semArvore.next) === JSON.stringify(book.next));
check('a árvore não muda nomes de aberturas nem o rótulo "livro" (que vêm só das linhas à mão)', JSON.stringify(mini.names) === JSON.stringify(semArvore.names));
const ruim = core.buildBook(BOOK_LINES, START, 'e2e4:5(e2e4:3(a1a8:2) e7e5:2) h7h5:1');
check('lance ilegal na árvore vira erro e é ignorado (com os filhos dele); os vizinhos legais ficam', ruim.errors.length === 2 && ruim.errors.every((e) => /ilegal/.test(e)) && ruim.next[keyOf(E4)][0] === 'e7e5' && ruim.weights[keyOf(START)].length === ruim.next[keyOf(START)].length, [ruim.errors, ruim.next[keyOf(E4)]]);
const real = core.buildBook(BOOK_LINES, START, BOOK_TREE);
const nPesos = Object.keys(real.weights).length;
check(`o livro real do repositório monta sem erro (${nPesos} posições com contagens)`, real.errors.length === 0 && nPesos > 500, real.errors.slice(0, 3));
check('em toda posição com contagens, a lista de pesos acompanha a de lances e os pesos são positivos',
  Object.keys(real.weights).every((k) => real.weights[k].length === real.next[k].length && real.weights[k].every((w) => w > 0)));
check('o livro real é bem mais largo que o à mão e tem 1.e4 com peso maior que 1.d4 e 1.c4', (() => { const n = real.next[keyOf(START)], w = real.weights[keyOf(START)]; const p = (u) => w[n.indexOf(u)]; return p('e2e4') > p('d2d4') && p('d2d4') > p('c2c4'); })());
check('os lances do livro à mão continuam disponíveis onde o livro real tem dados', Object.keys(real.weights).every((k) => (book.next[k] || []).every((u) => real.next[k].includes(u))));
finish();
