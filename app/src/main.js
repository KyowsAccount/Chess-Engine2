// Interface do jogo. As regras vêm do motor (WebAssembly, em workers); aqui só há tela e fluxo.
'use strict';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const LABEL_DEPTH = 12;  // base fixa dos rótulos; com a posição parada, deepen.js passa disso (até 18)
const PIECE_NAMES = { P: 'peão', N: 'cavalo', B: 'bispo', R: 'torre', Q: 'dama', K: 'rei' };
const $ = (id) => document.getElementById(id);
// Texto que vem de fora (nomes de jogadores do Lichess, do Chess.com ou de um PGN) nunca entra no HTML sem passar por aqui.
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const b64 = $('wasm-b64').textContent.trim();
const rules = new EngineClient(b64);
const analysis = new EngineClient(b64);
// Stockfish 19 lite (só no site; no xadrez.html baixado o `ready` dá false e nada aparece). Dois Workers separados:
// um analisa (sem limite) e outro joga os níveis do Stockfish (com UCI_Elo), para a força limitada não vazar para os rótulos.
const sfAnalysis = new StockfishClient();
const SF_LABEL_DEPTH = 12;  // base fixa dos rótulos, como o LABEL_DEPTH
const BOOK = makeBook(BOOK_DATA);

const S = {
  gid: 0, human: 'w', level: 'int2', lastLevel: 'int2', orientation: 'w',   // lastLevel: o último nível jogado (o diálogo abre com ele marcado, mesmo depois de uma análise ou de motor contra motor)
  fens: [START_FEN], plies: [], view: 0, legalList: [], legalByFrom: new Map(),
  selected: null, drag: null, thinking: false, over: null, animate: false,
  evalWhite: 0.5, evalText: '', opening: '', endAt: 0,
  mode: 'jogo', engines: {}, custom: null, paused: false, speed: 1000,  // modo 'jogo' (você contra o motor) ou 'motores'; engines[cor] = nível de cada lado
  sf: null, analyzer: 'mapinguari', analyzerChosen: false,   // analyzerChosen: a pessoa mexeu no seletor (aí o app não troca para o Stockfish sozinho)
  draw: { arrows: [], marks: [], preview: null }, showBest: true,   // draw: o que a pessoa desenhou com o botão direito; showBest: setas do melhor lance na revisão
  game: null,                                                    // modo 'analise': o resumo da partida carregada (nomes, fonte, resultado…)                                      // sf: o Stockfish do site (null carregando, true pronto, false não há); analyzer: quem avalia ('mapinguari', 'stockfish' ou 'ambos')
};
let cursor = '';  // a casa com o foco do teclado
// Um nível do Stockfish salvo não vale ao abrir a página: o Stockfish ainda está carregando.
try { const saved = JSON.parse(localStorage.getItem('xadrez') || '{}'); if (LEVELS[saved.level] && LEVELS[saved.level].motor !== 'stockfish') S.level = S.lastLevel = saved.level; } catch (e) { /* abrindo por arquivo: sem localStorage */ }
sfAnalysis.ready.then((ok) => {
  S.sf = ok; $('analysis-row').hidden = !ok;
  if ($('dlg').open) {
    const aba = $('newform').elements.grupo.value;
    drawLevels(new FormData($('newform')).get('level'), $('eve-w').value, $('eve-b').value);
    $('newform').elements.grupo.value = aba; syncDialog();
  }  // aberto enquanto carregava
});

const turnOf = (fen) => fen.split(' ')[1];
const curFen = () => S.fens[S.plies.length];
const live = () => S.view === S.plies.length;
const levelCfg = (id) => (id === 'custom' ? S.custom : LEVELS[id]);
const engineName = (c) => `${S.engines[c].motor === 'stockfish' ? 'Stockfish' : 'Mapinguari'} ${S.engines[c].nome}`;
const humansTurn = () => !S.over && !S.thinking && live() && (S.mode === 'livre' || turnOf(curFen()) === S.human);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- selos ----------
// Cada rótulo tem um ícone próprio (ver pieces.svg); a cor sozinha não basta para distingui-los.
const GLYPH = { livro: 'book', brilhante: 'l-brilhante', otimo: 'l-otimo', melhor: 'star', excelente: 'l-excelente', bom: 'check',
  imprecisao: 'l-imprecisao', chanceperdida: 'l-chanceperdida', erro: 'l-erro', capivarada: 'capy' };
function badge(id, extra = '') {
  if (!id) return '';
  const l = LABELS[id];
  return `<span class="badge b-${id} ${extra}" style="--c:${l.cor}" title="${l.nome}"><svg><use href="#${GLYPH[id]}"/></svg></span>`;
}
$('legend').innerHTML = Object.entries(LABELS).map(([id, l]) => {
  const what = { livro: 'lance de abertura conhecido', brilhante: 'o melhor lance, com um sacrifício que nenhum outro lance iguala',
    otimo: 'o melhor lance, e era o único bom', melhor: 'o melhor lance do motor, ou um equivalente',
    excelente: 'quase o melhor lance', bom: 'perde pouco', imprecisao: 'perde um pouco de vantagem',
    chanceperdida: 'o adversário errou e você devolveu parte da vantagem', erro: 'perde bastante',
    capivarada: 'joga fora a partida' }[id];
  return `<li>${badge(id)}<span><b>${l.nome}</b>: ${what}</span></li>`;
}).join('');

// ---------- regras e fim de partida ----------
function setLegal(list) {
  S.legalList = list;
  S.legalByFrom = new Map();
  for (const uci of list) {
    const from = uci.slice(0, 2);
    if (!S.legalByFrom.has(from)) S.legalByFrom.set(from, []);
    S.legalByFrom.get(from).push({ to: uci.slice(2, 4), uci });
  }
}

function endOf(ply) {
  if (ply.status === 2) return { winner: ply.white ? 'w' : 'b', text: 'Xeque-mate' };
  if (ply.status === 3) return { winner: null, text: 'Empate por afogamento' };
  const rep = (f) => f.split(' ').slice(0, 4).join(' ');  // com o en passant: a posição em que ele é possível é outra
  const key = rep(ply.fenAfter);
  if (S.fens.filter((f) => rep(f) === key).length >= 3) return { winner: null, text: 'Empate por repetição' };
  if (+ply.fenAfter.split(' ')[4] >= 100) return { winner: null, text: 'Empate pela regra dos 50 lances' };
  if (insufficientMaterial(ply.fenAfter)) return { winner: null, text: 'Empate por falta de material' };
  return null;
}

// ---------- análise e rótulos (em segundo plano) ----------
const cache = new Map();  // chave: "analisador|fen"; trocar o analisador nunca mistura as notas dos dois motores
const primaryAnalyzer = () => (S.sf && S.analyzer !== 'mapinguari' ? 'stockfish' : 'mapinguari');
function analyzeCached(fen, qual = primaryAnalyzer()) {
  const key = `${qual}|${fen}`;
  if (!cache.has(key)) {
    const p = qual === 'stockfish' ? sfAnalysis.analyze(fen, SF_LABEL_DEPTH, 0, 2) : analysis.analyze(fen, LABEL_DEPTH, 0, 2, 0);
    cache.set(key, p);
    // Resultado vazio (o motor caiu ou foi reiniciado) não fica guardado: a próxima chamada tenta de novo.
    const drop = () => { if (cache.get(key) === p) cache.delete(key); };
    p.then((lines) => { if (!lines) drop(); }, drop);
  }
  return cache.get(key);
}
// Análise mais funda, só para confirmar um Brilhante (raro): com teto de tempo, para não travar a fila dos lances.
const CONFIRM_EXTRA = 4, CONFIRM_MS = 4000;
async function analyzeConfirm(fen, qual) {
  // Sem Worker a busca rodaria na própria página e travaria a tela: devolve a análise base, que não confirma nada.
  const inline = qual !== 'stockfish' && !analysis.worker;
  const lines = await (inline ? analyzeCached(fen, qual) : qual === 'stockfish' ? sfAnalysis.analyze(fen, SF_LABEL_DEPTH + CONFIRM_EXTRA, CONFIRM_MS, 2)
    : analysis.analyze(fen, LABEL_DEPTH + CONFIRM_EXTRA, CONFIRM_MS, 2, 0));
  if (!lines) throw new Error('cancelado');
  return lines;
}
const restartAnalysis = () => { cache.clear(); analysis.restart(); if (S.sf) sfAnalysis.restart(); closePlayers(); };

// ---------- quem joga ----------
// Um motor por cor, separado do que rotula (`analysis`): o lance não atrasa o rótulo, o rótulo não atrasa o lance, e no
// motor contra motor um lado pensa enquanto o outro busca.
const players = {};
const playerOf = (color) => players[color] || (players[color] = S.engines[color].motor === 'stockfish' ? new StockfishClient() : new EngineClient(b64));
function closePlayers() { for (const c in players) { players[c].close(); delete players[c]; } }

// Pensar na vez do adversário, só nos níveis que jogam por tempo e sem limite de força (Forte, Máximo e Stockfish sem
// limite): o motor parado busca a posição do outro em fatias curtas, guarda o que achar na tabela e, na sua vez, começa
// dali. Nos outros níveis não: uma tabela cheia mudaria a força medida.
const PONDER = { slice: 250, budget: 12000 };  // ms; a fatia é o máximo que o lance espera por ela
const ponders = (cfg) => !!cfg.movetime && !cfg.uciElo;
let ponderRun = 0, ponderingVsEngine = 0;  // contra outro motor não há descanso: o aprofundamento espera
async function ponder() {
  const run = ++ponderRun, gid = S.gid, ply = S.plies.length, fen = curFen(), color = turnOf(fen) === 'w' ? 'b' : 'w', cfg = S.engines[color];
  const goingOn = () => run === ponderRun && gid === S.gid && ply === S.plies.length && !S.over && !S.paused && !document.hidden;
  if (!cfg || !ponders(cfg) || !goingOn()) return;
  const engine = playerOf(color), sf = cfg.motor === 'stockfish', vsEngine = !!S.engines[turnOf(fen)];
  if (!engine.worker) return;  // sem Worker o motor rodaria na própria página e travaria a tela
  const history = historyFrom(S.fens, S.plies.map((p) => p.uci));
  if (vsEngine) ponderingVsEngine++;
  try {
    for (let spent = 0; spent < PONDER.budget && goingOn();) {
      const t0 = performance.now();
      const lines = await (sf ? engine.analyze(fen, 0, PONDER.slice, 1, history) : engine.analyze(fen, cfg.depth, PONDER.slice, 1, 0, history, true));
      if (!lines) return;
      spent += performance.now() - t0;
      if (!vsEngine) await wait(PONDER.slice);  // contra você, meio núcleo basta
    }
  } catch (e) { console.warn('pensar na vez do adversário:', e); }
  finally { if (vsEngine) ponderingVsEngine--; }
}

