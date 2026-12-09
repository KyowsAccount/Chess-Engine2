// Testes do leitor de PGN e da conversão SAN -> UCI, com o motor WebAssembly de verdade.
const { loadCore, check, finish } = require('./helpers.cjs');
const { normalizeSan, sanToUci, parseMovetext, parsePgn, gameSetup, replayGame, buildPgn } = require('../src/pgn.js');
const { toSan } = require('../src/util.js');

const core = loadCore();
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const legalFn = (fen) => core.legal(fen), stepFn = (fen, uci) => core.step(fen, uci);
const at = (fen, san) => sanToUci(fen, core.legal(fen).moves, san);

(async () => {
  // ---------- forma canônica ----------
  check('normalizeSan tira anotações e escreve roque e promoção de um jeito só',
    normalizeSan('Nf3!?') === 'Nf3' && normalizeSan('Qxe7#') === 'Qxe7' && normalizeSan('0-0') === 'O-O' && normalizeSan('0-0-0+') === 'O-O-O'
    && normalizeSan('e8Q') === 'e8=Q' && normalizeSan('e8=q+') === 'e8=Q' && normalizeSan('exd6 e.p.') === 'exd6' && normalizeSan('exd8=N') === 'exd8=N');

  // ---------- SAN -> UCI em posições montadas ----------
  check('abertura: e4, Nf3 e a forma com casa de origem completa', at(START, 'e4') === 'e2e4' && at(START, 'Nf3') === 'g1f3' && at(START, 'Ng1f3') === 'g1f3' && at(START, 'Ng1-f3') === null);
  check('lance ilegal ou ambíguo vira null', at(START, 'Ke2') === null && at(START, 'e5') === null && at(START, 'Nd4') === null && at(START, 'lixo') === null);
  const ROQUE = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
  check('roque curto e longo, com letra O ou com zero', at(ROQUE, 'O-O') === 'e1g1' && at(ROQUE, 'O-O-O') === 'e1c1' && at(ROQUE, '0-0') === 'e1g1' && at(ROQUE, '0-0-0') === 'e1c1');
  const PROMO = '8/P7/8/8/8/8/7k/K7 w - - 0 1';
  check('promoção: a8=Q, a8Q, a8=n (qualquer caixa) e subpromoção', at(PROMO, 'a8=Q') === 'a7a8q' && at(PROMO, 'a8Q') === 'a7a8q' && at(PROMO, 'a8=n') === 'a7a8n' && at(PROMO, 'a8=R+') === 'a7a8r');
  check('promoção sem a peça é recusada (ambígua entre quatro lances)', at(PROMO, 'a8') === null);
  const EP = 'rnbqkbnr/ppp1pppp/8/8/3pP3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
  check('en passant: dxe3, e a forma sem o x (de3) e com e.p.', at(EP, 'dxe3') === 'd4e3' && at(EP, 'de3') === 'd4e3' && at(EP, 'dxe3 e.p.') === 'd4e3');
  const DUAS = '4k3/8/8/8/8/8/6K1/R6R w - - 0 1';
  check('desambiguação por coluna: duas torres na mesma fileira', at(DUAS, 'Rad1') === 'a1d1' && at(DUAS, 'Rhd1') === 'h1d1' && at(DUAS, 'Rd1') === null);
  const TRES = '4k3/8/8/8/R7/8/R6R/4K3 w - - 0 1';
  check('desambiguação por linha e por casa inteira', at(TRES, 'R4a3') === 'a4a3' && at(TRES, 'R2a3') === 'a2a3' && at(TRES, 'Ra2a3') === 'a2a3' && at(TRES, 'Rha3') === null);

  // ---------- texto PGN ----------
  const ABERTA = `﻿[Event "Ópera"]\r\n[Site "Paris"]\r\n[White "Morphy, Paul"]\r\n[Black "Duque de Brunswick e Conde Isouard"]\r\n[Result "1-0"]\r\n\r\n` +
    '1.e4 e5 2.Nf3 d6 3.d4 Bg4?! {Um comentário com [colchete], (parênteses) e 1-0 dentro.} 4.dxe5 Bxf3 5.Qxf3 dxe5 6.Bc4 Nf6 7.Qb3 Qe7 ' +
    '8.Nc3 c6 9.Bg5 {[%clk 0:02:10]} b5 10.Nxb5 $1 cxb5 11.Bxb5+ Nbd7 12.O-O-O Rd8 13.Rxd7 Rxd7 14.Rd1 Qe6 ' +
    '15.Bxd7+ (15.Bxd7+ Nxd7 16.Qb8+!! (16.Qxe6+ fxe6) 16...Nxb8) Nxd7 ; comentário de linha\n16.Qb8+ Nxb8 17.Rd8# 1-0\r\n';
  const [opera] = parsePgn(ABERTA);
  check('PGN: cabeçalhos, 33 lances e resultado, apesar de comentários (com colchetes e parênteses), variantes aninhadas, NAG, ; e CRLF',
    opera.tags.Event === 'Ópera' && opera.tags.White === 'Morphy, Paul' && opera.sans.length === 33 && opera.result === '1-0' && opera.sans[0] === 'e4' && opera.sans[32] === 'Rd8#', opera.sans);
  const rep = await replayGame({ fen: START, sans: opera.sans, legalFn, stepFn });
  check('a partida da Ópera repete inteira e termina em xeque-mate', !rep.error && rep.plies.length === 33 && rep.plies[32].status === 2 && rep.plies[32].san === 'Rd8#', rep.error);
  check('cada lance repetido traz o necessário para o app (FEN antes/depois, cor, quantidade de lances legais)',
    rep.plies[0].white === true && rep.plies[1].white === false && rep.plies[0].fenBefore === START && rep.plies[0].legalCount === 20 && rep.plies[1].fenBefore === rep.plies[0].fenAfter);

  const MUITOS = '[Event "A"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1\n\n\n[Event "B"]\n[Result "*"]\n[FEN "8/P7/8/8/8/8/7k/K7 w - - 0 1"]\n\n1. a8=Q *\n\n[Event "C"]\n\n1. d4 d5 1/2-1/2\n';
  const tres = parsePgn(MUITOS);
  check('vários jogos no mesmo texto: separados, cada um com seu resultado', tres.length === 3 && tres[0].sans.join(' ') === 'f3 e5 g4 Qh4#' && tres[0].result === '0-1' && tres[1].result === '*' && tres[2].result === '1/2-1/2' && tres[2].tags.Event === 'C', tres.map((g) => g.sans.length));
  check('jogo sem cabeçalho (só lances) também é lido', parsePgn('1.e4 e5 2.Nf3').length === 1 && parsePgn('1.e4 e5 2.Nf3')[0].sans.length === 3);
  check('número de lance colado ("1.e4"), reticências ("1...e5") e resultado no meio', parseMovetext('1.e4 1...e5 2.Nf3 *').sans.join(',') === 'e4,e5,Nf3');
  check('texto vazio ou só espaços não dá jogo nenhum', parsePgn('').length === 0 && parsePgn('  \n \n').length === 0);
  check('um texto qualquer (palavras soltas) não vira lance nenhum', parseMovetext('isto não é um PGN').sans.length === 0 && parsePgn('isto não é um PGN').length === 0);
  check('anotações e formas de escrever o lance ainda passam (Nf3!?, e8q, 0-0, exd6, Qh4xe1, ‼)', parseMovetext('Nf3!? e8q 0-0 exd6 Qh4xe1 O-O-O+ Rd8# e4‼').sans.length === 8 && parseMovetext('1. e4 +- e5 = 2. Nf3').sans.join(',') === 'e4,e5,Nf3');

  // ---------- posição inicial e variantes ----------
  check('FEN do cabeçalho vale; sem FEN é a posição inicial', gameSetup(tres[1]).fen === '8/P7/8/8/8/8/7k/K7 w - - 0 1' && gameSetup(tres[0]).fen === START);
  check('Chess960 e variantes são recusadas com um motivo', /não é suportada/.test(gameSetup({ tags: { Variant: 'Chess960' } }).error || '') && /não é suportada/.test(gameSetup({ tags: { Variant: 'Crazyhouse' } }).error || '') && !gameSetup({ tags: { Variant: 'Standard' } }).error && !gameSetup({ tags: { Rules: 'chess' } }).error);
  check('FEN de quatro campos ganha os contadores', gameSetup({ tags: { FEN: '8/P7/8/8/8/8/7k/K7 w - -' } }).fen === '8/P7/8/8/8/8/7k/K7 w - - 0 1');

  // ---------- erros ----------
  const ruim = await replayGame({ fen: START, sans: ['e4', 'e5', 'Ke5'], legalFn, stepFn });
  check('lance ilegal no meio: devolve os lances bons e aponta o ruim', ruim.plies.length === 2 && ruim.error.index === 2 && ruim.error.san === 'Ke5' && /lance 3 \(Ke5\)/.test(ruim.error.text), ruim.error);
  const depoisDoMate = await replayGame({ fen: START, sans: ['f3', 'e5', 'g4', 'Qh4#', 'Nc3'], legalFn, stepFn });
  check('lances depois do xeque-mate são recusados', depoisDoMate.plies.length === 4 && /depois do fim/.test(depoisDoMate.error.text), depoisDoMate.error);

  // ---------- escrever PGN (exportar) ----------
  const esc = parsePgn(buildPgn({ tags: [['Event', 'Ele disse "oi" \\ fim\nsegunda linha'], ['Result', '1/2-1/2']], sans: ['e4', 'e5'], result: '1/2-1/2' }))[0];
  check('exportar: aspas, barra invertida e quebra de linha nos valores das tags não quebram o PGN', esc.tags.Event === 'Ele disse "oi" \\ fim segunda linha' && esc.sans.join(' ') === 'e4 e5' && esc.result === '1/2-1/2', esc.tags);
  const preto = parsePgn(buildPgn({ tags: [['Result', '*']], sans: ['e5', 'Nf3'], result: '*', startFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1' }))[0];
  check('exportar: partida que começa com as pretas numera "1... e5" e lê de volta', preto.sans.join(' ') === 'e5 Nf3', preto);
  check('exportar: o texto termina com o resultado e uma quebra de linha', /\n1\. e4 e5 1-0\n$/.test(buildPgn({ tags: [['Result', '1-0']], sans: ['e4', 'e5'], result: '1-0' })));

  // ---------- ida e volta: partidas aleatórias do próprio motor ----------
  let seed = 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const cobertura = { promocao: 0, roque: 0, enPassant: 0, desambiguado: 0, captura: 0, mate: 0 };
  let partidas = 0, lancesTotal = 0, divergencias = 0, exemplo = null, divExport = 0, exemploExport = null;
  for (let g = 0; g < 150; g++) {
    let fen = START, legal = core.legal(fen).moves;
    const ucis = [], sans = [];
    for (let k = 0; k < 300 && legal.length; k++) {
      // viés: capturas e promoções saem mais, para exercitar promoção, en passant e desambiguação
      const prefer = legal.filter((m) => m.length === 5 || toSan(fen, m, legal, 0).includes('x'));
      const pool = prefer.length && rnd() < 0.7 ? prefer : legal;
      const uci = pool[Math.floor(rnd() * pool.length)];
      const info = core.step(fen, uci);
      const san = info.san;
      if (/=/.test(san)) cobertura.promocao++;
      if (/^O-O/.test(san)) cobertura.roque++;
      if (/^[a-h]x[a-h][1-8]/.test(san) && fen.split(' ')[3] === san.slice(2, 4)) cobertura.enPassant++;
      if (/^[KQRBN][a-h1-8]x?[a-h][1-8]/.test(san)) cobertura.desambiguado++;
      if (/x/.test(san)) cobertura.captura++;
      ucis.push(uci); sans.push(san);
      fen = info.fen; legal = info.legal;
      if (info.status === 2) cobertura.mate++;
    }
    const texto = `[Event "aleatória ${g}"]\n\n` + sans.map((s, i) => (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + s + ' {[%clk 0:01:00]}').join(' ') + ' *\n';
    const [back] = parsePgn(texto);
    const r = await replayGame({ fen: START, sans: back.sans, legalFn, stepFn });
    partidas++; lancesTotal += sans.length;
    if (r.error || r.plies.map((p) => p.uci).join(' ') !== ucis.join(' ')) { divergencias++; exemplo = exemplo || { g, erro: r.error, n: sans.length }; }
    // o PGN que o app exporta, lido de volta pelo mesmo leitor, dá os mesmos lances, com linhas de até 80 colunas
    const out = buildPgn({ tags: [['Event', `aleatória ${g}`], ['Result', '*']], sans, result: '*' });
    const [back2] = parsePgn(out);
    const r2 = await replayGame({ fen: START, sans: back2.sans, legalFn, stepFn });
    if (r2.error || r2.plies.map((p) => p.uci).join(' ') !== ucis.join(' ') || out.split('\n').some((l) => l.length > 80)) { divExport++; exemploExport = exemploExport || { g, erro: r2.error, n: sans.length }; }
  }
  console.log(`      (ida e volta: ${partidas} partidas, ${lancesTotal} lances; cobertura: ${JSON.stringify(cobertura)})`);
  check('ida e volta: SAN escrito pelo app, lido de volta, dá exatamente os mesmos lances em todas as partidas', divergencias === 0, exemplo);
  check('exportar: o PGN escrito pelo app (buildPgn), lido de volta, dá os mesmos lances nas mesmas partidas, sem linha acima de 80 colunas', divExport === 0, exemploExport);
  check('a ida e volta cobriu promoção, roque, en passant, desambiguação, captura e mate', Object.values(cobertura).every((v) => v > 0), cobertura);
  finish();
})();
