// Testes dos rótulos: parte pura (limites) e integração com o motor de verdade.
const { loadCore, check, finish } = require('./helpers.cjs');
const { winChance, classify, explain, labelPly, accuracy, settle } = require('../src/labels.js');
const { BOOK_DATA } = require('../src/book-data.js');
const { makeBook } = require('../src/book.js');

const LABEL_DEPTH = +(process.env.LABEL_DEPTH || 12);
const core = loadCore();
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const book = makeBook(BOOK_DATA);

// ---------- parte pura ----------
const cp = (v) => ({ type: 'cp', value: v });
const line = (v, uci) => ({ score: cp(v), pv: [uci, 'x'] });
check('chance de vitória: 0 cp = 50%', Math.abs(winChance(cp(0)) - 0.5) < 1e-9);
check('chance de vitória: +100 cp ~ 64%', Math.abs(winChance(cp(100)) - 0.640) < 0.001);
check('mate vale quase 100%', winChance({ type: 'mate', value: 3 }) > 0.999);
const base = { legalCount: 30, inBook: false, afterStatus: 0, materialBefore: 0, materialAfterLine: 0 };
const L = (bestScore, playedAfter) => classify([line(bestScore, 'e2e4'), line(bestScore - 30, 'd2d4')], [line(-playedAfter, 'e7e5')], { ...base, uci: 'a2a3' }).id;
check('perda ~0, lance fora das linhas = excelente (nunca melhor)', L(20, 20) === 'excelente');
check('perda pequena = bom', L(20, -10) === 'bom');
check('perda média = imprecisão', L(30, -20) === 'imprecisao');
check('perda grande = erro', L(80, -40) === 'erro');
check('perda enorme = capivarada', L(300, -400) === 'capivarada');
check('lance forçado não recebe selo', classify([line(0, 'a1a2')], [line(0, 'b1b2')], { ...base, uci: 'a1a2', legalCount: 1 }).id === null);
check('livro tem prioridade', classify([line(0, 'e2e4')], [line(0, 'e7e5')], { ...base, uci: 'e2e4', inBook: true }).id === 'livro');
check('precisão', accuracy([0, 0.1]) === 95 && accuracy([]) === null);

// Melhor, Ótimo e Chance perdida com números sintéticos. Duas linhas: e2e4 (a melhor) e d2d4.
const two = (a, b) => [line(a, 'e2e4'), line(b, 'd2d4')];
const R = (lines, uci, extra = {}) => classify(lines, [line(-50, 'e7e5')], { ...base, uci, ...extra }).id;
check('melhor: o 1º lance da análise, sem ser o único bom', R(two(20, 15), 'e2e4') === 'melhor');
check('melhor: lance equivalente na 2ª linha (perde 0,14%)', R(two(20, 19), 'd2d4') === 'melhor');
check('limite: perde 0,44% = melhor', R(two(20, 17), 'd2d4') === 'melhor');
check('limite: perde 0,72% = excelente', R(two(20, 15), 'd2d4') === 'excelente');
check('excelente: perde ~1,2%', R(two(20, 12), 'd2d4') === 'excelente');
check('ótimo: melhor lance e o 2º perde mais de 15 pontos', R(two(150, 0), 'e2e4') === 'otimo');
check('sem lance único (diferença de 6 pontos) = melhor, não ótimo', R(two(150, 100), 'e2e4') === 'melhor');
check('recaptura na casa do lance anterior nunca é ótimo', R(two(150, 0), 'e2e4', { prevUci: 'f6e4' }) === 'melhor');
check('dar xeque-mate nunca é ótimo: é melhor', R(two(150, 0), 'e2e4', { afterStatus: 2 }) === 'melhor');
check('lance fora das linhas nunca é melhor nem ótimo, mesmo sem perder nada',
  classify(two(150, 0), [line(-150, 'e7e5')], { ...base, uci: 'a2a3' }).id === 'excelente');