// ---------- aprofundamento enquanto a posição não muda (deepen.js) ----------
// Só alimenta a tela e os rótulos. O motor que joga não usa nada disto, então a força dos níveis não muda.
const deepLines = new Map();  // "analisador|fen" -> linhas mais fundas que as da análise base
let deepMapinguari = null, deepStockfish = null, labeling = 0;  // Workers próprios, criados no primeiro degrau
let deepFails = 0;
const DEEP_TRIES = 3, DEEP_DEADLINE = 10000;  // Workers que não subiram antes de desistir; ms até dar um Worker por travado

async function deepAnalyze(p, depth, movetime) {
  const sf = p.qual === 'stockfish';
  // sem Worker o motor rodaria na própria página e travaria a tela: não aprofunda
  if ((!sf && !analysis.worker) || deepFails >= DEEP_TRIES) return null;
  const engine = sf ? (deepStockfish = deepStockfish || new StockfishClient()) : (deepMapinguari = deepMapinguari || new EngineClient(b64));
  await engine.ready.catch(() => {});
  if (!engine.worker) {  // não subiu: descarta, para a próxima posição criar outro (um fechado de propósito não conta)
    if (engine === deepStockfish) { deepStockfish = null; deepFails++; }
    if (engine === deepMapinguari) { deepMapinguari = null; deepFails++; }
    return null;
  }
  const stuck = setTimeout(() => engine.restart(), DEEP_DEADLINE);  // travado sem dar erro: troca por um novo
  try {
    return await (sf ? engine.analyze(p.fen, depth, movetime, 2, p.history) : engine.analyze(p.fen, depth, movetime, 2, 0, p.history, true));
  } finally { clearTimeout(stuck); }
}

// Trocou quem analisa: o Worker fundo do outro não serve mais, libera a memória.
function releaseDeep(before) {
  if (primaryAnalyzer() === before) return;
  const idle = before === 'stockfish' ? deepStockfish : deepMapinguari;
  if (before === 'stockfish') deepStockfish = null; else deepMapinguari = null;
  if (idle) idle.close();
}

const deepener = makeDeepener({
  analyze: deepAnalyze,
  hidden: () => document.hidden,
  // Só aprofunda com o resto parado: os rótulos e o pensar contra outro motor já ocupam núcleos.
  // Com o motor da partida buscando, só entra junto em máquina com 4 núcleos ou mais.
  busy: () => analysis.busy || labeling > 0 || ponderingVsEngine > 0 || (S.thinking && (navigator.hardwareConcurrency || 2) < 4),
  found: (p, lines) => { deepLines.set(p.key, lines); updateEval(true); },
});
document.addEventListener('visibilitychange', () => { deepener.wake(); if (!document.hidden) ponder(); });
const adapter = { material: (f) => rules.material(f), step: (f, m) => rules.step(f, m), legal: async (f) => ((await rules.legal(f)) || {}).moves || null };

// A chance das brancas depois do lance, para a serra. A análise quase sempre já está no cache (o rótulo a pede).
async function winAfter(ply, qual) {
  if (ply.status === 2) return ply.white ? 1 : 0;
  if (ply.status === 3) return 0.5;
  const lines = await analyzeCached(ply.fenAfter, qual);
  if (!lines || !lines.length) return ply.win;
  const sc = lines[0].score;
  return winChance({ type: sc.type, value: sc.value * (turnOf(ply.fenAfter) === 'w' ? 1 : -1) });
}

async function labelLater(ply, gid, again = true) {
  const qual = primaryAnalyzer();  // se a pessoa trocar o analisador no meio, este resultado fica velho e é descartado
  // Lance que está entre os melhores da análise funda é julgado por ela; os outros, pela análise base.
  const deep = deepLines.get(`${qual}|${ply.fenBefore}`);
  ply.deeper = deep && deep.some((l) => l.pv[0] === ply.uci) ? deep : null;
  labeling++;
  try {
    const i = S.plies.indexOf(ply);
    const r = await labelPly({
      analyze: async (fen) => { const lines = await analyzeCached(fen, qual); if (!lines) throw new Error('cancelado'); return lines; },
      engine: adapter, fenBefore: ply.fenBefore, fenAfter: ply.fenAfter, uci: ply.uci, moverIsWhite: ply.white,
      legalCount: ply.legalCount, inBook: ply.inBook, afterStatus: ply.status,
      prev: i > 0 ? S.plies[i - 1] : null, opening: BOOK.name(ply.fenAfter), deeper: ply.deeper, confirm: (fen) => analyzeConfirm(fen, qual),
    });
    if (gid !== S.gid || qual !== primaryAnalyzer()) return;
    ply.win = await winAfter(ply, qual);
    if (gid !== S.gid || qual !== primaryAnalyzer()) return;
    ply.label = r.id || 'nenhum'; ply.loss = r.loss; ply.best = r.best; ply.reason = r.reason;
    render();
  } catch (e) {
    // Cancelado por nova partida ou desfazer: some da fila. Na mesma partida, foi o motor que caiu: tenta mais uma vez.
    if (again && gid === S.gid && qual === primaryAnalyzer()) labelLater(ply, gid, false);
  } finally { labeling--; }
}

async function updateEval(deeperOnly = false) {
  const gid = S.gid, idx = S.view, fen = S.fens[idx], qual = primaryAnalyzer();
  const ply = idx > 0 ? S.plies[idx - 1] : null;
  if (!deeperOnly) renderPv(fen, null);  // degrau novo da mesma posição: a linha é trocada sem piscar
  const key = `${qual}|${fen}`, over = (ply && ply.status >= 2) || (S.over && idx === S.plies.length);  // partida acabada: nada a aprofundar
  deepener.look(over ? null : { key, qual, fen, depth: deepLines.has(key) ? deepLines.get(key)[0].depth : 0, history: historyFrom(S.fens, S.plies.slice(0, idx).map((p) => p.uci)) });
  if (ply && ply.status === 2) return setEval(ply.white ? 1 : 0, ply.white ? '1-0' : '0-1');
  if (ply && ply.status === 3) return setEval(0.5, '½');
  const waited = deepLines.has(key) ? null : await analyzeCached(fen, qual);
  const lines = deepLines.get(key) || waited;  // o aprofundamento pode ter chegado durante a espera
  if (!lines || !lines.length || gid !== S.gid || idx !== S.view || qual !== primaryAnalyzer()) return;
  const sign = turnOf(fen) === 'w' ? 1 : -1;
  const evalText = (sc) => (sc.type === 'mate' ? `M${Math.abs(sc.value)}` : ((sc.value * sign) / 100 >= 0 ? '+' : '') + ((sc.value * sign) / 100).toFixed(1));
  const sc = lines[0].score;
  const win = winChance({ type: sc.type, value: sc.value * sign });
  setEval(win, evalText(sc), lines[0].depth);
  if (reviewing() || S.mode === 'motores') renderPv(fen, lines[0].pv);
  if (S.sf && S.analyzer === 'ambos') {  // a barra e os rótulos seguem o Stockfish; o número do Mapinguari vem ao lado
    const other = await analyzeCached(fen, 'mapinguari');
    if (other && other.length && gid === S.gid && idx === S.view && qual === primaryAnalyzer() && (deepLines.get(key) || lines) === lines) setEval(win, `Stockfish ${evalText(sc)} · Mapinguari ${evalText(other[0].score)}`, lines[0].depth);
  }
}
function setEval(win, text, depth = 0) { S.evalWhite = win; S.evalText = text; S.evalDepth = depth; renderEval(); }

let pvToken = 0;
async function renderPv(fen, pv) {
  const token = ++pvToken, parts = [];
  let at = fen, number = +fen.split(' ')[5];
  for (const uci of (pv || []).slice(0, 6)) {
    const info = await rules.step(at, uci);
    if (!info || token !== pvToken) break;
    const white = turnOf(at) === 'w';
    parts.push((white ? `${number}. ` : parts.length ? '' : `${number}... `) + info.san);
    if (!white) number++;
    at = info.fen;
  }
  if (token === pvToken) $('pv').innerHTML = parts.length ? `<b>Linha do motor:</b> ${parts.join(' ')}` : '';
}

// ---------- jogadas ----------
async function applyMove(uci) {
  const gid = S.gid, fenBefore = curFen(), wasLive = live();
  const info = await rules.step(fenBefore, uci);
  if (gid !== S.gid || !info || curFen() !== fenBefore) return false;  // o mesmo lance pedido duas vezes
  const ply = {
    uci, san: info.san, white: turnOf(fenBefore) === 'w', fenBefore, fenAfter: info.fen, status: info.status,
    legalCount: S.legalList.length, inBook: BOOK.isTheory(fenBefore, uci), label: null, loss: null,
  };
  S.plies.push(ply); S.fens.push(info.fen); clearDraw();
  $('announce').textContent = `${ply.white ? 'Brancas' : 'Pretas'}: ${info.san}`;
  if (wasLive || S.mode !== 'motores') S.view = S.plies.length;
  S.selected = null; S.animate = true;
  setLegal(info.legal);
  S.over = endOf(ply); S.endAt = performance.now();
  const name = BOOK.name(info.fen); if (name) S.opening = name;
  render(); labelLater(ply, gid); updateEval(); ponder();
  toc(info.san.includes('x'));
  if (S.over && S.over.winner) setTimeout(thud, 750);
  return true;
}

