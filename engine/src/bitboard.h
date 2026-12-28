// Bitboards e tabelas de ataque.
//
// Peças de salto (cavalo, rei, peão) usam tabelas simples. Peças deslizantes
// usam "magic bitboards": as casas que podem barrar a peça, multiplicadas por um
// número escolhido a dedo, viram o índice de uma tabela com os ataques prontos.
// Os "raios" (uma direção por vez, fácil de conferir) só servem para montar a tabela.
#pragma once

#include "types.h"

namespace chess {

constexpr Bitboard bit(Square s) { return 1ULL << s; }
inline int popcount(Bitboard b) { return __builtin_popcountll(b); }
inline Square lsb(Bitboard b) { return __builtin_ctzll(b); }
inline Square msb(Bitboard b) { return 63 ^ __builtin_clzll(b); }
inline Square pop_lsb(Bitboard& b) {
  Square s = lsb(b);
  b &= b - 1;
  return s;
}
inline bool more_than_one(Bitboard b) { return (b & (b - 1)) != 0; }

// As quatro primeiras direções somam ao índice da casa (N=+8, NE=+9, E=+1, NO=+7)
// e as outras subtraem. A ordem importa: a oposta de d é (d + 4) % 8.
enum Direction : int {
  NORTH, NORTH_EAST, EAST, SOUTH_EAST, SOUTH, SOUTH_WEST, WEST, NORTH_WEST, DIR_NB
};

extern Bitboard KnightAttacks[64];
extern Bitboard KingAttacks[64];
extern Bitboard PawnAttacks[2][64];  // casas atacadas por um peão da cor dada
extern Bitboard Rays[DIR_NB][64];    // da casa até a borda, sem incluir a casa
extern Bitboard Between[64][64];     // casas estritamente entre duas casas alinhadas (senão 0)
extern Bitboard Line[64][64];        // linha inteira (coluna, fileira ou diagonal) que passa pelas duas (senão 0)

// Chaves aleatórias fixas para o hash da posição (Zobrist): uma por (peça, casa), uma para a vez das pretas,
// uma por combinação de direitos de roque e uma por coluna de en passant. Preenchidas por init_bitboards().
extern uint64_t ZobristPiece[16][64];  // índice: a peça (1..6 brancas, 9..14 pretas)
extern uint64_t ZobristSide;
extern uint64_t ZobristCastle[16];
extern uint64_t ZobristEp[8];

// Precisa ser chamada uma vez antes de qualquer outra coisa.
void init_bitboards();

inline Bitboard ray_attacks(int dir, Square s, Bitboard occ) {
  Bitboard attacks = Rays[dir][s];
  Bitboard blockers = attacks & occ;
  if (blockers) {
    const bool increasing = dir <= EAST || dir == NORTH_WEST;
    attacks ^= Rays[dir][increasing ? lsb(blockers) : msb(blockers)];
  }
  return attacks;
}

struct Magic {
  const Bitboard* table;  // os ataques desta casa, um por combinação de bloqueadores
  Bitboard mask, magic;   // casas que podem barrar, e o multiplicador que vira índice
  int shift;
};
extern Magic RookMagics[64];
extern Magic BishopMagics[64];

inline Bitboard slider_attacks(const Magic& m, Bitboard occ) { return m.table[((occ & m.mask) * m.magic) >> m.shift]; }
inline Bitboard rook_attacks(Square s, Bitboard occ) { return slider_attacks(RookMagics[s], occ); }
inline Bitboard bishop_attacks(Square s, Bitboard occ) { return slider_attacks(BishopMagics[s], occ); }

inline Bitboard queen_attacks(Square s, Bitboard occ) {
  return rook_attacks(s, occ) | bishop_attacks(s, occ);
}

}  // namespace chess