check('chance perdida: o adversário errou e você devolve parte da vantagem', R(two(300, 130), 'd2d4', { prevLoss: 0.15 }) === 'chanceperdida');
check('sem chance perdida se o lance anterior foi só "bom"', R(two(300, 130), 'd2d4', { prevLoss: 0.04 }) === 'erro');
check('sem chance perdida sem lance anterior contado (primeiro, forçado ou de livro)', R(two(300, 130), 'd2d4', { prevLoss: null }) === 'erro');
check('sem chance perdida se não havia vantagem de verdade (57%)', R(two(50, 0), 'd2d4', { prevLoss: 0.3 }) === 'imprecisao');
check('capivarada tem prioridade sobre chance perdida', R(two(300, -100), 'd2d4', { prevLoss: 0.3 }) === 'capivarada');

// O motivo (texto) de cada rótulo.
const why = (id, r = {}, info = {}) => explain({ id, loss: 0.12, gap: 0.2, sacrifice: 3, bestScore: { type: 'cp', value: 123 }, playedScore: { type: 'cp', value: -40 }, ...r }, { bestSan: 'Nf3', ...info });
check('motivo do livro cita a abertura', why('livro', {}, { opening: 'Abertura Espanhola' }).includes('Abertura Espanhola'));
check('motivo do erro cita o melhor lance, a perda e a avaliação', /Nf3 \(\+1,2\)/.test(why('erro')) && why('erro').includes('12%') && why('erro').includes('-0,4'));
check('motivo do ótimo cita a diferença para o 2º melhor lance', why('otimo').includes('20%'));
check('motivo do mate: "Dá xeque-mate"', why('melhor', {}, { afterStatus: 2 }) === 'Dá xeque-mate.');
check('motivo da capivarada avisa do mate do adversário', why('capivarada', { playedScore: { type: 'mate', value: -1 } }).includes('mate em 1'));
check('motivo da chance perdida cita o erro do adversário', why('chanceperdida').includes('adversário errou'));
check('lance forçado explica por que não tem selo', explain({ id: null }, {}).includes('um lance legal'));

// Ramo "Brilhante" com números sintéticos (não há exemplo real verificado; ver HANDOFF).
const sac = { ...base, uci: 'f3e5', materialBefore: 0, materialAfterLine: -7 };
const bril = (second, played, ctx = sac) => classify([line(100, 'f3e5'), line(second, 'd2d4')], [line(-played, 'd6e5')], ctx).id;
check('sacrifício + melhor lance + não ganho = brilhante', bril(20, 100) === 'brilhante');
check('sem sacrifício (troca) = não brilhante', bril(20, 100, { ...sac, materialAfterLine: -1 }) !== 'brilhante');
check('2º melhor lance já ganha = não brilhante', bril(400, 100) !== 'brilhante');
check('sacrifício que deixa a posição pior = não brilhante', classify([line(-150, 'f3e5'), line(-200, 'd2d4')], [line(150, 'd6e5')], sac).id !== 'brilhante');
check('sacrifício pequeno (peão) = não brilhante', bril(20, 100, { ...sac, materialAfterLine: -1 }) !== 'brilhante');
check('dois peões a menos não é sacrifício de peça', bril(20, 100, { ...sac, materialAfterLine: -2, pieceLost: 0 }) !== 'brilhante');
check('qualidade (torre por peça menor) é sacrifício', bril(20, 100, { ...sac, materialAfterLine: -2, pieceLost: 5 }) === 'brilhante');

// Fase 3 do PLANO: o sacrifício tem de ser claramente melhor que o melhor OUTRO lance.
check('lance fora das linhas da análise nunca é brilhante',
  classify([line(100, 'd2d4'), line(20, 'c2c4')], [line(-200, 'd6e5')], sac).id !== 'brilhante');
check('sacrifício que empata com um lance calmo não é brilhante', bril(90, 100) !== 'brilhante');
check('sacrifício na 2ª linha, atrás de um lance calmo, não é brilhante',
  classify([line(100, 'd2d4'), line(98, 'f3e5')], [line(-98, 'd6e5')], sac).id !== 'brilhante');