async function humanMove(uci) {
  S.selected = null;
  if (await applyMove(uci)) engineTurn();
}

async function engineTurn() {
  const gid = S.gid, cfg = S.engines[turnOf(curFen())];
  if (S.over || !cfg || S.thinking) return;                       // sem motor na vez (é a vez de quem joga) ou já pensando
  if (S.mode === 'motores' && (S.paused || !live())) return;      // pausada, ou revendo um lance antigo
  S.thinking = true; S.stuck = false; render();
  const t0 = performance.now(), fen = curFen(), color = turnOf(fen);
  const choose = () => chooseEngineMove({
    fen, cfg, legal: S.legalList, bookMoves: BOOK.replies(fen),
    history: historyFrom(S.fens, S.plies.map((p) => p.uci)),
    analyze: (f, d, t, n, h) => playerOf(color).analyze(f, d, t, n, 1, h, ponders(cfg) ? 2 : false),
    stockfishMove: (f, c, h) => playerOf(color).play(f, c, h),
  }).catch((e) => { console.warn('motor:', e); return null; });
  let uci = await choose();
  if (!uci && gid === S.gid) uci = await choose();  // o motor pode ter caído e recomeçado
  if (gid !== S.gid) return;
  if (!uci) {  // sem lance: sai de "pensando", para dar para desfazer, continuar ou começar outra partida
    S.thinking = false; S.stuck = true;
    if (S.mode === 'motores') S.paused = true;
    render(); return;
  }
  await wait(Math.max(0, (S.mode === 'motores' ? S.speed : 420) - (performance.now() - t0)));
  if (gid !== S.gid) return;
  S.thinking = false;
  await applyMove(uci);
  if (S.mode === 'motores') engineTurn();                         // motor contra motor: segue até o fim, a menos que pause
}

// opts: { mode: 'motores', w, b, speed } para motor contra motor; { mode: 'livre' } para explorar aberturas movendo os
// dois lados; sem opts, você joga contra o motor do nível `level`.
async function newGame(color, level, opts = {}) {
  stopPlay();
  const gid = ++S.gid; S.mode = opts.mode || 'jogo'; S.paused = false; S.game = null;
  if (S.mode === 'motores') {
    S.level = null; S.human = null; S.engines = { w: opts.w, b: opts.b }; S.speed = opts.speed || 1000; S.orientation = 'w';
  } else if (S.mode === 'livre') {
    S.level = null; S.human = null; S.engines = {}; S.orientation = 'w';
  } else {
    S.level = S.lastLevel = level;
    S.human = color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : color;
    S.engines = { [S.human === 'w' ? 'b' : 'w']: levelCfg(level) };
    S.orientation = S.human;
  }
  S.fens = [START_FEN]; S.plies = []; S.view = 0; S.selected = null; S.drag = null; clearDraw();
  S.thinking = false; S.stuck = false; S.over = null; S.opening = ''; S.evalWhite = 0.5; S.evalText = '';
  restartAnalysis(); deepLines.clear(); deepener.look(null);
  $('promo').hidden = true;
  if (LEVELS[level]) try { localStorage.setItem('xadrez', JSON.stringify({ level })); } catch (e) { /* sem localStorage */ }
  const info = await rules.legal(START_FEN);
  if (gid !== S.gid) return;  // outra partida foi pedida enquanto o motor respondia
  setLegal(info.moves);
  render(); updateEval(); ponder();
  if (S.mode === 'motores' || turnOf(START_FEN) !== S.human) engineTurn();  // no modo livre não há motor: não faz nada
}

async function undo() {
  if (!S.plies.length || (S.mode !== 'jogo' && S.mode !== 'livre')) return;
  stopPlay();
  const gid = ++S.gid; S.thinking = false; S.stuck = false; S.over = null; S.selected = null; clearDraw();
  $('promo').hidden = true;
  do { S.plies.pop(); S.fens.pop(); } while (S.mode === 'jogo' && S.plies.length && turnOf(curFen()) !== S.human);
  S.view = S.plies.length;
  // As análises prontas continuam valendo (dependem só da posição): só é reiniciado quem está no meio de uma busca.
  if (analysis.busy) analysis.restart();
  if (S.sf && sfAnalysis.onLine) sfAnalysis.restart();
  closePlayers();
  const info = await rules.legal(curFen());
  if (gid !== S.gid) return;  // outro desfazer ou uma partida nova chegou primeiro
  setLegal(info.moves);
  S.opening = ''; for (const f of S.fens) { const n = BOOK.name(f); if (n) S.opening = n; }
  for (const ply of S.plies) if (!ply.label) labelLater(ply, gid);
  render(); updateEval(); ponder();
  if (S.mode === 'jogo' && turnOf(curFen()) !== S.human) engineTurn();
}

// ---------- desenho ----------
function pieceSvg(ch, extra = '', style = '') {
  const white = ch === ch.toUpperCase();
  return `<svg class="piece ${white ? 'w' : 'b'} ${extra}" style="${style}" viewBox="0 0 100 100" aria-hidden="true"><use href="#${ch.toUpperCase()}"/></svg>`;
}
const endBadge = (glyph, cor, titulo) => `<span class="badge badge-board badge-end" style="--c:${cor}" title="${titulo}"><svg><use href="#${glyph}"/></svg></span>`;

// Fim de partida: o rei mated tomba; no empate os dois reis se inclinam um para o outro. A animação dura FX_MS
// e, como o tabuleiro é redesenhado quando chegam os rótulos, ela continua de onde estava (atraso negativo) em vez de recomeçar.
const FX_MS = 1500;
function endEffects(flip) {
  if (!S.over || S.view !== S.plies.length) return null;
  const age = performance.now() - S.endAt, p = parseFen(S.fens[S.view]);
  const col = (ch) => { const i = p.board.indexOf(ch); return i < 0 ? 0 : (flip ? 7 - (i % 8) : i % 8); };
  const live = age < FX_MS, delay = `animation-delay:${(0.3 - age / 1000).toFixed(3)}s`;
  if (S.over.winner) {
    const loser = S.over.winner === 'w' ? 'k' : 'K';
    return { [loser]: { cls: 'mated' + (live ? ' anim' : ''), style: `--fall:${col(loser) >= 4 ? -84 : 84}deg;${delay}`, badge: endBadge('l-mate', '#d6453d', 'Xeque-mate') } };
  }
  const leftIsWhite = col('K') <= col('k');
  const tilt = (ch) => ((ch === 'K') === leftIsWhite ? 9 : -9);
  const one = (ch) => ({ cls: 'tilt' + (live ? ' anim' : ''), style: `--tilt:${tilt(ch)}deg;${delay}`, badge: endBadge('l-empate', '#6d8fc7', 'Empate') });
  return { K: one('K'), k: one('k') };
}
function thud() {
  const wrap = document.querySelector('.board-wrap');
  wrap.classList.add('thud');
  setTimeout(() => wrap.classList.remove('thud'), 450);
}

// A assinatura do bicho: a pegada na casa de onde a peça saiu, com os dedos apontando para o lado contrário do caminho.
function footprint(from, to, flip) {
  const at = (name) => { const i = sq(name); return flip ? [7 - (i & 7), i >> 3] : [i & 7, 7 - (i >> 3)]; };
  const [x0, y0] = at(from), [x1, y1] = at(to);
  const deg = Math.round((Math.atan2(x0 - x1, y1 - y0) * 180) / Math.PI);
  return `<svg class="pegada" style="transform:rotate(${deg}deg)" aria-hidden="true"><use href="#pegada"/></svg>`;
}

