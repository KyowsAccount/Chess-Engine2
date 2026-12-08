// Interface do jogo. As regras vêm do motor (WebAssembly, em workers); aqui só há tela e fluxo.
'use strict';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const LABEL_DEPTH = 6;  // fixo, para o mesmo lance ter o mesmo rótulo em qualquer máquina
const LEVELS = {
  iniciante: { nome: 'Iniciante', desc: 'Joga rápido e comete erros', depth: 2, multipv: 5, margin: 250 },
  casual: { nome: 'Casual', desc: 'Vê as ameaças simples', depth: 3, multipv: 3, margin: 90 },
  medio: { nome: 'Intermediário', desc: 'Joga com cuidado', depth: 5, multipv: 1 },
  forte: { nome: 'Forte', desc: 'Pensa cerca de 1 segundo por lance', depth: 14, movetime: 900, multipv: 1 },
  maximo: { nome: 'Máximo', desc: 'Pensa até 3 segundos por lance', depth: 20, movetime: 2800, multipv: 1 },
};
const PIECE_NAMES = { P: 'peão', N: 'cavalo', B: 'bispo', R: 'torre', Q: 'dama', K: 'rei' };
const $ = (id) => document.getElementById(id);

const b64 = $('wasm-b64').textContent.trim();
const rules = new EngineClient(b64);
const analysis = new EngineClient(b64);
let BOOK = { next: {}, names: {}, errors: [] };
rules.buildBook(BOOK_LINES, START_FEN).then((b) => { BOOK = b; render(); });

const S = {
  gid: 0, human: 'w', level: 'medio', orientation: 'w',
  fens: [START_FEN], plies: [], view: 0, legalList: [], legalByFrom: new Map(),
  selected: null, drag: null, thinking: false, over: null, animate: false,
  evalWhite: 0.5, evalText: '', opening: '', endAt: 0,
};
try { const saved = JSON.parse(localStorage.getItem('xadrez') || '{}'); if (LEVELS[saved.level]) S.level = saved.level; } catch (e) { /* abrindo por arquivo: sem localStorage */ }

const turnOf = (fen) => fen.split(' ')[1];
const curFen = () => S.fens[S.plies.length];
const live = () => S.view === S.plies.length;
const humansTurn = () => !S.over && !S.thinking && live() && turnOf(curFen()) === S.human;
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
  const what = { livro: 'lance de abertura conhecido', brilhante: 'quase o melhor lance, com um sacrifício que compensa',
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
  const key = keyOf(ply.fenAfter);
  if (S.fens.filter((f) => keyOf(f) === key).length >= 3) return { winner: null, text: 'Empate por repetição' };
  if (+ply.fenAfter.split(' ')[4] >= 100) return { winner: null, text: 'Empate pela regra dos 50 lances' };
  if (insufficientMaterial(ply.fenAfter)) return { winner: null, text: 'Empate por falta de material' };
  return null;
}

// ---------- análise e rótulos (em segundo plano) ----------
const cache = new Map();
function analyzeCached(fen) {
  if (!cache.has(fen)) cache.set(fen, analysis.analyze(fen, LABEL_DEPTH, 0, 2, 0));
  return cache.get(fen);
}
const adapter = { material: (f) => rules.material(f), step: (f, m) => rules.step(f, m) };

async function labelLater(ply, gid) {
  try {
    const i = S.plies.indexOf(ply);
    const r = await labelPly({
      analyze: async (fen) => { const lines = await analyzeCached(fen); if (!lines) throw new Error('cancelado'); return lines; },
      engine: adapter, fenBefore: ply.fenBefore, fenAfter: ply.fenAfter, uci: ply.uci, moverIsWhite: ply.white,
      legalCount: ply.legalCount, inBook: ply.inBook, afterStatus: ply.status,
      prev: i > 0 ? S.plies[i - 1] : null, opening: BOOK.names[keyOf(ply.fenAfter)] || '',
    });
    if (gid !== S.gid) return;
    ply.label = r.id || 'nenhum'; ply.loss = r.loss; ply.best = r.best; ply.reason = r.reason;
    render();
  } catch (e) { /* cancelado por nova partida ou desfazer: some da fila */ }
}