// ---------- integração com o motor ----------
const cache = new Map();
const analyzeAt = (depth) => async (fen) => { const key = `${depth}|${fen}`; if (!cache.has(key)) cache.set(key, core.analyze(fen, depth, 0, 2)); return cache.get(key); };
const analyze = analyzeAt(LABEL_DEPTH), confirm = analyzeAt(LABEL_DEPTH + 4);
const engine = { material: async (f) => core.material(f), step: async (f, m) => core.step(f, m), legal: async (f) => (core.legal(f) || {}).moves || null };

async function labelAfter(movesBefore, uci, fen0 = START, fundo = {}) {
  let fen = fen0, prev = null;
  for (const m of movesBefore) {
    const s0 = core.step(fen, m);
    prev = { fenBefore: fen, uci: m, status: s0.status, legalCount: core.legal(fen).moves.length, inBook: book.isTheory(fen, m) };
    fen = s0.fen;
  }
  if (fundo.prev) prev.deeper = fundo.prev;
  const info = core.legal(fen);
  const s = core.step(fen, uci);
  const mover = fen.split(' ')[1] === 'w';
  const inBook = book.isTheory(fen, uci);
  return labelPly({ analyze, confirm, engine, fenBefore: fen, fenAfter: s.fen, uci, moverIsWhite: mover, legalCount: info.moves.length, inBook, afterStatus: s.status, prev, opening: book.name(s.fen), deeper: fundo.deeper });
}