function renderBoard() {
  if (S.drag && S.drag.moved) return;  // redesenhar agora tiraria a peça da mão; soltar redesenha
  const fen = S.fens[S.view], p = parseFen(fen);
  const flip = S.orientation === 'b';
  const ply = S.view > 0 ? S.plies[S.view - 1] : null;
  const lastFrom = ply && ply.uci.slice(0, 2), lastTo = ply && ply.uci.slice(2, 4);
  const targets = new Map();
  if (S.selected && humansTurn()) for (const m of S.legalByFrom.get(S.selected) || []) targets.set(m.to, true);
  const status = ply ? ply.status : 0;
  const kingSq = status >= 1 && status <= 2 ? p.board.findIndex((c) => c === (turnOf(fen) === 'w' ? 'K' : 'k')) : -1;
  const fx = endEffects(flip) || {};
  const hadFocus = $('board').contains(document.activeElement);
  if (!cursor) cursor = flip ? 'e7' : 'e2';
  let html = '';
  for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
    if (col === 0) html += '<div class="rank" role="row">';
    const f = flip ? 7 - col : col, r = flip ? row : 7 - row, i = r * 8 + f, name = sqName(i), ch = p.board[i];
    const cls = ['sq', (f + r) % 2 === 0 ? 'dark' : 'light'];
    if (name === lastFrom || name === lastTo) cls.push('last');
    if (name === S.selected) cls.push('sel');
    if (targets.has(name)) cls.push('hint', ch ? 'cap' : 'x');
    if (i === kingSq) cls.push('check');
    const color = ch && (ch === ch.toUpperCase() ? 'branc' : 'pret') + (/[rq]/i.test(ch) ? 'a' : 'o');  // a torre e a dama
    const label = (ch ? `${PIECE_NAMES[ch.toUpperCase()]} ${color} em ${name}` : `${name}, vazia`) + (targets.has(name) ? ', destino possível' : '');
    const bd = name === lastTo && ply ? badge(ply.label && ply.label !== 'nenhum' ? ply.label : null, 'badge-board') : '';
    html += `<div class="${cls.join(' ')}" role="gridcell" data-sq="${name}" tabindex="${name === cursor ? 0 : -1}" aria-selected="${name === S.selected}" aria-label="${label}">` +
      (name === lastFrom && !ch ? footprint(lastFrom, lastTo, flip) : '') +
      (col === 0 ? `<span class="co r" data-c="${r + 1}"></span>` : '') + (row === 7 ? `<span class="co f" data-c="${'abcdefgh'[f]}"></span>` : '') +
      (ch ? pieceSvg(ch, fx[ch] ? fx[ch].cls : '', fx[ch] ? fx[ch].style : '') : '') + bd + (ch && fx[ch] ? fx[ch].badge : '') + '</div>';
    if (col === 7) html += '</div>';
  }
  $('board').innerHTML = html;
  if (hadFocus) $('board').querySelector(`[data-sq="${cursor}"]`).focus({ preventScroll: true });
  if (S.animate && ply) {
    S.animate = false;
    const a = $('board').querySelector(`[data-sq="${lastFrom}"]`), b = $('board').querySelector(`[data-sq="${lastTo}"]`);
    const piece = b && b.querySelector('.piece');
    if (a && piece) {
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      piece.animate([{ transform: `translate(${ra.left - rb.left}px,${ra.top - rb.top}px)` }, { transform: 'translate(0,0)' }],
        { duration: 160, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
  }
}

// ---------- setas ----------
// Uma camada SVG sobre o tabuleiro (viewBox 8x8, uma unidade por casa). Nela ficam as setas e marcas que a pessoa desenha com o
// botão direito (S.draw) e, na revisão, as setas do melhor lance: verde = o que o motor preferia, azul = o lance que foi jogado.
const ARROW_COR = { amarela: '#f0a020', verde: '#1f9d55', azul: '#2f7de1' };
const clearDraw = () => { S.draw = { arrows: [], marks: [], preview: null }; };
const cellXY = (name) => { const i = sq(name), f = i & 7, r = i >> 3, b = S.orientation === 'b'; return [b ? 7 - f : f, b ? r : 7 - r]; };
function arrowSvg(from, to, cor, extra = '') {
  const [fx, fy] = cellXY(from), [tx, ty] = cellXY(to);
  const x1 = fx + 0.5, y1 = fy + 0.5, x2 = tx + 0.5, y2 = ty + 0.5, len = Math.hypot(x2 - x1, y2 - y1);
  if (!len) return '';
  const ux = (x2 - x1) / len, uy = (y2 - y1) / len, hl = 0.34, hw = 0.26;
  const bx = x2 - ux * hl, by = y2 - uy * hl;   // base da ponta
  return `<g class="arrow ${extra}" style="--c:${ARROW_COR[cor]}"><line x1="${x1 + ux * 0.1}" y1="${y1 + uy * 0.1}" x2="${bx}" y2="${by}" stroke-width="0.15" stroke-linecap="round"/>` +
    `<polygon points="${x2},${y2} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}"/></g>`;
}
// Na revisão (partida acabada, análise ou lance antigo), as setas do lance que está na tela: o melhor lance da posição ANTES dele
// (ply.best, do analisador escolhido) e, se for outro, o que foi jogado. Em partida em andamento não aparecem.
const reviewing = () => S.mode === 'analise' || S.mode === 'livre' || !!S.over || !live();
function bestArrows() {
  const ply = S.view > 0 ? S.plies[S.view - 1] : null;
  if (!S.showBest || !reviewing() || !ply || !ply.best) return [];
  const out = [{ from: ply.best.slice(0, 2), to: ply.best.slice(2, 4), cor: 'verde' }];
  if (ply.best !== ply.uci) out.push({ from: ply.uci.slice(0, 2), to: ply.uci.slice(2, 4), cor: 'azul' });
  return out;
}
function renderArrows() {
  const d = S.draw, parts = [];
  $('marks').innerHTML = d.marks.map((n) => { const [x, y] = cellXY(n); return `<rect class="mark" x="${x}" y="${y}" width="1" height="1"/>`; }).join('');
  for (const [a, b] of d.arrows) parts.push(arrowSvg(a, b, 'amarela'));
  if (d.preview) parts.push(arrowSvg(d.preview[0], d.preview[1], 'amarela', 'previa'));
  for (const a of bestArrows()) parts.push(arrowSvg(a.from, a.to, a.cor));
  $('arrows').innerHTML = parts.join('');
}

function renderMoves() {
  if (!S.plies.length) { $('moves').innerHTML = '<li class="empty">Os lances aparecem aqui.</li>'; return; }
  let html = '';
  S.plies.forEach((p, i) => {
    if (i % 2 === 0) html += `<li class="n">${i / 2 + 1}.</li>`;
    if (i === 0 && !p.white) html += '<li></li>';
    const tag = p.label ? badge(p.label !== 'nenhum' ? p.label : null) : '<span class="wait" title="calculando o rótulo"></span>';
    html += `<li><button class="mv ${S.view === i + 1 ? 'on' : ''}" data-i="${i + 1}">${p.san}${tag}</button></li>`;
  });
  $('moves').innerHTML = html;
  // Rola só a lista. scrollIntoView rolava a página junto e, no celular, tirava o tabuleiro da tela a cada lance.
  const list = $('moves'), on = list.querySelector('.on');
  if (on) {
    const item = on.getBoundingClientRect(), box = list.getBoundingClientRect();
    if (item.top < box.top) list.scrollTop -= box.top - item.top;
    else if (item.bottom > box.bottom) list.scrollTop += item.bottom - box.bottom;
  }
}

// A serra: a chance das brancas depois de cada lance (ply.win, preenchido junto com o rótulo). Antes de 16 lances ela cresce
// para a direita; depois se aperta, sempre na largura do tabuleiro.
const PONTOS = ['brilhante', 'otimo', 'chanceperdida', 'erro', 'capivarada'];  // os rótulos que ganham um ponto
const serraSpan = () => Math.max(S.plies.length, 16);
function renderSerra() {
  const n = S.plies.length, span = serraSpan(), x = (i) => +(i * 100 / span).toFixed(2);
  const lidos = S.plies.reduce((k, p, i) => (p.win === undefined ? k : i + 1), 0);  // até onde a análise chegou
  let win = 0.5, area = 'M0 100L0 50', pontos = '';
  S.plies.slice(0, lidos).forEach((p, i) => {
    if (p.win !== undefined) win = p.win;
    const y = +((1 - win) * 100).toFixed(1);
    area += `L${x(i + 1)} ${y}`;
    if (PONTOS.includes(p.label)) pontos += `<i class="ponto" style="left:${x(i + 1)}%;top:${Math.min(92, Math.max(8, y))}%;background:${LABELS[p.label].cor}"></i>`;
  });
  $('serra-noite').setAttribute('d', `M0 0H${x(lidos)}V100H0Z`);
  $('serra-area').setAttribute('d', `${area}L${x(lidos)} 100Z`);
  $('serra-agora').setAttribute('d', n ? `M${x(S.view)} 0V100` : '');
  $('serra-pontos').innerHTML = pontos;
  const p = S.view > 0 ? S.plies[S.view - 1] : null, box = $('serra');
  box.setAttribute('aria-valuemax', n);
  box.setAttribute('aria-valuenow', S.view);
  box.setAttribute('aria-valuetext', p ? `Lance ${S.view} de ${n}: ${p.san}${p.label && p.label !== 'nenhum' ? ', ' + LABELS[p.label].nome : ''}` : 'Posição inicial');
}

// ---------- o olho do bicho ----------
const olhos = document.querySelectorAll('.olho:not(#olho-ficha)');
const semMovimento = matchMedia('(prefers-reduced-motion: reduce)');
// Vira as pupilas para um ponto da tela; sem ponto, voltam ao meio.
function olhar(x, y) {
  for (const o of olhos) {
    const r = o.getBoundingClientRect(), dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2), d = Math.hypot(dx, dy);
    o.querySelector('.pupila').style.transform = d ? `translate(${(dx / d * 14).toFixed(1)}px,${(dy / d * 5).toFixed(1)}px)` : '';
  }
}
function olharUltimoLance() {
  const p = S.view > 0 ? S.plies[S.view - 1] : null;
  const casa = p && $('board').querySelector(`[data-sq="${p.uci.slice(2, 4)}"]`);
  if (!casa) return olhar();
  const r = casa.getBoundingClientRect();
  olhar(r.left + r.width / 2, r.top + r.height / 2);
}
function humor() {
  const p = S.view > 0 ? S.plies[S.view - 1] : null;
  if (S.over && live() && S.mode === 'jogo') return !S.over.winner ? 'empate' : S.over.winner === S.human ? 'caiu' : 'venceu';
  // No motor contra motor rodando, ele segue procurando entre um lance e outro: sair e voltar recomeçaria a animação.
  if (S.thinking || (S.mode === 'motores' && !S.paused && !S.over && live())) return 'pensando';
  if (p && p.label === 'brilhante') return 'surpreso';
  return p && p.status === 1 ? 'alerta' : '';
}
function renderOlho() {
  const h = humor();
  for (const o of olhos) o.dataset.humor = h;
  if (h === 'pensando') olhar(); else olharUltimoLance();  // pensando, ele procura a partir do meio (style.css)
}
// Piscadas em intervalos irregulares: é o que faz o desenho parecer vivo.
(function piscar() {
  setTimeout(() => {
    if (!semMovimento.matches && !document.hidden) for (const o of olhos) {
      o.classList.remove('acorda', 'piscando'); void o.getBoundingClientRect(); o.classList.add('piscando');
    }
    piscar();
  }, 2500 + Math.random() * 5000);
})();
$('board').addEventListener('pointermove', (e) => olhar(e.clientX, e.clientY));
$('board').addEventListener('pointerleave', olharUltimoLance);

function renderEval() {
  const fill = $('evalfill');
  const whiteBottom = S.orientation === 'w';
  fill.style.height = `${S.evalWhite * 100}%`;
  fill.style.top = whiteBottom ? 'auto' : '0'; fill.style.bottom = whiteBottom ? '0' : 'auto';
  const ev = $('who-top').querySelector('.ev'); if (ev) { ev.textContent = S.evalText; ev.dataset.prof = S.evalDepth || ''; }
}

const playerName = (c) => `${S.game[c === 'w' ? 'brancas' : 'pretas'].nome}${S.game[c === 'w' ? 'brancas' : 'pretas'].elo ? ` (${S.game[c === 'w' ? 'brancas' : 'pretas'].elo})` : ''}`;
const analyzerLabel = () => (primaryAnalyzer() === 'stockfish' ? 'Stockfish 19' : 'Mapinguari');

function renderStatus() {
  const eve = S.mode === 'motores', ana = S.mode === 'analise';
  const free = S.mode === 'livre';
  $('levelline').textContent = ana ? `Análise · ${S.game.fonte} · ${S.game.resultado}${S.game.termino ? ` (${S.game.termino.toLowerCase()})` : ''}`
    : free ? 'Explorando aberturas: você move os dois lados'
    : eve ? `Motor contra motor${S.paused && !S.over ? ' · em pausa' : ''}`
    : `Você joga de ${S.human === 'w' ? 'brancas' : 'pretas'} · nível ${levelCfg(S.level).nome}${eloText(levelCfg(S.level)) && !levelCfg(S.level).custom ? ` · ${eloText(levelCfg(S.level))}` : ''}`;
  $('opening').textContent = S.opening;
  const top = S.orientation === 'w' ? 'b' : 'w';
  const who = (c) => free ? '' : ana ? esc(playerName(c)) : eve ? engineName(c) : (c === S.human ? 'Você' : 'Motor');
  const cls = (c) => (S.thinking && turnOf(curFen()) === c ? 'who thinking' : 'who');
  $('who-top').className = cls(top); $('who-bottom').className = cls(top === 'w' ? 'b' : 'w');
  $('who-top').innerHTML = `<span class="dot ${top}"></span><b>${who(top)}</b> <span>${top === 'w' ? 'brancas' : 'pretas'}</span><span class="ev" data-prof="${S.evalDepth || ''}" title="Avaliação (${primaryAnalyzer() === 'stockfish' ? 'Stockfish 19' : 'Mapinguari'}), do ponto de vista das brancas">${S.evalText}</span>`;
  const bottom = top === 'w' ? 'b' : 'w';
  $('who-bottom').innerHTML = `<span class="dot ${bottom}"></span><b>${who(bottom)}</b> <span>${bottom === 'w' ? 'brancas' : 'pretas'}</span>`;

  let text = '';
  if (ana) {
    const done = S.plies.filter((p) => p.label).length, n = S.plies.length;
    text = !n ? (S.game.erro ? esc(S.game.erro) : 'Lendo a partida…')
      : (done < n ? `Analisando o lance ${done + 1} de ${n} (${analyzerLabel()})…` : `Análise pronta (${analyzerLabel()}). Percorra a partida com as setas ou clique num lance.`)
      + (S.game.erro ? ` ${esc(S.game.erro)}` : '') + (location.protocol === 'file:' && done < n ? ' No site, o Stockfish dá uma análise mais forte.' : '');
  } else if (!live()) text = `Revendo o lance ${S.view} de ${S.plies.length}. <button id="btn-live">Voltar à partida</button>`;
  else if (free && !S.over) text = `Vez d${turnOf(curFen()) === 'w' ? 'as brancas' : 'as pretas'}.`;
  else if (S.over) {
    text = S.over.winner ? `${S.over.text}. ${eve || free ? `As ${S.over.winner === 'w' ? 'brancas' : 'pretas'} venceram.` : S.over.winner === S.human ? 'Você venceu.' : 'O motor venceu.'}` : `${S.over.text}.`;
  } else if (S.stuck) text = `O motor não devolveu lance. ${eve ? 'Aperte Continuar para tentar de novo' : 'Desfaça ou comece uma nova partida'}.`;
  else if (eve && S.paused) text = 'Partida em pausa.';
  else if (eve) text = S.thinking ? `${who(turnOf(curFen()))} está pensando…` : `Vez d${turnOf(curFen()) === 'w' ? 'as brancas' : 'as pretas'}.`;
  else if (S.thinking) text = 'O motor está pensando…';
  else {
    const last = S.plies[S.plies.length - 1];
    text = `Sua vez${last && last.status === 1 ? ': você está em xeque' : ''}.`;
  }
  $('status').innerHTML = text;
  const live2 = $('btn-live'); if (live2) live2.onclick = () => { S.view = S.plies.length; render(); updateEval(); };
  $('btn-undo').disabled = !S.plies.length || eve || ana;
  $('btn-pgn').hidden = $('btn-pgn-copy').hidden = !S.plies.length || ana;   // análise já veio de um PGN
  $('btn-pause').hidden = !eve || !!S.over; $('speed-row').hidden = !eve;
  $('btn-pause').textContent = S.paused ? 'Continuar' : 'Pausar';
}

function renderSummary() {
  const box = $('summary');
  if (!S.over && S.mode !== 'analise') { box.hidden = true; return; }
  const side = (white) => {
    const mine = S.plies.filter((p) => p.white === white && p.label && p.label !== 'nenhum');
    const counts = {};
    for (const p of mine) counts[p.label] = (counts[p.label] || 0) + 1;
    const rows = Object.keys(LABELS).filter((id) => counts[id]).map((id) => `<div class="row">${badge(id)}${LABELS[id].nome}<b>${counts[id]}</b></div>`).join('');
    const acc = accuracy(mine.filter((p) => p.label !== 'livro').map((p) => p.loss));
    return { rows, acc };
  };
  const eve = S.mode === 'motores' || S.mode === 'livre', ana = S.mode === 'analise';  // sem "você": brancas e pretas
  const you = side(eve || ana ? true : S.human === 'w'), eng = side(eve || ana ? false : S.human !== 'w');
  const names = ana ? [esc(playerName('w')), esc(playerName('b'))] : eve ? ['Brancas', 'Pretas'] : ['Você', 'Motor'];
  const lower = (t) => (ana ? t : t.toLowerCase());
  const pending = S.plies.some((p) => !p.label);
  box.innerHTML = `<div><h2>${names[0]}</h2>${you.rows || '<div class="row">sem lances rotulados</div>'}</div>
    <div><h2>${names[1]}</h2>${eng.rows || '<div class="row">sem lances rotulados</div>'}</div>
    <div class="acc">Precisão média (sem lances de livro): ${lower(names[0])} ${you.acc === null ? '–' : you.acc + '%'}, ${lower(names[1])} ${eng.acc === null ? '–' : eng.acc + '%'}${pending ? ' · calculando os últimos rótulos…' : ''}</div>`;
  box.hidden = false;
}

// O motivo do rótulo do lance que está sendo visto (o da partida ou o da revisão).
function renderWhy() {
  const box = $('why'), p = S.view > 0 ? S.plies[S.view - 1] : null;
  if (!p) { box.innerHTML = '<p>Clique num lance da lista para ver por que ele recebeu o rótulo.</p>'; return; }
  const named = p.label && p.label !== 'nenhum';
  box.innerHTML = `<div class="why-head">${named ? badge(p.label) : ''}<b>${p.san}</b>${named ? `<span>${LABELS[p.label].nome}</span>` : ''}</div><p></p>`;
  box.querySelector('p').textContent = p.reason || 'Calculando o rótulo…';
  const setas = bestArrows();
  if (setas.length) {
    const nota = document.createElement('p'); nota.className = 'note';
    nota.textContent = setas.length === 2 ? 'No tabuleiro: seta verde = o melhor lance do motor; seta azul = o lance jogado.' : 'No tabuleiro: a seta verde é o lance jogado, que é o melhor do motor.';
    box.appendChild(nota);
  }
}

// Faixa de fim de partida, no centro do tabuleiro: aparece uma vez por final e some sozinha (a animação está no CSS).
function renderEnd() {
  const band = $('endband'), over = S.over && live() ? S.over : null;
  const key = over ? `${S.gid}:${S.plies.length}` : '';
  if (band.dataset.key === key) return;  // já mostrada: não recomeça a animação a cada redesenho
  band.dataset.key = key;
  if (!over) { band.hidden = true; return; }
  const mate = !!over.winner;
  band.className = `endband ${mate ? 'mate' : 'empate'}`;
  band.innerHTML = `<svg class="endicon"><use href="#${mate ? 'l-mate' : 'l-empate'}"/></svg><div><b>${mate ? 'Xeque-mate' : 'Empate'}</b><span>${mate ? `As ${over.winner === 'w' ? 'brancas' : 'pretas'} venceram` : over.text.replace(/^Empate /, '')}</span></div>`;
  band.hidden = false;
}

function renderNav() {
  const n = S.plies.length;
  $('nav-first').disabled = $('nav-prev').disabled = S.view === 0;
  $('nav-next').disabled = $('nav-last').disabled = S.view === n;
  $('nav-play').disabled = n === 0;
}

function render() { renderBoard(); renderArrows(); renderMoves(); renderSerra(); renderEval(); renderStatus(); renderSummary(); renderWhy(); renderNav(); renderEnd(); renderOlho(); renderGente(); if (!reviewing() && S.mode !== 'motores') renderPv('', null); }

// ---------- o que as pessoas jogam (partidas do Lichess) e as armadilhas ----------
// GENTE e ARMADILHAS vêm de gente.js, gerado por tools/lichess/montar.mjs. Só na revisão e no modo livre: numa partida
// contra o motor isso seria cola.
const FAIXAS = ['até 1399', '1400 a 1799', '1800 a 2199', '2200 ou mais'];
let faixa = 1, genteShown = '';
function renderGente() {
  const key = keyOf(S.fens[S.view]), playable = S.mode === 'livre' && humansTurn();
  const data = typeof GENTE !== 'undefined' && reviewing() && GENTE[key];
  $('gente').hidden = !data;
  if (!data || genteShown === `${key}|${faixa}|${playable}`) return;  // redesenhar à toa tiraria o foco do teclado
  genteShown = `${key}|${faixa}|${playable}`;
  $('faixas').innerHTML = FAIXAS.map((nome, i) => `<button type="button" data-faixa="${i}" aria-pressed="${i === faixa}">${nome}</button>`).join('');
  const rows = data.map(([uci, san, n]) => ({ uci, san, w: n[faixa * 3], d: n[faixa * 3 + 1], b: n[faixa * 3 + 2] }))
    .map((r) => ({ ...r, jogos: r.w + r.d + r.b })).filter((r) => r.jogos).sort((a, b) => b.jogos - a.jogos);
  const total = rows.reduce((s, r) => s + r.jogos, 0);
  if (!total) { $('gente-corpo').innerHTML = '<p class="note">Poucas partidas nesta faixa para esta posição.</p>'; return; }
  const pct = (n, of) => Math.round((100 * n) / of);
  const traps = (ARMADILHAS[key] || []).filter((t) => rows.some((r) => r.uci === t.u));
  const body = rows.filter((r) => r.uci).slice(0, 6).map((r) => {
    const trap = traps.some((t) => t.u === r.uci);
    const name = playable ? `<button type="button" data-uci="${r.uci}">${r.san}</button>` : r.san;
    const score = `brancas ${pct(r.w, r.jogos)}%, empates ${pct(r.d, r.jogos)}%, pretas ${pct(r.b, r.jogos)}%`;
    return `<tr><td class="san">${name}${trap ? '<span class="selo-armadilha">armadilha</span>' : ''}</td><td>${pct(r.jogos, total)}%</td>` +
      `<td><div class="placar" role="img" aria-label="${score}" title="${score}"><i class="pw" style="width:${(100 * r.w) / r.jogos}%"></i><i class="pd" style="width:${(100 * r.d) / r.jogos}%"></i><i class="pb" style="width:${(100 * r.b) / r.jogos}%"></i></div></td></tr>`;
  }).join('');
  const why = traps.map((t) => {
    const r = rows.find((x) => x.uci === t.u);
    const cost = t.mate ? 'leva mate' : `perde o equivalente a ${(t.perda / 100).toFixed(1).replace('.', ',')} peões`;
    return `<p class="armadilha"><b>${r.san}</b>: ${pct(r.jogos, total)}% jogam isso aqui e o lance ${cost}. O castigo é <b>${t.linha[1] || t.linha[0]}</b> (${t.linha.join(' ')}).</p>`;
  }).join('');
  $('gente-corpo').innerHTML = `<table><thead><tr><th scope="col">Lance</th><th scope="col">Quantos jogam</th><th scope="col">Quem ganhou</th></tr></thead><tbody>${body}</tbody></table>${why}<p class="fonte">${GENTE_FONTE}</p>`;
}
$('faixas').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  faixa = +b.dataset.faixa; renderGente(); $('faixas').querySelector(`[data-faixa="${faixa}"]`).focus();
});
$('gente-corpo').addEventListener('click', (e) => { const b = e.target.closest('button[data-uci]'); if (b) humanMove(b.dataset.uci); });

