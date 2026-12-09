#include "bitboard.h"

namespace chess {

Bitboard KnightAttacks[64];
Bitboard KingAttacks[64];
Bitboard PawnAttacks[2][64];
Bitboard Rays[DIR_NB][64];
Bitboard Between[64][64];
Bitboard Line[64][64];
uint64_t ZobristPiece[16][64];
uint64_t ZobristSide;
uint64_t ZobristCastle[16];
uint64_t ZobristEp[8];

namespace {

// Gerador de números pseudoaleatórios (splitmix64) com semente fixa: as chaves são sempre as mesmas, então o hash de uma
// posição é reproduzível entre execuções, entre o motor nativo e o WebAssembly.
uint64_t splitmix64(uint64_t& state) {
  uint64_t z = (state += 0x9E3779B97F4A7C15ULL);
  z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ULL;
  z = (z ^ (z >> 27)) * 0x94D049BB133111EBULL;
  return z ^ (z >> 31);
}

// Deslocamento de coluna e de fileira de cada Direction.
constexpr int DF[DIR_NB] = {0, 1, 1, 1, 0, -1, -1, -1};
constexpr int DR[DIR_NB] = {1, 1, 0, -1, -1, -1, 0, 1};

constexpr bool on_board(int f, int r) { return f >= 0 && f < 8 && r >= 0 && r < 8; }

}  // namespace

void init_bitboards() {
  uint64_t seed = 0x4D6170696E677561ULL;  // "Mapingua"
  for (auto& row : ZobristPiece)
    for (uint64_t& k : row) k = splitmix64(seed);
  ZobristSide = splitmix64(seed);
  for (uint64_t& k : ZobristCastle) k = splitmix64(seed);
  for (uint64_t& k : ZobristEp) k = splitmix64(seed);

  static const int KNIGHT_JUMPS[8][2] = {{1, 2}, {2, 1}, {2, -1}, {1, -2},
                                         {-1, -2}, {-2, -1}, {-2, 1}, {-1, 2}};

  for (Square s = 0; s < 64; ++s) {
    const int f = file_of(s), r = rank_of(s);

    for (int d = 0; d < DIR_NB; ++d) {
      Bitboard ray = 0;
      for (int ff = f + DF[d], rr = r + DR[d]; on_board(ff, rr); ff += DF[d], rr += DR[d])
        ray |= bit(make_square(ff, rr));
      Rays[d][s] = ray;
    }

    Bitboard knight = 0, king = 0;
    for (const auto& j : KNIGHT_JUMPS)
      if (on_board(f + j[0], r + j[1])) knight |= bit(make_square(f + j[0], r + j[1]));
    for (int d = 0; d < DIR_NB; ++d)
      if (on_board(f + DF[d], r + DR[d])) king |= bit(make_square(f + DF[d], r + DR[d]));
    KnightAttacks[s] = knight;
    KingAttacks[s] = king;

    Bitboard white_pawn = 0, black_pawn = 0;
    for (int df : {-1, 1}) {
      if (on_board(f + df, r + 1)) white_pawn |= bit(make_square(f + df, r + 1));
      if (on_board(f + df, r - 1)) black_pawn |= bit(make_square(f + df, r - 1));
    }
    PawnAttacks[WHITE][s] = white_pawn;
    PawnAttacks[BLACK][s] = black_pawn;
  }

  // Between e Line: andando em cada direção a partir de cada casa.
  for (Square a = 0; a < 64; ++a) {
    const int f = file_of(a), r = rank_of(a);
    for (int d = 0; d < DIR_NB; ++d) {
      const Bitboard line = Rays[d][a] | Rays[(d + 4) % DIR_NB][a] | bit(a);
      Bitboard between = 0;
      for (int ff = f + DF[d], rr = r + DR[d]; on_board(ff, rr); ff += DF[d], rr += DR[d]) {
        const Square b = make_square(ff, rr);
        Between[a][b] = between;
        Line[a][b] = line;
        between |= bit(b);
      }
    }
  }
}

}  // namespace chess
