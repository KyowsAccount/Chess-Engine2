// Leitor de PGN (o formato de texto padrão de partidas) e conversão de SAN (notação com letras, "Nf3") para UCI ("g1f3").
// Tudo puro: as regras (lances legais, xeque, mate) vêm do motor, passadas como funções. Testado no Node com partidas reais.

const pgnUtil = typeof toSan === 'function' ? { parseFen, sq, toSan } : require('./util.js');

// Forma canônica de um SAN escrito por qualquer fonte: sem anotações (+ # ! ?), sem "e.p.", roque com letra O,
// promoção sempre "=Q" ("e8Q" e "e8=q" viram "e8=Q").
function normalizeSan(san) {
  return san.replace(/e\.p\./gi, '').replace(/[+#!?‼⁇⁉⁈]+/g, '').trim()
    .replace(/^0-0-0$/, 'O-O-O').replace(/^0-0$/, 'O-O')
    .replace(/([a-h][18])=?([QRBNqrbn])$/, (_, to, p) => `${to}=${p.toUpperCase()}`);
}

// UCI do lance que `san` escreve em `fen`, ou null se nenhum lance legal bate (ou se há mais de um candidato).
// Primeiro compara com o SAN que o próprio app escreveria; se não bater, tenta ler peça, destino e desambiguação.
function sanToUci(fen, legal, san) {
  const want = normalizeSan(san);
  const exact = legal.filter((m) => pgnUtil.toSan(fen, m, legal, 0) === want);
  if (exact.length === 1) return exact[0];
  const m = /^([KQRBN])?([a-h])?([1-8])?x?([a-h][1-8])(?:=([QRBN]))?$/.exec(want);
  if (!m) return null;
  const [, piece, fileHint, rankHint, to, promo] = m;
  const p = pgnUtil.parseFen(fen);
  const cands = legal.filter((uci) => {
    const from = pgnUtil.sq(uci.slice(0, 2)), type = p.board[from].toUpperCase();
    if (uci.slice(2, 4) !== to || type !== (piece || 'P')) return false;
    if (fileHint && 'abcdefgh'[from & 7] !== fileHint) return false;
    if (rankHint && String((from >> 3) + 1) !== rankHint) return false;
    return (uci[4] ? uci[4].toUpperCase() : '') === (promo || '');
  });
  return cands.length === 1 ? cands[0] : null;
}

const RESULT = /^(1-0|0-1|1\/2-1\/2|\*)$/;
// Só vira lance o que tem cara de lance (SAN, com anotações): assim um texto qualquer colado por engano não vira "partida".
const SAN_TOKEN = /^(?:O-O(?:-O)?|0-0(?:-0)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=?[QRBNqrbn])?)[+#]?[!?‼⁇⁉⁈]{0,2}$/;

// Lances (SAN) e resultado de um texto de lances: ignora comentários {…} e ;…, variantes (…), anotações $n e números de lance.
function parseMovetext(text) {
  const sans = [];
  let result = null, i = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i];
    if (c === '{') { const e = text.indexOf('}', i); i = e < 0 ? n : e + 1; continue; }
    if (c === ';') { const e = text.indexOf('\n', i); i = e < 0 ? n : e + 1; continue; }
    if (c === '(') {
      let depth = 1; i++;
      while (i < n && depth > 0) {
        if (text[i] === '{') { const e = text.indexOf('}', i); i = e < 0 ? n : e + 1; continue; }
        if (text[i] === '(') depth++; else if (text[i] === ')') depth--;
        i++;
      }
      continue;
    }
    if (/\s/.test(c)) { i++; continue; }
    let j = i;
    while (j < n && !/[\s{(;]/.test(text[j])) j++;
    let tok = text.slice(i, j);
    i = j;
    if (RESULT.test(tok)) { result = tok; continue; }
    if (tok[0] === '$') continue;                       // anotação numérica
    tok = tok.replace(/^\d+\.+/, '');                   // "12." "12..." e "12.e4" (número colado no lance)
    if (!SAN_TOKEN.test(tok)) continue;                 // "...", "e.p.", palavras soltas, símbolos como "+-"
    sans.push(tok);
  }
  return { sans, result };
}

// Vários jogos num texto só (PGN comum). Cada jogo: { tags: { Event, White, … }, sans: [...], result }.
function parsePgn(text) {
  const games = [];
  let cur = null;
  const flush = () => {
    if (!cur) return;
    const mt = parseMovetext(cur.move.join('\n'));
    if (cur.hasTags || mt.sans.length) games.push({ tags: cur.tags, sans: mt.sans, result: mt.result || cur.tags.Result || '*' });
    cur = null;
  };
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = raw.trim();
    const tag = /^\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]$/.exec(line);
    if (tag) {
      if (cur && cur.move.join('').trim()) flush();     // tags depois de lances: começou outro jogo
      cur = cur || { tags: {}, move: [], hasTags: true };
      cur.tags[tag[1]] = tag[2].replace(/\\(["\\])/g, '$1');
    } else if (line.startsWith('%')) {
      continue;                                          // linha de escape do PGN
    } else if (line) {
      cur = cur || { tags: {}, move: [], hasTags: false };
      cur.move.push(line);
    }
  }
  flush();
  return games;
}

const STANDARD_VARIANTS = new Set(['', 'standard', 'chess', 'from position', 'fromposition']);

// Posição inicial de um jogo e se o nosso motor o entende (só xadrez padrão; Chess960 e variantes não).
function gameSetup(game) {
  const variant = (game.tags.Variant || game.tags.Rules || '').toLowerCase();
  if (!STANDARD_VARIANTS.has(variant)) return { error: `variante "${game.tags.Variant || game.tags.Rules}" não é suportada (só xadrez padrão)` };
  const fen = game.tags.FEN || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  if (fen.split(' ').length < 4) return { error: 'a posição inicial (FEN) do jogo está incompleta' };
  return { fen: fen.split(' ').length === 4 ? `${fen} 0 1` : fen };
}

// Repete os lances no motor. legalFn(fen) -> { moves }; stepFn(fen, uci) -> { fen, san, status, legal } | null (podem ser async).
// Devolve { plies, error }: plies tem o mesmo formato do app (uci, san, white, fenBefore, fenAfter, status, legalCount);
// error = { index, san, text } no primeiro lance que não vira lance legal (os lances anteriores continuam em plies).
async function replayGame({ fen, sans, legalFn, stepFn }) {
  const plies = [];
  const start = await legalFn(fen);
  if (!start) return { plies, badStart: true, error: { index: 0, san: sans[0], text: 'a posição inicial (FEN) não é válida' } };
  let legal = start.moves;
  for (let k = 0; k < sans.length; k++) {
    const san = sans[k];
    const uci = sanToUci(fen, legal, san);
    if (!uci) return { plies, error: { index: k, san, text: legal.length ? `o lance ${k + 1} (${san}) não é legal nesta posição` : `há lances depois do fim da partida (${san})` } };
    const info = await stepFn(fen, uci);
    plies.push({ uci, san: info.san, white: fen.split(' ')[1] === 'w', fenBefore: fen, fenAfter: info.fen, status: info.status, legalCount: legal.length });
    fen = info.fen; legal = info.legal;
  }
  return { plies, error: null };
}

// Escreve uma partida em PGN. tags: [[nome, valor], ...] na ordem dada (\ e " nos valores são escapados, quebras de linha
// viram espaço); sans: os lances em SAN; result: '1-0', '0-1', '1/2-1/2' ou '*'; startFen: só para numerar os lances
// quando a partida não começa na posição inicial. Linhas de até 80 colunas, como pede o formato.
function buildPgn({ tags, sans, result, startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' }) {
  const head = tags.map(([k, v]) => `[${k} "${String(v).replace(/[\r\n]+/g, ' ').replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`).join('\n');
  const parts = startFen.split(' '), blackFirst = parts[1] === 'b', no = +parts[5] || 1;
  const toks = sans.map((san, k) => {
    const white = (k % 2 === 0) !== blackFirst, n = no + Math.floor((k + (blackFirst ? 1 : 0)) / 2);
    return white ? `${n}. ${san}` : (k === 0 ? `${n}... ${san}` : san);
  });
  toks.push(result);
  const lines = [''];
  for (const t of toks) {
    const cur = lines[lines.length - 1];
    if (cur && cur.length + 1 + t.length > 80) lines.push(t); else lines[lines.length - 1] = cur ? `${cur} ${t}` : t;
  }
  return `${head}\n\n${lines.join('\n')}\n`;
}

if (typeof module !== 'undefined') module.exports = { normalizeSan, sanToUci, parseMovetext, parsePgn, gameSetup, replayGame, buildPgn };