async function updateEval() {
  const gid = S.gid, idx = S.view, fen = S.fens[idx];
  const ply = idx > 0 ? S.plies[idx - 1] : null;
  if (ply && ply.status === 2) return setEval(ply.white ? 1 : 0, ply.white ? '1-0' : '0-1');
  if (ply && ply.status === 3) return setEval(0.5, '½');
  const lines = await analyzeCached(fen);
  if (!lines || !lines.length || gid !== S.gid || idx !== S.view) return;
  const sign = turnOf(fen) === 'w' ? 1 : -1;
  const sc = lines[0].score;
  const win = winChance({ type: sc.type, value: sc.value * sign });
  const text = sc.type === 'mate' ? `M${Math.abs(sc.value)}` : ((sc.value * sign) / 100 >= 0 ? '+' : '') + ((sc.value * sign) / 100).toFixed(1);
  setEval(win, text);
}
function setEval(win, text) { S.evalWhite = win; S.evalText = text; renderEval(); }

// ---------- jogadas ----------
async function applyMove(uci) {
  const gid = S.gid, fenBefore = curFen();
  const info = await rules.step(fenBefore, uci);
  if (gid !== S.gid || !info) return false;
  const ply = {
    uci, san: info.san, white: turnOf(fenBefore) === 'w', fenBefore, fenAfter: info.fen, status: info.status,
    legalCount: S.legalList.length, inBook: keyOf(info.fen) in BOOK.names, label: null, loss: null,
  };
  S.plies.push(ply); S.fens.push(info.fen);
  S.view = S.plies.length; S.selected = null; S.animate = true;
  setLegal(info.legal);
  S.over = endOf(ply); S.endAt = performance.now();
  const name = BOOK.names[keyOf(info.fen)]; if (name) S.opening = name;
  render(); labelLater(ply, gid); updateEval();
  if (S.over && S.over.winner) setTimeout(thud, 750);
  return true;
}

async function humanMove(uci) {
  S.selected = null;
  if (await applyMove(uci)) engineTurn();
}

function pickMove(lines, lv) {
  if (!lv.margin) return lines[0].pv[0];
  const top = scoreCp(lines[0].score);
  const ok = lines.filter((l) => scoreCp(l.score) >= top - lv.margin);
  return ok[Math.floor(Math.random() * ok.length)].pv[0];
}

async function engineTurn() {
  const gid = S.gid;
  if (S.over || turnOf(curFen()) === S.human) return;
  S.thinking = true; render();
  const t0 = performance.now(), fen = curFen(), lv = LEVELS[S.level];
  let uci = null;
  const book = BOOK.next[keyOf(fen)];
  if (book && book.length) uci = book[Math.floor(Math.random() * book.length)];
  else {
    const lines = await analysis.analyze(fen, lv.depth, lv.movetime || 0, lv.multipv || 1, 1);
    if (gid !== S.gid || !lines || !lines.length) return;
    uci = pickMove(lines, lv);
  }
  await wait(Math.max(0, 420 - (performance.now() - t0)));
  if (gid !== S.gid) return;
  S.thinking = false;
  await applyMove(uci);
}

async function newGame(color, level) {
  stopPlay();
  S.gid++; S.level = level;
  S.human = color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : color;
  S.orientation = S.human;
  S.fens = [START_FEN]; S.plies = []; S.view = 0; S.selected = null; S.drag = null;
  S.thinking = false; S.over = null; S.opening = ''; S.evalWhite = 0.5; S.evalText = '';
  cache.clear(); analysis.restart();
  $('promo').hidden = true;
  try { localStorage.setItem('xadrez', JSON.stringify({ level })); } catch (e) { /* sem localStorage */ }
  const info = await rules.legal(START_FEN);
  setLegal(info.moves);
  render(); updateEval();
  if (turnOf(START_FEN) !== S.human) engineTurn();
}

