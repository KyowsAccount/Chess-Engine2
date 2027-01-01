// Testes dos níveis: escolha do lance (pura, com sorteio fixo), nível personalizado e o adaptador UCI de medição.
const { spawn } = require('node:child_process');
const path = require('node:path');
const { loadCore, check, finish } = require('./helpers.cjs');
const { LEVELS, customConfig, eloText, pickMove, chooseEngineMove } = require('../src/levels.js');

const cp = (v) => ({ type: 'cp', value: v });
const line = (v, uci) => ({ score: cp(v), pv: [uci, 'x'] });
const lines = [line(100, 'e2e4'), line(60, 'd2d4'), line(-300, 'a2a3')];

// ---------- parte pura ----------
check('sem margem: o melhor lance', pickMove(lines, { margin: 0 }) === 'e2e4');
check('com margem 50: sorteia só entre os lances a até 50 cp do melhor (rng baixo)', pickMove(lines, { margin: 50 }, () => 0) === 'e2e4');
check('com margem 50: sorteia só entre os lances a até 50 cp do melhor (rng alto)', pickMove(lines, { margin: 50 }, () => 0.99) === 'd2d4');
check('com margem 50 nunca escolhe o lance 400 cp pior', [0, 0.3, 0.6, 0.99].every((r) => pickMove(lines, { margin: 50 }, () => r) !== 'a2a3'));
check('com margem 500 o lance péssimo entra no sorteio', pickMove(lines, { margin: 500 }, () => 0.99) === 'a2a3');
check('estilo pior: o lance de menor nota', pickMove(lines, { estilo: 'pior' }) === 'a2a3');

check('Elo medido aparece com a margem', eloText({ elo: { valor: 1450, margem: 90 } }) === 'Elo ≈ 1450 ±90');
check('abaixo do menor Elo do Stockfish: sem número', eloText({ elo: { abaixo: 1320 } }) === 'abaixo de 1320');
check('personalizado: Elo não medido; nível sem medida: nada', eloText(customConfig('melhor')) === 'Elo não medido' && eloText({}) === '');
const proprios = Object.entries(LEVELS).filter(([, l]) => l.motor !== 'stockfish'), doSf = Object.entries(LEVELS).filter(([, l]) => l.motor === 'stockfish');
check('todo nível do Mapinguari tem Elo registrado (medido, estimado ou "abaixo de")', proprios.every(([, l]) => l.elo && (l.elo.abaixo || (l.elo.valor && l.elo.margem))), proprios.filter(([, l]) => !l.elo).map(([k]) => k));
check('nível do Stockfish: grupo, sem livro, tempo por lance, UCI_Elo no limite do Stockfish e Elo com margem (o ilimitado não tem número)',
  doSf.length >= 5 && doSf.every(([, l]) => l.grupo === 'stockfish' && l.book === false && l.movetime > 0 && (l.uciElo ? l.uciElo >= 1320 && l.uciElo <= 3190 && l.elo.valor && l.elo.margem : !l.elo)), doSf.map(([k]) => k));
check('nível do Stockfish compensa o lite (UCI_Elo do alvo + 95), menos o teto de 3190', doSf.filter(([, l]) => l.uciElo && l.uciElo < 3190).every(([, l]) => l.uciElo === l.elo.valor + 95), doSf.map(([k, l]) => [k, l.uciElo, l.elo && l.elo.valor]));
check('Elo estimado aparece marcado', eloText({ elo: { valor: 500, margem: 190, estimado: true } }) === 'Elo ≈ 500 ±190 (estimado)');
check('12 níveis próprios estimados com a G3, sem aviso de versão anterior',
  proprios.length === 12 && proprios.every(([, l]) => l.elo.estimado && !l.elo.anterior && l.elo.margem > 0 && !/versão anterior/.test(eloText(l))));
check('os dois primeiros são mais acessíveis e preservam o Iniciante I',
  proprios.slice(0, 3).map(([k]) => k).join(',') === 'passos,aprendiz,ini1' &&
  LEVELS.passos.elo.valor < LEVELS.aprendiz.elo.valor && LEVELS.aprendiz.elo.valor < LEVELS.ini1.elo.valor &&
  LEVELS.passos.erro === 0.74 && LEVELS.aprendiz.erro === 0.60 && LEVELS.ini1.erro === 0.46);
check('em todo nível abaixo do Casual a base de busca é a do Casual', proprios.slice(0, 8).every(([, l]) =>
  ['depth', 'multipv', 'margin', 'bookPlies'].every(k => l[k] === LEVELS.casual[k])));