// ---------- entrada: clicar, arrastar, teclado ----------
function tryMove(from, to) {
  const moves = (S.legalByFrom.get(from) || []).filter((m) => m.to === to);
  if (!moves.length) { S.selected = null; render(); return; }
  if (moves.length > 1) { showPromo(moves); return; }
  humanMove(moves[0].uci);
}

function showPromo(moves) {
  const box = $('promo');
  box.innerHTML = `<p>Promover para</p><div class="opts">${['q', 'r', 'b', 'n'].map((k) => {
    const m = moves.find((x) => x.uci[4] === k);
    return `<button data-uci="${m.uci}" aria-label="${PIECE_NAMES[k.toUpperCase()]}">${pieceSvg(turnOf(curFen()) === 'w' ? k.toUpperCase() : k)}</button>`;
  }).join('')}</div><button id="promo-cancel" style="justify-self:center">Cancelar</button>`;
  box.hidden = false;
  box.querySelector('button').focus();
  box.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    box.hidden = true;
    if (b.dataset.uci) humanMove(b.dataset.uci); else { S.selected = null; render(); }
  };
}

// Botão direito: arrastar de uma casa a outra desenha uma seta, clicar numa casa a marca em vermelho; repetir apaga. Só com mouse.
let rightFrom = null;
const squareAt = (e) => { const t = document.elementFromPoint(e.clientX, e.clientY), el = t && t.closest && t.closest('#board .sq'); return el ? el.dataset.sq : null; };
$('board').addEventListener('contextmenu', (e) => e.preventDefault());
$('board').addEventListener('pointerdown', (e) => {
  if (e.button !== 2) return;
  const el = e.target.closest('.sq'); if (el) rightFrom = el.dataset.sq;
});
window.addEventListener('pointermove', (e) => {
  if (!rightFrom) return;
  const to = squareAt(e);
  S.draw.preview = to && to !== rightFrom ? [rightFrom, to] : null; renderArrows();
});
window.addEventListener('pointerup', (e) => {
  if (e.button !== 2 || !rightFrom) return;
  const from = rightFrom, to = squareAt(e); rightFrom = null; S.draw.preview = null;
  const d = S.draw;
  if (to === from) { const i = d.marks.indexOf(from); if (i >= 0) d.marks.splice(i, 1); else d.marks.push(from); }
  else if (to) { const i = d.arrows.findIndex(([a, b]) => a === from && b === to); if (i >= 0) d.arrows.splice(i, 1); else d.arrows.push([from, to]); }
  renderArrows();
});
window.addEventListener('pointercancel', () => {
  if (rightFrom) { rightFrom = null; S.draw.preview = null; renderArrows(); }
  if (S.drag) { S.drag = null; renderBoard(); }  // o sistema tomou o toque: a peça volta
});
$('show-best').onchange = () => { S.showBest = $('show-best').checked; renderArrows(); renderWhy(); };