async function undo() {
  if (!S.plies.length) return;
  stopPlay();
  S.gid++; S.thinking = false; S.over = null; S.selected = null;
  do { S.plies.pop(); S.fens.pop(); } while (S.plies.length && turnOf(curFen()) !== S.human);
  S.view = S.plies.length;
  cache.clear(); analysis.restart();
  const info = await rules.legal(curFen());
  setLegal(info.moves);
  S.opening = ''; for (const f of S.fens) { const n = BOOK.names[keyOf(f)]; if (n) S.opening = n; }
  const gid = S.gid;
  for (const ply of S.plies) if (!ply.label) labelLater(ply, gid);
  render(); updateEval();
  if (turnOf(curFen()) !== S.human) engineTurn();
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

function renderBoard() {
  const fen = S.fens[S.view], p = parseFen(fen);
  const flip = S.orientation === 'b';
  const ply = S.view > 0 ? S.plies[S.view - 1] : null;
  const lastFrom = ply && ply.uci.slice(0, 2), lastTo = ply && ply.uci.slice(2, 4);
  const targets = new Map();
  if (S.selected && humansTurn()) for (const m of S.legalByFrom.get(S.selected) || []) targets.set(m.to, true);
  const status = ply ? ply.status : 0;
  const kingSq = status >= 1 && status <= 2 ? p.board.findIndex((c) => c === (turnOf(fen) === 'w' ? 'K' : 'k')) : -1;
  const fx = endEffects(flip) || {};
  let html = '';
  for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
    const f = flip ? 7 - col : col, r = flip ? row : 7 - row, i = r * 8 + f, name = sqName(i), ch = p.board[i];
    const cls = ['sq', (f + r) % 2 === 0 ? 'dark' : 'light'];
    if (name === lastFrom || name === lastTo) cls.push('last');
    if (name === S.selected) cls.push('sel');
    if (targets.has(name)) cls.push('hint', ch ? 'cap' : 'x');
    if (i === kingSq) cls.push('check');
    const label = ch ? `${PIECE_NAMES[ch.toUpperCase()]} ${ch === ch.toUpperCase() ? 'branco' : 'preto'} em ${name}` : name;
    const bd = name === lastTo && ply ? badge(ply.label && ply.label !== 'nenhum' ? ply.label : null, 'badge-board') : '';
    html += `<div class="${cls.join(' ')}" data-sq="${name}" aria-label="${label}">` +
      (col === 0 ? `<span class="co r">${r + 1}</span>` : '') + (row === 7 ? `<span class="co f">${'abcdefgh'[f]}</span>` : '') +
      (ch ? pieceSvg(ch, fx[ch] ? fx[ch].cls : '', fx[ch] ? fx[ch].style : '') : '') + bd + (ch && fx[ch] ? fx[ch].badge : '') + '</div>';
  }
  $('board').innerHTML = html;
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
  const on = $('moves').querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest' });
}

function renderStrip() {
  $('strip').innerHTML = S.plies.map((p, i) => {
    const cor = p.label && p.label !== 'nenhum' ? LABELS[p.label].cor : '';
    return `<button class="tick ${S.view === i + 1 ? 'on' : ''}" data-i="${i + 1}" style="${cor ? 'background:' + cor : ''}" title="${p.san}${p.label && p.label !== 'nenhum' ? ' · ' + LABELS[p.label].nome : ''}" aria-label="Lance ${i + 1}"></button>`;
  }).join('');
}

