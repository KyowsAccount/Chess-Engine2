#include "position.h"

#include <algorithm>
#include <cstring>
#include <sstream>

namespace chess {

namespace {

// Direitos de roque que sobrevivem quando uma peça sai de uma casa ou chega nela.
// Isso cobre rei movendo, torre movendo e torre capturada na casa de origem.
struct CastleMasks {
  int v[64];
  constexpr CastleMasks() : v() {
    for (int i = 0; i < 64; ++i) v[i] = 15;
    v[0] = 15 & ~WHITE_OOO;                  // a1
    v[7] = 15 & ~WHITE_OO;                   // h1
    v[4] = 15 & ~(WHITE_OO | WHITE_OOO);     // e1
    v[56] = 15 & ~BLACK_OOO;                 // a8
    v[63] = 15 & ~BLACK_OO;                  // h8
    v[60] = 15 & ~(BLACK_OO | BLACK_OOO);    // e8
  }
};
constexpr CastleMasks kCastleMask;

constexpr const char* PIECE_CHARS = " PNBRQK  pnbrqk";

}  // namespace

int Position::see(Move m) const {
  static constexpr int VALUE[7] = {0, 100, 300, 300, 500, 900, 10'000};
  const Square to = m.to();
  Bitboard occ = occupied() ^ bit(m.from());
  PieceType attacker = type_of(board_[m.from()]);  // quem está na casa e pode ser capturado a seguir
  int gain[32];
  int d = 0;
  gain[0] = VALUE[type_of(board_[to])];
  if (m.flags() == EP_CAPTURE) {
    gain[0] = VALUE[PAWN];
    occ ^= bit(to + (side_ == WHITE ? -8 : 8));
  }
  if (m.is_promotion()) {
    attacker = m.promotion_type();
    gain[0] += VALUE[attacker] - VALUE[PAWN];
  }
  Color color = side_;
  while (true) {
    color = ~color;
    // Calculado de novo a cada passo, com a ocupação atual: peças deslizantes que estavam atrás aparecem.
    const Bitboard attackers = attackers_to(to, occ) & occ;
    const Bitboard mine = attackers & pieces(color);
    if (!mine) break;
    PieceType next = PAWN;
    while (!(mine & pieces(next))) next = PieceType(next + 1);
    if (next == KING && (attackers & pieces(~color))) break;  // o rei não entra em casa defendida
    ++d;
    gain[d] = VALUE[attacker] - gain[d - 1];
    attacker = next;
    occ ^= bit(lsb(mine & pieces(next)));
  }
  while (d > 0) {  // de trás para a frente: cada lado só recaptura se isso melhorar o resultado dele
    gain[d - 1] = -std::max(-gain[d - 1], gain[d]);
    --d;
  }
  return gain[0];
}

bool Position::insufficient_material() const {
  if (pieces(PAWN) | pieces(ROOK) | pieces(QUEEN)) return false;
  const Bitboard knights = pieces(KNIGHT), bishops = pieces(BISHOP);
  if (knights) return !bishops && !more_than_one(knights);
  constexpr Bitboard DARK = 0xAA55AA55AA55AA55ULL;  // a1 é escura
  return !(bishops & DARK) || !(bishops & ~DARK);
}

uint64_t Position::compute_key() const {
  uint64_t k = 0;
  for (Square s = 0; s < 64; ++s)
    if (board_[s] != NO_PIECE) k ^= ZobristPiece[board_[s]][s];
  if (side_ == BLACK) k ^= ZobristSide;
  k ^= ZobristCastle[castling_];
  if (ep_ != NO_SQUARE) k ^= ZobristEp[file_of(ep_)];
  return k;
}

void Position::put_piece(Piece pc, Square s) {
  key_ ^= ZobristPiece[pc][s];
  board_[s] = pc;
  by_type_[type_of(pc)] |= bit(s);
  by_color_[color_of(pc)] |= bit(s);
  if (net_) net_->add(acc_, pc, s);
}

void Position::remove_piece(Square s) {
  const Piece pc = board_[s];
  key_ ^= ZobristPiece[pc][s];
  by_type_[type_of(pc)] ^= bit(s);
  by_color_[color_of(pc)] ^= bit(s);
  board_[s] = NO_PIECE;
  if (net_) net_->sub(acc_, pc, s);
}

void Position::move_piece(Square from, Square to) {
  const Piece pc = board_[from];
  key_ ^= ZobristPiece[pc][from] ^ ZobristPiece[pc][to];
  const Bitboard both = bit(from) | bit(to);
  by_type_[type_of(pc)] ^= both;
  by_color_[color_of(pc)] ^= both;
  board_[to] = pc;
  board_[from] = NO_PIECE;
  if (net_) net_->move(acc_, pc, from, to);
}

void Position::attach(const nnue::Network* net) {
  net_ = net;
  if (!net_) return;
  net_->reset(acc_);
  for (Square s = 0; s < 64; ++s)
    if (board_[s] != NO_PIECE) net_->add(acc_, board_[s], s);
}

bool Position::quiet_gives_check(Move m) const {
  const Square ksq = king_square(~side_), from = m.from(), to = m.to();
  const PieceType pt = type_of(board_[from]);
  Bitboard occ = occupied() ^ bit(from) ^ bit(to);
  Bitboard rooks = pieces(side_, ROOK) | pieces(side_, QUEEN), bishops = pieces(side_, BISHOP) | pieces(side_, QUEEN);
  if (pt == PAWN && (PawnAttacks[side_][to] & bit(ksq))) return true;
  if (pt == KNIGHT && (KnightAttacks[to] & bit(ksq))) return true;
  if (pt == ROOK || pt == QUEEN) rooks ^= bit(from) ^ bit(to);
  if (pt == BISHOP || pt == QUEEN) bishops ^= bit(from) ^ bit(to);
  if (m.flags() == KING_CASTLE) { occ ^= bit(to + 1) ^ bit(to - 1); rooks ^= bit(to + 1) ^ bit(to - 1); }
  if (m.flags() == QUEEN_CASTLE) { occ ^= bit(to - 2) ^ bit(to + 1); rooks ^= bit(to - 2) ^ bit(to + 1); }
  return (rook_attacks(ksq, occ) & rooks) || (bishop_attacks(ksq, occ) & bishops);
}

Bitboard Position::attackers_to(Square s, Bitboard occ) const {
  return (PawnAttacks[BLACK][s] & pieces(WHITE, PAWN)) |
         (PawnAttacks[WHITE][s] & pieces(BLACK, PAWN)) |
         (KnightAttacks[s] & pieces(KNIGHT)) |
         (KingAttacks[s] & pieces(KING)) |
         (rook_attacks(s, occ) & (pieces(ROOK) | pieces(QUEEN))) |
         (bishop_attacks(s, occ) & (pieces(BISHOP) | pieces(QUEEN)));
}

bool Position::set_fen(const std::string& fen) {
  std::istringstream ss(fen);
  std::string placement, side, castling, ep;
  if (!(ss >> placement >> side >> castling >> ep)) return false;
  int halfmove = 0, fullmove = 1;
  if (ss >> halfmove) {
    if (!(ss >> fullmove)) return false;
  }
  if (halfmove < 0 || fullmove < 1) return false;

  Position p;

  // Peças, da fileira 8 para a 1.
  int f = 0, r = 7;
  for (char c : placement) {
    if (c == '/') {
      if (f != 8 || r == 0) return false;
      --r;
      f = 0;
    } else if (c >= '1' && c <= '8') {
      f += c - '0';
      if (f > 8) return false;
    } else {
      // strchr acha o '\0' final de PIECE_CHARS: sem este teste um byte NUL na FEN virava uma "peça" de tipo 7.
      const char* found = (c == ' ' || c == '\0') ? nullptr : std::strchr(PIECE_CHARS, c);
      if (!found || f >= 8) return false;
      const Piece pc = Piece(found - PIECE_CHARS);
      if (type_of(pc) == PAWN && (r == 0 || r == 7)) return false;
      p.put_piece(pc, make_square(f, r));
      ++f;
    }
  }
  if (r != 0 || f != 8) return false;
  if (popcount(p.pieces(WHITE, KING)) != 1 || popcount(p.pieces(BLACK, KING)) != 1) return false;

  // Material possível numa partida: no máximo 8 peões, e peça além do conjunto inicial só existe como promoção de um
  // peão que falta. Sem isso uma FEN com 24 damas gera mais de 256 lances e estoura a MoveList (movegen.h).
  for (const Color c : {WHITE, BLACK}) {
    const int promoted = std::max(0, popcount(p.pieces(c, QUEEN)) - 1) + std::max(0, popcount(p.pieces(c, ROOK)) - 2) +
                         std::max(0, popcount(p.pieces(c, BISHOP)) - 2) + std::max(0, popcount(p.pieces(c, KNIGHT)) - 2);
    if (popcount(p.pieces(c, PAWN)) + promoted > 8) return false;
  }

  if (side == "w") p.side_ = WHITE;
  else if (side == "b") p.side_ = BLACK;
  else return false;

  // O lado que acabou de jogar não pode ter deixado o próprio rei em xeque
  // (senão o lado a jogar poderia capturar o rei).
  const Color them = ~p.side_;
  if (p.attackers_to(p.king_square(them), p.occupied()) & p.pieces(p.side_)) return false;

  // Direitos de roque. Direito sem rei e torre nas casas certas é descartado.
  if (castling != "-") {
    for (char c : castling) {
      switch (c) {
        case 'K': p.castling_ |= WHITE_OO; break;
        case 'Q': p.castling_ |= WHITE_OOO; break;
        case 'k': p.castling_ |= BLACK_OO; break;
        case 'q': p.castling_ |= BLACK_OOO; break;
        default: return false;
      }
    }
  }
  auto has = [&](Piece pc, Square s) { return p.board_[s] == pc; };
  const Piece wk = make_piece(WHITE, KING), wr = make_piece(WHITE, ROOK);
  const Piece bk = make_piece(BLACK, KING), br = make_piece(BLACK, ROOK);
  if (!has(wk, 4) || !has(wr, 7)) p.castling_ &= ~WHITE_OO;
  if (!has(wk, 4) || !has(wr, 0)) p.castling_ &= ~WHITE_OOO;
  if (!has(bk, 60) || !has(br, 63)) p.castling_ &= ~BLACK_OO;
  if (!has(bk, 60) || !has(br, 56)) p.castling_ &= ~BLACK_OOO;

  // En passant: a casa tem que estar na fileira certa. Se não houver peão
  // adversário para capturar, o campo é simplesmente ignorado.
  if (ep != "-") {
    if (ep.size() != 2 || ep[0] < 'a' || ep[0] > 'h') return false;
    const int epf = ep[0] - 'a', epr = ep[1] - '1';
    if (epr != (p.side_ == WHITE ? 5 : 2)) return false;
    const Square eps = make_square(epf, epr);
    const Square pawn_sq = eps + (p.side_ == WHITE ? -8 : 8);
    if (p.board_[eps] == NO_PIECE && p.board_[pawn_sq] == make_piece(them, PAWN) &&
        (PawnAttacks[them][eps] & p.pieces(p.side_, PAWN)))  // só conta se algum peão pode capturar (F21)
      p.ep_ = eps;
  }

  p.halfmove_ = halfmove;
  p.fullmove_ = fullmove;
  p.key_ = p.compute_key();
  p.attach(net_);  // um FEN novo não desliga a rede
  *this = p;
  return true;
}

std::string Position::fen() const {
  std::string s;
  for (int r = 7; r >= 0; --r) {
    int empty = 0;
    for (int f = 0; f < 8; ++f) {
      const Piece pc = board_[make_square(f, r)];
      if (pc == NO_PIECE) {
        ++empty;
        continue;
      }
      if (empty) s += char('0' + empty);
      empty = 0;
      s += PIECE_CHARS[pc];
    }
    if (empty) s += char('0' + empty);
    if (r) s += '/';
  }
  s += side_ == WHITE ? " w " : " b ";
  if (castling_ & WHITE_OO) s += 'K';
  if (castling_ & WHITE_OOO) s += 'Q';
  if (castling_ & BLACK_OO) s += 'k';
  if (castling_ & BLACK_OOO) s += 'q';
  if (!castling_) s += '-';
  s += ' ';
  s += ep_ == NO_SQUARE ? "-" : square_name(ep_);
  s += ' ' + std::to_string(halfmove_) + ' ' + std::to_string(fullmove_);
  return s;
}

std::string Position::to_string() const {
  std::string s;
  for (int r = 7; r >= 0; --r) {
    s += char('1' + r);
    s += " ";
    for (int f = 0; f < 8; ++f) {
      const Piece pc = board_[make_square(f, r)];
      s += pc == NO_PIECE ? '.' : PIECE_CHARS[pc];
      s += ' ';
    }
    s += '\n';
  }
  s += "  a b c d e f g h\nFEN: " + fen() + '\n';
  return s;
}

void Position::do_move(Move m, StateInfo& st) {
  const Color us = side_;
  const Square from = m.from(), to = m.to();
  const int flags = m.flags();
  const Piece moving = board_[from];

  st.key = key_;
  st.castling = castling_;
  st.ep = ep_;
  st.halfmove = halfmove_;
  st.captured = NO_PIECE;
  if (net_) net_->copy(st.acc, acc_);

  ++halfmove_;
  ep_ = NO_SQUARE;

  if (flags == EP_CAPTURE) {
    const Square capsq = to + (us == WHITE ? -8 : 8);
    st.captured = board_[capsq];
    remove_piece(capsq);
  } else if (flags & CAPTURE) {  // inclui captura com promoção
    st.captured = board_[to];
    remove_piece(to);
  }
  if (st.captured != NO_PIECE || type_of(moving) == PAWN) halfmove_ = 0;

  if (m.is_promotion()) {
    remove_piece(from);
    put_piece(make_piece(us, m.promotion_type()), to);
  } else {
    move_piece(from, to);
  }

  if (flags == KING_CASTLE) move_piece(to + 1, to - 1);        // torre h -> f
  else if (flags == QUEEN_CASTLE) move_piece(to - 2, to + 1);  // torre a -> d
  else if (flags == DOUBLE_PUSH) {
    const Square eps = (from + to) / 2;
    if (PawnAttacks[us][eps] & pieces(~us, PAWN)) ep_ = eps;  // só conta se algum peão pode capturar (F21)
  }

  const int old_castling = castling_;
  castling_ &= kCastleMask.v[from] & kCastleMask.v[to];
  if (us == BLACK) ++fullmove_;
  side_ = ~us;

  key_ ^= ZobristSide ^ ZobristCastle[old_castling] ^ ZobristCastle[castling_];
  if (st.ep != NO_SQUARE) key_ ^= ZobristEp[file_of(st.ep)];
  if (ep_ != NO_SQUARE) key_ ^= ZobristEp[file_of(ep_)];
}

void Position::undo_move(Move m, const StateInfo& st) {
  side_ = ~side_;
  const Color us = side_;
  const Square from = m.from(), to = m.to();
  const int flags = m.flags();

  if (us == BLACK) --fullmove_;

  // As peças voltam sem refazer a conta da rede: a de antes do lance está inteira em `st`.
  const nnue::Network* net = net_;
  net_ = nullptr;

  if (m.is_promotion()) {
    remove_piece(to);
    put_piece(make_piece(us, PAWN), from);
  } else {
    move_piece(to, from);
  }

  if (flags == KING_CASTLE) move_piece(to - 1, to + 1);
  else if (flags == QUEEN_CASTLE) move_piece(to + 1, to - 2);

  if (flags == EP_CAPTURE) put_piece(st.captured, to + (us == WHITE ? -8 : 8));
  else if (st.captured != NO_PIECE) put_piece(st.captured, to);

  castling_ = st.castling;
  ep_ = st.ep;
  halfmove_ = st.halfmove;
  key_ = st.key;  // desfazer as peças já mexeu na chave; o valor guardado é o certo (inclui vez, roque e en passant)
  net_ = net;
  if (net_) net_->copy(acc_, st.acc);
}

void Position::do_null_move(StateInfo& st) {
  st.key = key_;
  st.ep = ep_;
  st.halfmove = halfmove_;
  if (ep_ != NO_SQUARE) key_ ^= ZobristEp[file_of(ep_)];  // o en passant some: só valia para o lance seguinte
  ep_ = NO_SQUARE;
  ++halfmove_;
  if (side_ == BLACK) ++fullmove_;
  side_ = ~side_;
  key_ ^= ZobristSide;
}

void Position::undo_null_move(const StateInfo& st) {
  side_ = ~side_;
  if (side_ == BLACK) --fullmove_;
  ep_ = st.ep;
  halfmove_ = st.halfmove;
  key_ = st.key;
}

}  // namespace chess