// Escolher uma casa (clique ou Enter): joga se for destino da peça escolhida, senão escolhe a peça. Devolve true se escolheu.
function pickSquare(name) {
  if (!humansTurn()) return false;
  const ch = parseFen(curFen()).board[sq(name)];
  if (S.selected && S.selected !== name && (S.legalByFrom.get(S.selected) || []).some((m) => m.to === name)) { tryMove(S.selected, name); return false; }
  const mine = ch && (ch === ch.toUpperCase()) === (turnOf(curFen()) === 'w');
  S.selected = mine && S.legalByFrom.has(name) ? name : null;
  renderBoard();
  return !!S.selected;
}
$('board').addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;   // o botão direito é das setas
  if (S.draw.arrows.length || S.draw.marks.length) { clearDraw(); renderArrows(); }
  const el = e.target.closest('.sq'); if (!el) return;
  const name = cursor = el.dataset.sq;
  if (pickSquare(name)) S.drag = { from: name, x: e.clientX, y: e.clientY, moved: false, el: $('board').querySelector(`[data-sq="${name}"] .piece`) };
});
// Teclado: as setas andam pelas casas (como se vê na tela), Enter ou espaço escolhe, Esc solta a peça.
$('board').addEventListener('keydown', (e) => {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
  if (step) {
    e.preventDefault(); e.stopPropagation();  // senão a seta também voltaria um lance
    const sign = S.orientation === 'w' ? 1 : -1, i = sq(cursor);
    const file = Math.max(0, Math.min(7, (i & 7) + step[0] * sign)), rank = Math.max(0, Math.min(7, (i >> 3) + step[1] * sign));
    cursor = sqName(rank * 8 + file);
    renderBoard();
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault(); pickSquare(cursor);
  } else if (e.key === 'Escape') { S.selected = null; renderBoard(); }
});
window.addEventListener('pointermove', (e) => {
  const d = S.drag; if (!d || !d.el) return;
  const dx = e.clientX - d.x, dy = e.clientY - d.y;
  if (!d.moved && Math.abs(dx) + Math.abs(dy) > 6) { d.moved = true; d.el.classList.add('dragging'); }
  if (d.moved) d.el.style.transform = `translate(${dx}px,${dy}px) scale(1.06)`;
});
window.addEventListener('pointerup', (e) => {
  const d = S.drag; S.drag = null;
  if (!d || !d.moved) return;
  d.el.style.visibility = 'hidden';
  const target = document.elementFromPoint(e.clientX, e.clientY);
  const t = target && target.closest && target.closest('.sq');
  if (t && t.dataset.sq !== d.from) tryMove(d.from, t.dataset.sq); else renderBoard();
});

function go(i) {
  S.view = Math.max(0, Math.min(S.plies.length, i)); S.selected = null; clearDraw();
  render(); updateEval();
}
// Reprodução automática da partida: um lance a cada 0,9 s, até o último. Qualquer navegação manual para.
let player = null;
function setPlayIcon() {
  const label = player ? 'Pausar' : 'Reproduzir partida';
  $('nav-play').innerHTML = `<svg><use href="#i-${player ? 'pause' : 'play'}"/></svg>`;
  $('nav-play').setAttribute('aria-label', label); $('nav-play').title = label;
}
function stopPlay() { if (player) { clearInterval(player); player = null; setPlayIcon(); } }
function togglePlay() {
  if (player) return stopPlay();
  if (!S.plies.length) return;
  if (S.mode === 'motores' && !S.over) S.paused = true;  // rever a partida pausa o motor contra motor
  if (live()) go(0);  // no último lance, recomeça do início
  player = setInterval(() => { go(S.view + 1); if (live()) stopPlay(); }, 900);
  setPlayIcon();
}
function navigate(i) { stopPlay(); if (S.mode === 'motores' && !S.over) S.paused = true; go(i); }

$('moves').addEventListener('click', (e) => { const b = e.target.closest('.mv'); if (b) navigate(+b.dataset.i); });
$('serra').addEventListener('click', (e) => {
  const r = $('serra').getBoundingClientRect();
  if (S.plies.length) navigate(Math.max(0, Math.min(S.plies.length, Math.round((e.clientX - r.left) / r.width * serraSpan()))));
});
$('nav-first').onclick = () => navigate(0);
$('nav-prev').onclick = () => navigate(S.view - 1);
$('nav-next').onclick = () => navigate(S.view + 1);
$('nav-last').onclick = () => navigate(S.plies.length);
$('nav-play').onclick = togglePlay;
window.addEventListener('keydown', (e) => {
  if ($('dlg').open || $('dlg-import').open || $('dlg-prefs').open || /input|textarea|select/i.test(e.target.tagName)) return;
  if (e.key === 'ArrowLeft') { navigate(S.view - 1); e.preventDefault(); }
  else if (e.key === 'ArrowRight') { navigate(S.view + 1); e.preventDefault(); }
  else if (e.key === 'Home') { navigate(0); e.preventDefault(); }
  else if (e.key === 'End') { navigate(S.plies.length); e.preventDefault(); }
});