const legal = ['e2e4', 'd2d4', 'a2a3', 'h2h3'];
const spy = () => { const calls = []; return { calls, analyze: async (...a) => { calls.push(a); return lines; } }; };
(async () => {
  for (const cfg of [LEVELS.passos, LEVELS.aprendiz]) {
    const teste = async (xs, l = legal) => chooseEngineMove({ fen: '8/8/8/8/8/8/8/8 w - - 0 1', cfg,
      legal: l, bookMoves: ['e2e4'], rng: () => xs.shift(), analyze: () => { throw new Error('não deveria buscar'); } });
    check(cfg.nome + ' respeita o lance único', await teste([], ['h2h3']) === 'h2h3');
    check(cfg.nome + ' sorteia antes de consultar o livro', await teste([cfg.erro - 1e-7, 0.99]) === 'h2h3');
    check(cfg.nome + ' no limiar já usa o livro', await teste([cfg.erro, 0]) === 'e2e4');
  }
  let s = spy();
  const inicio = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', lance7 = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 7';
  let m = await chooseEngineMove({ fen: inicio, cfg: { ...LEVELS.casual }, analyze: s.analyze, legal, bookMoves: ['h2h3'], rng: () => 0 });
  check('nível com livro: joga o lance do livro e nem chama a busca', m === 'h2h3' && s.calls.length === 0);
  s = spy();
  m = await chooseEngineMove({ fen: inicio, cfg: { ...LEVELS.casual }, analyze: s.analyze, legal, bookMoves: ['e2e5'], rng: () => 0 });
  check('lance do livro que não é legal aqui (en passant de outra ordem) é ignorado', m !== 'e2e5' && s.calls.length === 1, m);
  s = spy();
  m = await chooseEngineMove({ fen: lance7, cfg: { ...LEVELS.casual }, analyze: s.analyze, legal, bookMoves: ['h2h3'], rng: () => 0 });
  check('Casual larga o livro depois do 6º lance', s.calls.length === 1, m);
  s = spy();
  m = await chooseEngineMove({ fen: lance7, cfg: { ...LEVELS.maximo }, analyze: s.analyze, legal, bookMoves: ['h2h3'], rng: () => 0 });
  check('Máximo segue o livro até o fim', m === 'h2h3' && s.calls.length === 0, m);
  s = spy();
  m = await chooseEngineMove({ fen: inicio, cfg: customConfig('melhor', 5), analyze: s.analyze, legal, bookMoves: ['h2h3'], rng: () => 0 });
  check('personalizado nunca usa o livro e busca na profundidade pedida', m === 'e2e4' && s.calls.length === 1 && s.calls[0][1] === 5 && s.calls[0][3] === 1, s.calls);
  s = spy();
  m = await chooseEngineMove({ fen: inicio, cfg: customConfig('pior', 3), analyze: s.analyze, legal, bookMoves: ['h2h3'] });
  check('pior: pede a nota de TODOS os lances legais e joga o último', m === 'a2a3' && s.calls[0][3] === legal.length, s.calls);
  s = spy();
  m = await chooseEngineMove({ fen: 'f', cfg: customConfig('aleatorio'), analyze: s.analyze, legal, rng: () => 0.75 });
  check('aleatório: lance legal ao acaso, sem busca', m === 'h2h3' && s.calls.length === 0);
  s = spy();
  m = await chooseEngineMove({ fen: 'f', cfg: { depth: 2, multipv: 1, erro: 1 }, analyze: s.analyze, legal, rng: () => 0.25 });
  check('erro 1: sempre um lance legal ao acaso, sem buscar', m === 'd2d4' && s.calls.length === 0, m);
  s = spy();
  m = await chooseEngineMove({ fen: 'f', cfg: { depth: 2, multipv: 1, erro: 0.5 }, analyze: s.analyze, legal, rng: () => 0.9 });
  check('erro 0,5 e sorteio 0,9: não errou desta vez, busca e joga o melhor', m === 'e2e4' && s.calls.length === 1, m);
  s = spy();
  m = await chooseEngineMove({ fen: 'f', cfg: { depth: 2, multipv: 1, erro: 0.5 }, analyze: s.analyze, legal, rng: () => 0.1 });
  check('erro 0,5 e sorteio 0,1: errou, lance legal ao acaso, sem buscar', legal.includes(m) && s.calls.length === 0, m);
  s = spy();
  const chamadas = [];
  m = await chooseEngineMove({ fen: 'F', cfg: LEVELS.sf2200, analyze: s.analyze, legal, bookMoves: ['h2h3'], stockfishMove: async (f, c) => { chamadas.push([f, c.uciElo, c.movetime]); return 'd2d4'; } });
  check('nível do Stockfish: pede o lance ao Stockfish (com o Elo e o tempo do nível), sem livro e sem buscar', m === 'd2d4' && s.calls.length === 0 && JSON.stringify(chamadas) === '[["F",2295,500]]', chamadas);
  check('nível do Stockfish sem Stockfish disponível: sem lance', (await chooseEngineMove({ fen: 'f', cfg: LEVELS.sf2200, analyze: s.analyze, legal })) === null);
  check('sem lances legais não há lance', (await chooseEngineMove({ fen: 'f', cfg: LEVELS.medio, analyze: s.analyze, legal: [] })) === null);
  check('personalizado limita a profundidade (1 a 10)', customConfig('melhor', 99).depth === 10 && customConfig('melhor', 0).depth === 6 && customConfig('pior').depth === 3 && customConfig('pior', 9).depth === 5);
  let erro = null; try { customConfig('maluco'); } catch (e) { erro = e.message; }
  check('estilo desconhecido é recusado', !!erro, erro);

  // ---------- com o motor de verdade ----------
  const core = loadCore();
  const KIWI = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
  const legalK = core.legal(KIWI).moves;
  const analyze = async (f, d, t, n) => core.analyze(f, d, t, n);
  for (const d of [3, 4, 5]) {
    const t0 = performance.now();
    const pior = await chooseEngineMove({ fen: KIWI, cfg: customConfig('pior', d), analyze, legal: legalK });
    const ms = Math.round(performance.now() - t0);
    console.log(`      (pior, profundidade ${d}, ${legalK.length} lances legais: ${ms} ms)`);
    if (d === 3) {
      const todas = core.analyze(KIWI, 3, 0, legalK.length);
      check('pior no Kiwipete: é legal, e é o lance de menor nota da busca', legalK.includes(pior) && pior === todas[todas.length - 1].pv[0], pior);
      check('pior no Kiwipete: a busca devolveu uma linha por lance legal', todas.length === legalK.length, todas.length);
      const melhor = await chooseEngineMove({ fen: KIWI, cfg: customConfig('melhor', 3), analyze, legal: legalK });
      check('melhor e pior no Kiwipete são lances diferentes', melhor !== pior, [melhor, pior]);
    }
    if (d === 3) check('pior (profundidade 3) responde em menos de 3 s no WebAssembly', ms < 3000, ms);
  }

  // ---------- adaptador UCI ----------
  const adapter = path.join(__dirname, 'levels_uci.cjs');
  const ask = (script) => new Promise((resolve) => {
    const p = spawn(process.execPath, ['--no-warnings', adapter]); let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.on('close', () => resolve(out));
    p.stdin.write(script); p.stdin.end();
  });
  const FORA_DO_LIVRO = 'position fen rnbqkbnr/pppp1ppp/8/4p3/8/5N2/PPPPPPPP/RNBQKB1R w KQkq - 0 2 moves h2h3 a7a6\ngo\n';
  const moveOf = (out) => (out.match(/bestmove (\S+)/) || [])[1];
  const o1 = await ask(`uci\nsetoption name Level value ini1\nsetoption name Seed value 11\n${FORA_DO_LIVRO}`);
  const o2 = await ask(`uci\nsetoption name Level value ini1\nsetoption name Seed value 11\n${FORA_DO_LIVRO}`);
  const fen = core.step(core.step('rnbqkbnr/pppp1ppp/8/4p3/8/5N2/PPPPPPPP/RNBQKB1R w KQkq - 0 2', 'h2h3').fen, 'a7a6').fen;
  check('adaptador anuncia as opções Level e Seed', /option name Level type combo/.test(o1) && /option name Seed/.test(o1) && /uciok/.test(o1));
  check('adaptador joga um lance legal', core.legal(fen).moves.includes(moveOf(o1)), o1);
  check('mesma semente, mesmo lance (reprodutível)', moveOf(o1) === moveOf(o2), [moveOf(o1), moveOf(o2)]);
  const o3 = await ask('uci\nposition fen 7k/5Q2/6K1/8/8/8/8/8 b - - 0 1\ngo\n');
  check('sem lance legal (afogado): bestmove 0000', moveOf(o3) === '0000', o3);
  finish();
})();
