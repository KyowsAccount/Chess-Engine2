// Tipos básicos: cores, peças, casas e lances.
#pragma once

#include <cstdint>
#include <string>

namespace chess {

using Bitboard = uint64_t;

enum Color : int { WHITE = 0, BLACK = 1 };
constexpr Color operator~(Color c) { return Color(c ^ 1); }

enum PieceType : int { NO_PIECE_TYPE = 0, PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING };

// Uma peça é o tipo mais 8 vezes a cor (branco 1..6, preto 9..14). 0 = casa vazia.
using Piece = int;
constexpr Piece NO_PIECE = 0;
constexpr Piece make_piece(Color c, PieceType t) { return t + 8 * c; }
constexpr PieceType type_of(Piece p) { return PieceType(p & 7); }
constexpr Color color_of(Piece p) { return Color(p >> 3); }

// Casas: a1 = 0, b1 = 1, ..., h1 = 7, a2 = 8, ..., h8 = 63.
using Square = int;
constexpr Square NO_SQUARE = 64;
constexpr int file_of(Square s) { return s & 7; }
constexpr int rank_of(Square s) { return s >> 3; }
constexpr Square make_square(int file, int rank) { return rank * 8 + file; }

enum CastlingRight : int { WHITE_OO = 1, WHITE_OOO = 2, BLACK_OO = 4, BLACK_OOO = 8 };

// Tipo do lance, guardado nos 4 bits altos. O bit 4 marca captura e o bit 8
// marca promoção; nas promoções os 2 bits baixos dizem a peça (0=N 1=B 2=R 3=Q).
enum MoveFlag : int {
  QUIET = 0,
  DOUBLE_PUSH = 1,
  KING_CASTLE = 2,
  QUEEN_CASTLE = 3,
  CAPTURE = 4,
  EP_CAPTURE = 5,
  PROMOTION = 8,  // 8..11 sem captura, 12..15 com captura
};

struct Move {
  uint16_t data = 0;

  constexpr Move() = default;
  constexpr Move(Square from, Square to, int flags)
      : data(uint16_t(from | (to << 6) | (flags << 12))) {}

  constexpr Square from() const { return data & 63; }
  constexpr Square to() const { return (data >> 6) & 63; }
  constexpr int flags() const { return data >> 12; }
  constexpr bool is_capture() const { return flags() & CAPTURE; }
  constexpr bool is_promotion() const { return flags() & PROMOTION; }
  constexpr PieceType promotion_type() const { return PieceType(KNIGHT + (flags() & 3)); }
  constexpr bool operator==(Move o) const { return data == o.data; }
};

inline std::string square_name(Square s) {
  return std::string{char('a' + file_of(s)), char('1' + rank_of(s))};
}

// Notação UCI: "e2e4", "e7e8q".
inline std::string move_to_uci(Move m) {
  std::string s = square_name(m.from()) + square_name(m.to());
  if (m.is_promotion()) s += "nbrq"[m.flags() & 3];
  return s;
}

}  // namespace chess