$('btn-flip').onclick = () => { S.orientation = S.orientation === 'w' ? 'b' : 'w'; render(); };
$('btn-undo').onclick = undo;
// Nível por chave: um nível pronto (id) ou um estilo do personalizado ("p:melhor", "p:pior", "p:aleatorio").
const cfgFromKey = (k) => LEVELS[k] || customConfig(k.slice(2));
// A ficha do nível escolhido: o olho do bicho abre mais quanto mais forte é o nível.
function drawCard(l) {
  $('ficha').hidden = !l;
  if (!l) return;
  const forca = l.elo ? Math.min(1, Math.max(0, (l.elo.valor - 400) / 2800)) : 1;
  $('ficha').style.setProperty('--forca', forca.toFixed(2));
  $('ficha-nome').textContent = l.nome;
  $('ficha-desc').textContent = l.desc;
  $('ficha-elo').textContent = eloText(l);
}
const lastLevelIn = {};  // o último nível marcado em cada aba
function syncDialog() {
  // Aba de nível: mostra o grupo e, se o nível marcado é de outro, marca o primeiro deste.
  const grupo = $('newform').elements.grupo.value;
  for (const g of $('levels').children) g.hidden = g.dataset.grupo !== grupo;
  let nivel = $('levels').querySelector(`[data-grupo="${grupo}"] input:checked`);
  if (!nivel) {
    nivel = $('levels').querySelector(`[data-grupo="${grupo}"] input[value="${lastLevelIn[grupo]}"]`) || $('levels').querySelector(`[data-grupo="${grupo}"] input`);
    if (nivel) nivel.checked = true;
  }
  if (nivel) lastLevelIn[grupo] = nivel.value;
  drawCard(nivel && LEVELS[nivel.value]);
  $('elo-detalhe').hidden = grupo === 'livre';
  const data = new FormData($('newform')), eve = data.get('mode') === 'motores', free = data.get('mode') === 'livre';
  $('mode-jogo').hidden = eve || free; $('mode-motores').hidden = !eve;
  $('newform').querySelector('[type=submit]').disabled = !eve && !free && !nivel;
  $('custom-box').hidden = eve || free || data.get('level') !== 'custom';
  const estilo = $('custom-style').value, depth = $('custom-depth');
  $('custom-depth-row').hidden = estilo === 'aleatorio';
  depth.max = estilo === 'pior' ? CUSTOM_DEPTH.maxPior : CUSTOM_DEPTH.max;
  if (+depth.value > +depth.max) depth.value = depth.max;
  $('custom-depth-out').textContent = depth.value;
}
// Os níveis aparecem em grupos. O do Stockfish só existe onde o Stockfish carregou (no site); sem ele, a lista diz por quê.
const GROUPS = ['mapinguari', 'stockfish'];
const levelsIn = (g) => Object.entries(LEVELS).filter(([, l]) => (l.grupo || 'mapinguari') === g);
const sfNote = () => (location.protocol === 'file:' ? 'Para jogar contra o Stockfish, abra o site. O arquivo baixado funciona sem internet e não inclui o Stockfish.'
  : S.sf === null ? 'Carregando o Stockfish…' : 'O Stockfish não carregou. Confira a internet e recarregue a página.');
function drawLevels(marcado, eveW, eveB) {
  const radio = (id, nome, elo) => `<label><input type="radio" name="level" value="${id}" ${id === marcado ? 'checked' : ''}><span class="opt nivel">${nome}<span class="elo">${elo}</span></span></label>`;
  $('levels').innerHTML = GROUPS.map((g) => `<div class="grade" data-grupo="${g}">` + (g === 'stockfish' && !S.sf
      ? `<p class="note">${sfNote()}</p>`
      : levelsIn(g).map(([id, l]) => radio(id, l.nome, l.elo ? l.elo.valor : '∞')).join('')) + '</div>').join('')
    + `<div class="grade" data-grupo="livre" hidden>${radio('custom', 'Personalizado', '')}</div>`;
  $('newform').elements.grupo.value = marcado === 'custom' ? 'livre' : LEVELS[marcado].grupo || 'mapinguari';
  const optGroup = ([g, titulo]) => (g === 'stockfish' && !S.sf) || !levelsIn(g).length ? ''
    : `<optgroup label="${titulo}">${levelsIn(g).map(([id, l]) => `<option value="${id}">${l.nome}${eloText(l) ? ' (' + eloText(l) + ')' : ''}</option>`).join('')}</optgroup>`;
  const opts = [['mapinguari', 'Mapinguari'], ['stockfish', 'Stockfish 19 (só no site)']].map(optGroup).join('')
    + `<optgroup label="Estilos">${Object.entries(CUSTOM_STYLES).map(([k, v]) => `<option value="p:${k}">${v}</option>`).join('')}</optgroup>`;
  $('eve-w').innerHTML = opts; $('eve-b').innerHTML = opts; $('eve-w').value = eveW; $('eve-b').value = eveB;
  syncDialog();
}
$('btn-new').onclick = () => {
  $('custom-style').innerHTML = Object.entries(CUSTOM_STYLES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  drawLevels(S.level || S.lastLevel, 'forte', 'medio');
  $('dlg').showModal();
};
$('newform').addEventListener('change', syncDialog);
$('newform').addEventListener('input', syncDialog);
$('dlg-cancel').onclick = () => $('dlg').close();
$('newform').addEventListener('submit', () => {
  const data = new FormData($('newform'));
  if (data.get('mode') === 'livre') { newGame('w', null, { mode: 'livre' }); return; }
  if (data.get('mode') === 'motores') {
    newGame('w', null, { mode: 'motores', w: cfgFromKey(data.get('eve-w')), b: cfgFromKey(data.get('eve-b')), speed: +$('speed').value });
    return;
  }
  const level = data.get('level');
  if (level === 'custom') S.custom = customConfig(data.get('custom-style'), +data.get('custom-depth'));
  newGame(data.get('color'), level);
});

// Motor contra motor: pausar/continuar e velocidade (vale já para o próximo lance).
$('btn-pause').onclick = () => {
  if (S.over) return;
  if (S.paused) { S.paused = false; S.view = S.plies.length; render(); updateEval(); ponder(); engineTurn(); }
  else { S.paused = true; render(); }
};
$('speed').onchange = () => { S.speed = +$('speed').value; };

// Análise por: Mapinguari, Stockfish ou os dois (a barra e os rótulos seguem o Stockfish; o número do Mapinguari vem ao lado).
// Se quem rotula mudou, os lances já jogados são rotulados de novo pelo novo analisador.
$('analysis-by').onchange = () => {
  const before = primaryAnalyzer(), gid = S.gid;
  S.analyzer = $('analysis-by').value; S.analyzerChosen = true;
  releaseDeep(before);
  if (primaryAnalyzer() !== before) for (const ply of S.plies) ply.label = null;
  render(); updateEval();
  if (primaryAnalyzer() !== before) for (const ply of S.plies) labelLater(ply, gid);
};

// ---------- exportar a partida (PGN) ----------
const pad2 = (n) => String(n).padStart(2, '0');
function currentPgn() {
  const eve = S.mode === 'motores', free = S.mode === 'livre', d = new Date();
  const result = S.over ? (S.over.winner === 'w' ? '1-0' : S.over.winner === 'b' ? '0-1' : '1/2-1/2') : '*';
  const name = (c) => (free ? (c === 'w' ? 'Brancas' : 'Pretas') : !eve && c === S.human ? 'Você' : engineName(c));
  const tags = [['Event', free ? 'Exploração de abertura' : eve ? 'Motor contra motor' : 'Partida contra o motor'], ['Site', 'Mapinguari'],
    ['Date', `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`], ['Round', '-'], ['White', name('w')], ['Black', name('b')], ['Result', result]];
  if (S.fens[0] !== START_FEN) tags.push(['SetUp', '1'], ['FEN', S.fens[0]]);
  return buildPgn({ tags, sans: S.plies.map((p) => p.san), result, startFen: S.fens[0] });
}
let pgnTimer = null;
function pgnSay(msg) { $('pgn-msg').textContent = msg; clearTimeout(pgnTimer); pgnTimer = setTimeout(() => { $('pgn-msg').textContent = ''; }, 6000); }
$('btn-pgn').onclick = () => {
  const d = new Date(), a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([currentPgn()], { type: 'application/x-chess-pgn;charset=utf-8' }));
  a.download = `partida-${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}.pgn`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  pgnSay('PGN baixado. Em "Analisar partida", escolha o arquivo ou cole o texto.');
};
$('btn-pgn-copy').onclick = async () => {
  const text = currentPgn();
  try { await navigator.clipboard.writeText(text); pgnSay('PGN copiado. Cole em "Analisar partida".'); return; } catch (e) { /* file:// ou sem permissão: tenta o jeito antigo */ }
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* sem cópia */ }
  ta.remove();
  pgnSay(ok ? 'PGN copiado. Cole em "Analisar partida".' : 'Não deu para copiar aqui. Use "Baixar PGN".');
};