function renderEval() {
  const fill = $('evalfill');
  const whiteBottom = S.orientation === 'w';
  fill.style.height = `${S.evalWhite * 100}%`;
  fill.style.top = whiteBottom ? 'auto' : '0'; fill.style.bottom = whiteBottom ? '0' : 'auto';
  const ev = $('who-top').querySelector('.ev'); if (ev) ev.textContent = S.evalText;
}

function renderStatus() {
  const lv = LEVELS[S.level];
  $('levelline').textContent = `Você joga de ${S.human === 'w' ? 'brancas' : 'pretas'} · nível ${lv.nome.toLowerCase()}`;
  $('opening').textContent = S.opening;
  const top = S.orientation === 'w' ? 'b' : 'w';
  const who = (c) => c === S.human ? 'Você' : `Motor`;
  const cls = (c) => (S.thinking && c !== S.human ? 'who thinking' : 'who');
  $('who-top').className = cls(top); $('who-bottom').className = cls(top === 'w' ? 'b' : 'w');
  $('who-top').innerHTML = `<span class="dot"></span><b>${who(top)}</b> <span>${top === 'w' ? 'brancas' : 'pretas'}</span><span class="ev" title="Avaliação do motor, do ponto de vista das brancas">${S.evalText}</span>`;
  const bottom = top === 'w' ? 'b' : 'w';
  $('who-bottom').innerHTML = `<span class="dot"></span><b>${who(bottom)}</b> <span>${bottom === 'w' ? 'brancas' : 'pretas'}</span>`;

  let text = '';
  if (!live()) text = `Revendo o lance ${S.view} de ${S.plies.length}. <button id="btn-live">Voltar à partida</button>`;
  else if (S.over) {
    text = S.over.winner ? `${S.over.text}. ${S.over.winner === S.human ? 'Você venceu.' : 'O motor venceu.'}` : `${S.over.text}.`;
  } else if (S.thinking) text = 'O motor está pensando…';
  else {
    const last = S.plies[S.plies.length - 1];
    text = `Sua vez${last && last.status === 1 ? ': você está em xeque' : ''}.`;
  }
  $('status').innerHTML = text;
  const live2 = $('btn-live'); if (live2) live2.onclick = () => { S.view = S.plies.length; render(); updateEval(); };
  $('btn-undo').disabled = !S.plies.length;
}

function renderSummary() {
  const box = $('summary');
  if (!S.over) { box.hidden = true; return; }
  const side = (white) => {
    const mine = S.plies.filter((p) => p.white === white && p.label && p.label !== 'nenhum');
    const counts = {};
    for (const p of mine) counts[p.label] = (counts[p.label] || 0) + 1;
    const rows = Object.keys(LABELS).filter((id) => counts[id]).map((id) => `<div class="row">${badge(id)}${LABELS[id].nome}<b>${counts[id]}</b></div>`).join('');
    const acc = accuracy(mine.filter((p) => p.label !== 'livro').map((p) => p.loss));
    return { rows, acc };
  };
  const you = side(S.human === 'w'), eng = side(S.human !== 'w');
  const pending = S.plies.some((p) => !p.label);
  box.innerHTML = `<div><h2>Você</h2>${you.rows || '<div class="row">sem lances rotulados</div>'}</div>
    <div><h2>Motor</h2>${eng.rows || '<div class="row">sem lances rotulados</div>'}</div>
    <div class="acc">Precisão média (sem lances de livro): você ${you.acc === null ? '–' : you.acc + '%'}, motor ${eng.acc === null ? '–' : eng.acc + '%'}${pending ? ' · calculando os últimos rótulos…' : ''}</div>`;
  box.hidden = false;
}

