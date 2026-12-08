// Testes dos rótulos: parte pura (limites) e integração com o motor de verdade.
const { loadCore, check, finish } = require('./helpers.cjs');
const { winChance, classify, labelPly, accuracy } = require('../src/labels.js');
const { keyOf } = require('../src/util.js');
const { BOOK_LINES } = require('../src/book-lines.js');

const LABEL_DEPTH = +(process.env.LABEL_DEPTH || 6);
const core = loadCore();
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const book = core.buildBook(BOOK_LINES, START);

// ---------- parte pura ----------
const cp = (v) => ({ type: 'cp', value: v });
const line = (v, uci) => ({ score: cp(v), pv: [uci, 'x'] });
check('chance de vitória: 0 cp = 50%', Math.abs(winChance(cp(0)) - 0.5) < 1e-9);
check('chance de vitória: +100 cp ~ 64%', Math.abs(winChance(cp(100)) - 0.640) < 0.001);
check('mate vale quase 100%', winChance({ type: 'mate', value: 3 }) > 0.999);
const base = { legalCount: 30, inBook: false, afterStatus: 0, materialBefore: 0, materialAfterLine: 0 };
const L = (bestScore, playedAfter) => classify([line(bestScore, 'e2e4'), line(bestScore - 30, 'd2d4')], [line(-playedAfter, 'e7e5')], { ...base, uci: 'a2a3' }).id;
check('perda ~0 = excelente', L(20, 20) === 'excelente');
check('perda pequena = bom', L(20, -10) === 'bom');
check('perda média = imprecisão', L(30, -20) === 'imprecisao');
check('perda grande = erro', L(80, -40) === 'erro');
check('perda enorme = capivarada', L(300, -400) === 'capivarada');
check('lance forçado não recebe selo', classify([line(0, 'a1a2')], [line(0, 'b1b2')], { ...base, uci: 'a1a2', legalCount: 1 }).id === null);
check('livro tem prioridade', classify([line(0, 'e2e4')], [line(0, 'e7e5')], { ...base, uci: 'e2e4', inBook: true }).id === 'livro');
check('precisão', accuracy([0, 0.1]) === 95 && accuracy([]) === null);

// Ramo "Brilhante" com números sintéticos (não há exemplo real verificado; ver HANDOFF).
const sac = { ...base, uci: 'f3e5', materialBefore: 0, materialAfterLine: -7 };
const bril = (second, played, ctx = sac) => classify([line(100, 'f3e5'), line(second, 'd2d4')], [line(-played, 'd6e5')], ctx).id;
check('sacrifício + melhor lance + não ganho = brilhante', bril(20, 100) === 'brilhante');
check('sem sacrifício (troca) = não brilhante', bril(20, 100, { ...sac, materialAfterLine: -1 }) !== 'brilhante');
check('2º melhor lance já ganha = não brilhante', bril(400, 100) !== 'brilhante');
check('sacrifício que deixa a posição pior = não brilhante', classify([line(-150, 'f3e5'), line(-200, 'd2d4')], [line(150, 'd6e5')], sac).id !== 'brilhante');
check('sacrifício pequeno (peão) = não brilhante', bril(20, 100, { ...sac, materialAfterLine: -1 }) !== 'brilhante');

// ---------- integração com o motor ----------
const cache = new Map();
const analyze = async (fen) => { if (!cache.has(fen)) cache.set(fen, core.analyze(fen, LABEL_DEPTH, 0, 2)); return cache.get(fen); };
const engine = { material: async (f) => core.material(f), step: async (f, m) => core.step(f, m) };

async function labelAfter(movesBefore, uci, fen0 = START) {
  let fen = fen0;
  for (const m of movesBefore) fen = core.step(fen, m).fen;
  const info = core.legal(fen);
  const s = core.step(fen, uci);
  const mover = fen.split(' ')[1] === 'w';
  const inBook = keyOf(s.fen) in book.names;
  return labelPly({ analyze, engine, fenBefore: fen, fenAfter: s.fen, uci, moverIsWhite: mover, legalCount: info.moves.length, inBook, afterStatus: s.status });
}

(async () => {
  let r;
  r = await labelAfter(['f2f3', 'e7e5'], 'g2g4');
  check('mate do tolo (g4??) = capivarada', r.id === 'capivarada', r);

  r = await labelAfter(['e2e4', 'e7e5', 'g1f3', 'b8c6'], 'f1b5');
  check('Ruy Lopez 3.Bb5 = livro', r.id === 'livro', r);

  r = await labelAfter(['e2e4', 'e7e5', 'd1h5', 'b8c6'], 'h5e5');
  check('Dxe5?? (dama de graça) = capivarada', r.id === 'capivarada', r);

  r = await labelAfter(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'g8f6', 'e1g1', 'f6e4', 'f1e1', 'e4d6'], 'f3e5');
  check('recaptura simples (Cxe5) NÃO é brilhante', r.id !== 'brilhante', r);

  r = await labelAfter(['e2e4', 'e7e5', 'g1f3', 'd7d6', 'f1c4', 'c8g4', 'b1c3', 'g7g6'], 'f3e5');
  // A melhor defesa (dxe5) RECUSA a dama (aceitar leva a mate), então o sacrifício não é forçado:
  // o motor acha Cxe5 o melhor lance, mas sem sacrifício sob jogo perfeito. Excelente é o certo.
  check('Légal (Cxe5!): melhor lance, sacrifício recusado = excelente', r.id === 'excelente', r);

  r = await labelAfter([], 'e2e4');
  check('1.e4 = livro', r.id === 'livro', r);

  r = await labelAfter([], 'a2a3', START);
  check('1.a3 não é capivarada nem erro', ['excelente', 'bom', 'imprecisao', 'livro'].includes(r.id), r);

  r = await labelAfter([], 'a1a8', '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1');
  check('mate em 1 (Ta8#) = excelente', r.id === 'excelente', r);

  r = await labelAfter([], 'a8a7', 'k7/2K5/8/8/8/8/8/1R6 b - - 0 1');
  check('lance forçado (única jogada) = sem selo', r.id === null, r);
  finish();
})();