// ---------- analisar uma partida: PGN colado, Lichess ou Chess.com ----------
// Carrega a partida no tabuleiro (sem jogador e sem motor: só revisão), rotula todos os lances em segundo plano e
// mostra o resumo. Quem rotula é o analisador escolhido; no site, o Stockfish é o padrão, a menos que a pessoa já tenha escolhido.
async function loadGame(sum, orientation = 'w') {
  stopPlay();
  S.gid++; const gid = S.gid;
  S.mode = 'analise'; S.level = null; S.human = null; S.engines = {}; S.paused = false; S.game = { ...sum, erro: '' };
  S.orientation = orientation; S.thinking = false; S.selected = null; S.drag = null; S.over = null; S.opening = ''; S.evalWhite = 0.5; S.evalText = '';
  const fen0 = gameSetup({ tags: { FEN: sum.fen || '' } }).fen;
  S.fens = [fen0]; S.plies = []; S.view = 0; clearDraw();
  const before = primaryAnalyzer();
  if (S.sf && !S.analyzerChosen) { S.analyzer = 'stockfish'; $('analysis-by').value = 'stockfish'; }
  releaseDeep(before);
  restartAnalysis(); deepLines.clear(); deepener.look(null);
  $('promo').hidden = true;
  setLegal([]); render();
  const r = await replayGame({ fen: fen0, sans: sum.sans, legalFn: (f) => rules.legal(f), stepFn: (f, m) => rules.step(f, m) });
  if (gid !== S.gid) return;
  for (const ply of r.plies) {
    Object.assign(ply, { inBook: BOOK.isTheory(ply.fenBefore, ply.uci), label: null, loss: null });
    S.plies.push(ply); S.fens.push(ply.fenAfter);
    const name = BOOK.name(ply.fenAfter); if (name) S.opening = name;
  }
  if (r.badStart) S.fens = [START_FEN];  // o Stockfish não aguenta uma posição inválida
  if (r.error) S.game.erro = `Parei porque ${r.error.text}.`;
  else if (!r.plies.length) S.game.erro = 'Essa partida não tem lances.';
  const last = S.plies[S.plies.length - 1];
  S.over = last ? endOf(last) : null; S.endAt = performance.now();   // só mate e empates de regra: abandono e tempo não tombam o rei
  render(); updateEval();
  for (const ply of S.plies) labelLater(ply, gid);
}

let importList = [], importUser = '', importToken = 0;
const importMsg = (text, bad = true) => { $('import-msg').textContent = text; $('import-msg').className = 'note' + (bad && text ? ' error' : ''); };
function syncImport() {
  const src = new FormData($('importform')).get('src');
  $('src-pgn').hidden = src !== 'pgn'; $('src-user').hidden = src === 'pgn';
  $('import-go').textContent = src === 'pgn' ? 'Analisar' : 'Buscar partidas';
  $('user-note').textContent = `Os pedidos saem direto do seu navegador para o ${src === 'lichess' ? 'Lichess (lichess.org)' : 'Chess.com (api.chess.com)'}. Nada passa por nós. Só entram partidas de xadrez padrão.`;
  importToken++; importUser = ''; $('import-go').disabled = false; importMsg(''); $('game-list').innerHTML = ''; importList = [];
}
function showGameList(list) {
  importList = list;
  const who = (j) => `${esc(j.nome)}${j.elo ? ` (${j.elo})` : ''}`;
  $('game-list').innerHTML = list.map((g, i) => `<button type="button" class="game" data-i="${i}"><b>${who(g.brancas)} × ${who(g.pretas)}</b><small>${esc(g.resultado)}${g.termino ? ` · ${esc(g.termino)}` : ''}${g.controle ? ` · ${esc(g.controle)}` : ''}${g.ritmo ? ` ${esc(g.ritmo)}` : ''}${g.quando ? ` · ${new Date(g.quando).toLocaleDateString('pt-BR')}` : ''} · ${Math.ceil(g.sans.length / 2)} lances${g.abertura ? ` · ${esc(g.abertura)}` : ''}</small></button>`).join('');
}
function analyzePgn() {
  importUser = '';   // partida de PGN não tem "usuário buscado": o tabuleiro não vira por causa de uma busca anterior
  if (!$('pgn-text').value.trim()) return importMsg('Cole o PGN da partida (ou escolha um arquivo).');
  const games = parsePgn($('pgn-text').value);
  const usable = games.filter((g) => g.sans.length && !gameSetup(g).error);
  if (!usable.length) {
    const why = games.map((g) => gameSetup(g).error).find(Boolean);
    return importMsg(why ? `Não dá para analisar essa partida: ${why}.` : 'Não achei nenhum lance nesse texto. Confira se é um PGN.');
  }
  const list = usable.map((g) => summaryFromPgn(g, 'PGN'));
  if (list.length === 1) { $('dlg-import').close(); loadGame(list[0]); return; }
  importMsg(`${list.length} partidas no texto${games.length > list.length ? ` (${games.length - list.length} ignorada(s): variante ou sem lances)` : ''}. Escolha uma:`, false);
  showGameList(list);
}
async function fetchUserGames(src) {
  const name = $('user-name').value, token = ++importToken;
  importMsg('Buscando…', false); $('import-go').disabled = true; $('game-list').innerHTML = '';
  try {
    const r = await (src === 'lichess' ? fetchLichess : fetchChesscom)(name, { count: 20 });
    if (token !== importToken) return;
    importUser = name.trim().toLowerCase();
    if (!r.games.length) importMsg(`Só achei partidas de variantes (${r.ignoradas}), que o app ainda não analisa.`);
    else { importMsg(`As ${r.games.length} partidas mais recentes${r.ignoradas ? ` (${r.ignoradas} de variantes ficaram de fora)` : ''}. Escolha uma:`, false); showGameList(r.games); }
  } catch (e) {
    if (token === importToken) importMsg(e instanceof ImportError ? e.message : `Não deu certo: ${e.message}`);
  } finally { if (token === importToken) $('import-go').disabled = false; }
}
$('btn-import').onclick = () => { syncImport(); $('dlg-import').showModal(); };
$('importform').addEventListener('change', (e) => { if (e.target.name === 'src') syncImport(); });
$('importform').addEventListener('submit', (e) => {
  e.preventDefault();
  const src = new FormData($('importform')).get('src');
  if (src === 'pgn') analyzePgn(); else fetchUserGames(src);
});
$('pgn-file').onchange = async () => {
  const f = $('pgn-file').files[0];
  if (!f) return;
  if (f.size > 5e6) return importMsg('Arquivo grande demais (o limite é 5 MB).');
  $('pgn-text').value = await f.text(); importMsg(`Arquivo "${f.name}" carregado. Clique em Analisar.`, false);
};
$('game-list').addEventListener('click', (e) => {
  const b = e.target.closest('.game'); if (!b) return;
  const g = importList[+b.dataset.i];
  $('dlg-import').close();
  loadGame(g, importUser && g.pretas.nome.toLowerCase() === importUser ? 'b' : 'w');   // a partida do usuário buscado fica por baixo
});
$('import-cancel').onclick = () => $('dlg-import').close();
$('dlg-import').addEventListener('close', () => { importToken++; });

// ---------- preferências de aparência ----------
// Guardadas no aparelho. A marca do último lance é só CSS (data-marca no tabuleiro); o tema é gravado em tema.js.
const MARK_KEY = 'mapinguari-marca';
$('board').dataset.marca = 'pegada';
try { if (localStorage.getItem(MARK_KEY) === 'casas') $('board').dataset.marca = 'casas'; } catch (e) { /* sem localStorage */ }
// Cor do tabuleiro, coordenadas e destinos são só CSS (data-* no tabuleiro); o som é uma batida gerada na hora.
const BOARD_PREFS = { tabuleiro: 'mata', coords: 'sim', dicas: 'sim', som: 'nao' };
for (const [nome, padrao] of Object.entries(BOARD_PREFS)) {
  $('board').dataset[nome] = padrao;
  try { $('board').dataset[nome] = localStorage.getItem(`mapinguari-${nome}`) || padrao; } catch (e) { /* sem localStorage */ }
}
let audio = null;
// O Safari só libera o som dentro de um toque: o contexto é criado ou retomado no próprio toque, antes de o lance sair.
function wakeAudio() {
  if ($('board').dataset.som !== 'sim') return;
  audio ||= new AudioContext();
  if (audio.state === 'suspended') audio.resume();
}
for (const type of ['pointerup', 'keydown']) window.addEventListener(type, wakeAudio, true);
function toc(captura) {
  if ($('board').dataset.som !== 'sim') return;
  wakeAudio();
  const t = audio.currentTime, osc = audio.createOscillator(), gain = audio.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(captura ? 160 : 240, t);
  osc.frequency.exponentialRampToValueAtTime(70, t + 0.08);
  gain.gain.setValueAtTime(captura ? 0.4 : 0.25, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  osc.connect(gain).connect(audio.destination);
  osc.start(t); osc.stop(t + 0.13);
}
$('btn-prefs').onclick = () => {
  const f = $('prefsform');
  f.elements.marca.value = $('board').dataset.marca;
  f.elements.tabuleiro.value = $('board').dataset.tabuleiro;
  for (const nome of ['coords', 'dicas', 'som']) f.elements[nome].checked = $('board').dataset[nome] === 'sim';
  f.elements.tema.value = document.documentElement.dataset.theme || 'auto';
  $('dlg-prefs').showModal();
};
$('prefsform').onchange = (e) => {
  const { name, value, checked } = e.target;
  if (name in BOARD_PREFS) {
    $('board').dataset[name] = name === 'tabuleiro' ? value : checked ? 'sim' : 'nao';
    try { localStorage.setItem(`mapinguari-${name}`, $('board').dataset[name]); } catch (err) { /* idem */ }
    if (name === 'som') toc(false);
    return;
  }
  if (name !== 'marca') return;
  $('board').dataset.marca = e.target.value;
  try { localStorage.setItem(MARK_KEY, e.target.value); } catch (err) { /* idem */ }
};

if (location.protocol.startsWith('http')) $('site-nav').hidden = false;  // o arquivo baixado não tem as outras páginas
newGame('w', S.level);
// Navegador sem as instruções vetoriais do WebAssembly não carrega o motor: dizer isso em vez de deixar o tabuleiro mudo.
rules.ready.catch(() => { $('status').textContent = 'O motor não carregou neste navegador. Atualize-o: precisa de Safari 16.4, Chrome 91, Firefox 89 ou mais novo.'; });