// O motivo do rótulo do lance que está sendo visto (o da partida ou o da revisão).
function renderWhy() {
  const box = $('why'), p = S.view > 0 ? S.plies[S.view - 1] : null;
  if (!p) { box.innerHTML = '<p>Clique num lance da lista para ver por que ele recebeu o rótulo.</p>'; return; }
  const named = p.label && p.label !== 'nenhum';
  box.innerHTML = `<div class="why-head">${named ? badge(p.label) : ''}<b>${p.san}</b>${named ? `<span>${LABELS[p.label].nome}</span>` : ''}</div><p></p>`;
  box.querySelector('p').textContent = p.reason || 'Calculando o rótulo…';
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

function render() { renderBoard(); renderMoves(); renderStrip(); renderEval(); renderStatus(); renderSummary(); renderWhy(); renderNav(); renderEnd(); }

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
    return `<button data-uci="${m.uci}" aria-label="${PIECE_NAMES[k.toUpperCase()]}">${pieceSvg(S.human === 'w' ? k.toUpperCase() : k)}</button>`;
  }).join('')}</div><button id="promo-cancel" style="justify-self:center">Cancelar</button>`;
  box.hidden = false;
  box.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    box.hidden = true;
    if (b.dataset.uci) humanMove(b.dataset.uci); else { S.selected = null; render(); }
  };
}

$('board').addEventListener('pointerdown', (e) => {
  if (!humansTurn()) return;
  const el = e.target.closest('.sq'); if (!el) return;
  const name = el.dataset.sq, p = parseFen(curFen()), ch = p.board[sq(name)];
  if (S.selected && S.selected !== name && (S.legalByFrom.get(S.selected) || []).some((m) => m.to === name)) { tryMove(S.selected, name); return; }
  const mine = ch && (ch === ch.toUpperCase()) === (S.human === 'w');
  if (mine && S.legalByFrom.has(name)) {
    S.selected = name; renderBoard();
    S.drag = { from: name, x: e.clientX, y: e.clientY, moved: false, el: $('board').querySelector(`[data-sq="${name}"] .piece`) };
  } else { S.selected = null; renderBoard(); }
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
  S.view = Math.max(0, Math.min(S.plies.length, i)); S.selected = null;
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
  if (live()) go(0);  // no último lance, recomeça do início
  player = setInterval(() => { go(S.view + 1); if (live()) stopPlay(); }, 900);
  setPlayIcon();
}
function navigate(i) { stopPlay(); go(i); }

$('moves').addEventListener('click', (e) => { const b = e.target.closest('.mv'); if (b) navigate(+b.dataset.i); });
$('strip').addEventListener('click', (e) => { const b = e.target.closest('.tick'); if (b) navigate(+b.dataset.i); });
$('nav-first').onclick = () => navigate(0);
$('nav-prev').onclick = () => navigate(S.view - 1);
$('nav-next').onclick = () => navigate(S.view + 1);
$('nav-last').onclick = () => navigate(S.plies.length);
$('nav-play').onclick = togglePlay;
window.addEventListener('keydown', (e) => {
  if ($('dlg').open || /input|textarea/i.test(e.target.tagName)) return;
  if (e.key === 'ArrowLeft') { navigate(S.view - 1); e.preventDefault(); }
  else if (e.key === 'ArrowRight') { navigate(S.view + 1); e.preventDefault(); }
  else if (e.key === 'Home') { navigate(0); e.preventDefault(); }
  else if (e.key === 'End') { navigate(S.plies.length); e.preventDefault(); }
});

$('btn-flip').onclick = () => { S.orientation = S.orientation === 'w' ? 'b' : 'w'; render(); };
$('btn-undo').onclick = undo;
$('btn-new').onclick = () => {
  $('levels').innerHTML = Object.entries(LEVELS).map(([id, l]) =>
    `<label><input type="radio" name="level" value="${id}" ${id === S.level ? 'checked' : ''}><span class="opt">${l.nome}<small>${l.desc}</small></span></label>`).join('');
  $('dlg').showModal();
};
$('dlg-cancel').onclick = () => $('dlg').close();
$('newform').addEventListener('submit', () => {
  const data = new FormData($('newform'));
  newGame(data.get('color'), data.get('level'));
});

newGame('w', S.level);
