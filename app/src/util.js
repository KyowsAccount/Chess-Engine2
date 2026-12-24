// Utilitários de xadrez em JavaScript puro: FEN, notação algébrica (SAN) e chave de posição.
// As regras (lances legais, xeque, mate) vêm sempre do motor em WebAssembly; aqui só se formata.

function parseFen(fen) {
  const [pieces, side, castling, ep, half, full] = fen.split(' ');
  const board = new Array(64).fill(null);
  let r = 7, f = 0;
  for (const ch of pieces) {
    if (ch === '/') { r--; f = 0; }
    else if (ch >= '1' && ch <= '8') f += +ch;
    else { board[r * 8 + f] = ch; f++; }
  }
  return { board, side, castling, ep, half: +half, full: +full };
}

function sq(name) { return (name.charCodeAt(1) - 49) * 8 + (name.charCodeAt(0) - 97); }
function sqName(i) { return 'abcdefgh'[i & 7] + ((i >> 3) + 1); }

// Chave de posição para livro e repetição: peças, vez e roques (sem en passant nem contadores).
function keyOf(fen) { return fen.split(' ').slice(0, 3).join(' '); }

// SAN de `uci` na posição `fen`. `legal` = lances legais da posição (UCI); `afterStatus` = 0/1/2/3 depois do lance.
function toSan(fen, uci, legal, afterStatus) {
  const p = parseFen(fen);
  const from = sq(uci.slice(0, 2)), to = sq(uci.slice(2, 4)), promo = uci[4];
  const piece = p.board[from], type = piece.toUpperCase();
  let san;
  if (type === 'K' && Math.abs((from & 7) - (to & 7)) === 2) {
    san = (to & 7) > (from & 7) ? 'O-O' : 'O-O-O';
  } else {
    const capture = p.board[to] !== null || (type === 'P' && (from & 7) !== (to & 7));
    if (type === 'P') {
      san = (capture ? 'abcdefgh'[from & 7] + 'x' : '') + sqName(to) + (promo ? '=' + promo.toUpperCase() : '');
    } else {
      const others = legal.filter((m) => m !== uci && sq(m.slice(2, 4)) === to && p.board[sq(m.slice(0, 2))] === piece);
      let dis = '';
      if (others.length) {
        const sameFile = others.some((m) => (sq(m.slice(0, 2)) & 7) === (from & 7));
        const sameRank = others.some((m) => (sq(m.slice(0, 2)) >> 3) === (from >> 3));
        dis = !sameFile ? 'abcdefgh'[from & 7] : !sameRank ? String((from >> 3) + 1) : sqName(from);
      }
      san = type + dis + (capture ? 'x' : '') + sqName(to);
    }
  }
  return san + (afterStatus === 2 ? '#' : afterStatus === 1 ? '+' : '');
}

// Empate por material insuficiente (R+D+P ausentes e no máximo uma peça menor) ou 50 lances.
// O que o motor precisa para ver repetições: o FEN depois do último lance irreversível (captura ou peão) e os lances desde
// então. fens tem um item a mais que moves.
function historyFrom(fens, moves) {
  let i = moves.length;
  while (i > 0 && +fens[i].split(' ')[4] !== 0) i--;
  return { fen: fens[i], moves: moves.slice(i) };
}

function insufficientMaterial(fen) {
  const pieces = fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').replace(/[kK]/g, '');
  if (/[pPrRqQ]/.test(pieces)) return false;
  return pieces.length <= 1;
}

if (typeof module !== 'undefined') module.exports = { parseFen, sq, sqName, keyOf, toSan, historyFrom, insufficientMaterial };