(async () => {
  let r;
  r = await labelAfter(['f2f3', 'e7e5'], 'g2g4');
  check('mate do tolo (g4??) = capivarada', r.id === 'capivarada', r);
  check('capivarada: o motivo cita o melhor lance e o mate', /preferia Q?h?[A-Za-z0-9+#]+ /.test(r.reason) && r.reason.includes('mate em 1'), r.reason);
  const g4 = r;
  r = await labelAfter(['f2f3', 'e7e5', 'g2g4'], 'd8h4');
  check('a perda do lance anterior é a MESMA que o rótulo dele mostra', Math.abs(r.prevLoss - g4.loss) < 1e-12, [r.prevLoss, g4.loss]);
  check('Dh4# dá xeque-mate = melhor, com o motivo certo', r.id === 'melhor' && r.reason === 'Dá xeque-mate.', r);
  r = await labelAfter(['e2e4', 'e7e5', 'g1f3', 'b8c6'], 'f1b5');
  check('motivo do livro cita o nome da abertura do livro', r.reason.startsWith('Lance de abertura conhecido: '), r.reason);

  r = await labelAfter(['e2e4', 'e7e5', 'g1f3', 'b8c6'], 'f1b5');
  check('Ruy Lopez 3.Bb5 = livro', r.id === 'livro', r);

  r = await labelAfter(['e2e4', 'e7e5', 'd1h5', 'b8c6'], 'h5e5');
  check('Dxe5?? (dama de graça) = capivarada', r.id === 'capivarada', r);

  r = await labelAfter(['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'g8f6', 'e1g1', 'f6e4', 'f1e1', 'e4d6'], 'f3e5');
  check('recaptura simples (Cxe5) NÃO é brilhante', r.id !== 'brilhante', r);

  r = await labelAfter(['e2e4', 'e7e5', 'g1f3', 'd7d6', 'f1c4', 'c8g4', 'b1c3', 'g7g6'], 'f3e5');
  // A melhor defesa (dxe5) RECUSA a dama (aceitar leva a mate): o sacrifício é oferecido, e isso vale Brilhante.
  check('Légal (Cxe5!): sacrifício oferecido e recusado = brilhante', r.id === 'brilhante' && r.declined === true, r);
  check('o motivo do oferecido diz que aceitar não compensa', /aceitar não compensa/.test(r.reason), r.reason);

  r = await labelAfter(['a2a3', 'a7a6', 'e2e4', 'e7e5', 'g1f3', 'b8c6', 'd2d4', 'e5d4'], 'f3d4');
  check('troca igual (o cavalo pode ser tomado e retomado) não é brilhante', r.id !== 'brilhante', r);

  r = await labelAfter(['e2e4', 'e7e5', 'g1f3', 'b8c6'], 'f1a6');
  check('bispo pendurado de graça não é brilhante', r.id !== 'brilhante', r);

  r = await labelAfter([], 'e2e4');
  check('1.e4 = livro', r.id === 'livro', r);

  r = await labelAfter(['f2f3', 'e7e5'], 'g2g4');
  check('lance de nome conhecido mas ruim não ganha o selo Livro', r.id !== 'livro', r);

  r = await labelAfter([], 'a2a3', START);
  check('1.a3 não é capivarada nem erro', ['excelente', 'bom', 'imprecisao', 'livro'].includes(r.id), r);

  r = await labelAfter([], 'a1a8', '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1');
  check('mate em 1 (Ta8#) = melhor (dar mate nunca é ótimo)', r.id === 'melhor', r);

  r = await labelAfter([], 'a8a7', 'k7/2K5/8/8/8/8/8/1R6 b - - 0 1');
  check('lance forçado (única jogada) = sem selo', r.id === null, r);

  // Selos Brilhante que o app dava em partidas reais e o Stockfish reprova (tools/medicoes/brilhantes.md).
  const falsos = [
    ['final empatado: qualquer lance empata', '8/8/4B2b/3K1pk1/8/8/8/8 w - - 0 68', 'e6f5'],
    ['sacrifício ruim que a análise rasa aprova', 'r1bqkb1r/1p1npp2/p2p1p1p/1B6/3NP3/8/PPP2PPP/RN1Q1RK1 w kq - 0 9', 'd4e6'],
    ['final empatado com torre em jogo', '8/8/3K4/1R3p2/5P2/8/p1b5/k7 b - - 1 64', 'c2b3'],
    ['torre em c2: há lance igual ou melhor', '2r3k1/3b1pp1/3q3p/8/3P1P2/8/B2Q2P1/R5K1 b - - 4 29', 'c8c2'],
  ];
  for (const [nome, fen, uci] of falsos) {
    r = await labelAfter([], uci, fen);
    check(`não é brilhante: ${nome}`, r.id !== 'brilhante', { id: r.id, loss: r.loss, gap: r.gap });
  }

  // Análise funda (aprofundamento): a nota do lance sai dela, e a perda do lance anterior sai da dele.
  const linha = (uci, value) => ({ depth: 18, score: { type: 'cp', value }, pv: [uci] });
  r = await labelAfter(['a2a3', 'a7a6'], 'h2h3', START, { deeper: [linha('h2h3', 20), linha('e2e4', 15)] });
  check('com análise funda, o melhor dela não perde nada', r.loss === 0 && r.best === 'h2h3', r);
  r = await labelAfter(['a2a3', 'a7a6'], 'h2h3', START, { prev: [linha('e7e5', 300), linha('a7a6', -300)] });
  const esperado = winChance({ type: 'cp', value: 300 }) - winChance({ type: 'cp', value: -300 });
  check('o lance anterior é medido pela análise funda que o rotulou', Math.abs(r.prevLoss - esperado) < 1e-12, [r.prevLoss, esperado]);

  // O app passa a análise funda quando o lance está nela. O Brilhante não pode sair só por causa disso.
  const torre = '2r3k1/3b1pp1/3q3p/8/3P1P2/8/B2Q2P1/R5K1 b - - 4 29';
  r = await labelAfter([], 'c8c2', torre, { deeper: await confirm(torre) });
  check('torre em c2 com análise funda: continua sem Brilhante', r.id !== 'brilhante', r);

  // Posição de fim de jogo não tem análise: no app com o Stockfish o pedido falha e o lance ficaria sem selo para sempre.
  const comLinhas = async (fen, uci, before, after, confirm = null, deeper = null) => {
    const s = core.step(fen, uci);
    const soEmJogo = async (f) => {
      if (core.legal(f).status >= 2) throw new Error('cancelado');
      return f === fen ? before : f === s.fen ? after : core.analyze(f, LABEL_DEPTH, 0, 2);
    };
    try {
      return await labelPly({ analyze: soEmJogo, engine, fenBefore: fen, fenAfter: s.fen, uci, moverIsWhite: true, legalCount: core.legal(fen).moves.length, inBook: false, afterStatus: s.status, confirm, deeper });
    } catch (e) { return { id: e.message }; }
  };
  const nota = (score, ...pv) => ({ score, pv });
  r = await comLinhas('3r2k1/5ppp/8/8/8/8/4QPPP/4R1K1 w - - 0 1', 'e2e8',
    [nota({ type: 'mate', value: 2 }, 'e2e8', 'd8e8', 'e1e8'), nota(cp(0), 'g2g3')], [nota({ type: 'mate', value: -1 }, 'd8e8', 'e1e8')]);
  check('linha que termina em mate por captura: o lance recebe o selo', r.id === 'brilhante', r);
  r = await comLinhas('4r1k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', 'd1e1',
    [nota(cp(100), 'd1e1', 'g7g6'), nota(cp(0), 'g2g3')], [nota(cp(-100), 'g7g6')]);
  check('aceitar a peça oferecida dá mate: o lance recebe o selo', !!r.id && r.id !== 'cancelado' && r.id !== 'brilhante', r);

  // A análise de confirmação só pode vetar o Brilhante.
  const dama = ['3r2k1/5ppp/8/8/8/8/4QPPP/4R1K1 w - - 0 1', 'e2e8',
    [nota({ type: 'mate', value: 2 }, 'e2e8', 'd8e8', 'e1e8'), nota(cp(0), 'g2g3')], [nota({ type: 'mate', value: -1 }, 'd8e8', 'e1e8')]];
  r = await comLinhas(...dama, async () => dama[2]);
  check('confirmação que concorda mantém o Brilhante', r.id === 'brilhante', r);
  r = await comLinhas(...dama, async () => [nota(cp(0), 'g2g3'), nota(cp(-50), 'h2h3')]);
  check('confirmação que discorda tira o Brilhante', !!r.id && r.id !== 'cancelado' && r.id !== 'brilhante', r);

  // Com teto de tempo, num aparelho lento a "confirmação" pode não passar da profundidade base: aí ela não confirma nada.
  const na = (depth, value, ...pv) => ({ depth, score: cp(value), pv });
  const linhas = (depth) => [na(depth, 500, 'e2e8', 'd8e8', 'e1e8'), na(depth, 0, 'g2g3')];
  const rasa = [dama[0], dama[1], linhas(12), [na(12, -500, 'd8e8', 'e1e8')]];
  r = await comLinhas(...rasa, async () => linhas(12));
  check('confirmação que não passou da profundidade base: sem Brilhante', !!r.id && r.id !== 'cancelado' && r.id !== 'brilhante', r);
  r = await comLinhas(...rasa, async () => linhas(16));
  check('confirmação mais funda: Brilhante', r.id === 'brilhante', r);
  // A análise do aprofundamento que já passou da base confirma: uma confirmação cortada pelo tempo não a desfaz.
  r = await comLinhas(...rasa, async () => linhas(12), linhas(16));
  check('análise já funda e confirmação cortada: Brilhante', r.id === 'brilhante', r);
  r = await comLinhas(...rasa, async () => [na(18, 0, 'g2g3'), na(18, -50, 'h2h3')], linhas(16));
  check('confirmação mais funda que discorda ainda tira o Brilhante', !!r.id && r.id !== 'cancelado' && r.id !== 'brilhante', r);

  // Uma troca na mesma casa vai até o fim antes de o material ser contado; o lance quieto seguinte fica de fora.
  const coluna = '3r2k1/3r4/8/3p4/8/8/3R4/3R2K1 w - - 0 1', troca = ['d2d5', 'd7d5', 'd1d5', 'd8d5'];
  const fimDaTroca = troca.reduce((f, m) => core.step(f, m).fen, coluna);
  const parou = await settle({ analyze: async () => [], engine }, coluna, [...troca, 'g1f2'], 1);
  check('a retomada na mesma casa segue além do mínimo de lances', parou === fimDaTroca, [parou, fimDaTroca]);
  finish();
})();
