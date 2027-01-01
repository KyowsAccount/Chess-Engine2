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
Magic RookMagics[64];
Magic BishopMagics[64];

namespace {

#ifndef CHESS_BMI2
// Achados por busca aleatória de semente fixa; qualquer número errado aparece no perft.
constexpr Bitboard RookMagicNumbers[64] = {
    0x3080004004603088ULL, 0x8080200082400094ULL, 0x0280200008100080ULL, 0x8180048008011000ULL,
    0x0100080010050002ULL, 0x020008A110120004ULL, 0x9100010004288200ULL, 0x2100010000218052ULL,
    0x0000800080B44004ULL, 0x2A09002302400184ULL, 0x0009001102A00040ULL, 0x0001002090040900ULL,
    0x0008800400880080ULL, 0x080A001014884200ULL, 0x0424001A30040948ULL, 0x040100008061000AULL,
    0x1040018000204880ULL, 0xD005404000201000ULL, 0x0007050040200050ULL, 0x000122000A001040ULL,
    0x0806020010201804ULL, 0xC102808042001400ULL, 0x02401C0002080110ULL, 0x0020020021004484ULL,
    0x4009C00080008020ULL, 0x0011008500400960ULL, 0x004500C300102000ULL, 0x8490008080280050ULL,
    0x0050840080800800ULL, 0x0004040080800200ULL, 0x2000888400021001ULL, 0x2018848200004421ULL,
    0x0000804000800832ULL, 0x0030042018400040ULL, 0x8024423202002382ULL, 0x3051100081802800ULL,
    0x4006640080804800ULL, 0x000D802A00802400ULL, 0x0041080224008910ULL, 0x0812440082003041ULL,
    0x0100884016608000ULL, 0x4060004000828028ULL, 0x08A0030210410020ULL, 0x0000080010008080ULL,
    0x8108048801010010ULL, 0x008A001804220010ULL, 0x0020C81E41340050ULL, 0x9000040040920001ULL,
    0x60800420014011C0ULL, 0x0200C30208208200ULL, 0x2604116005410100ULL, 0x0880300080080080ULL,
    0x8200040058008180ULL, 0x01000400803A0080ULL, 0x100801104208A400ULL, 0x0001000140820300ULL,
    0x2108104900800061ULL, 0x000420C002110289ULL, 0x04CA9A0280401022ULL, 0x0200890430010021ULL,
    0x0342000448112062ULL, 0x0021002400181601ULL, 0x3000104091020804ULL, 0x0801002043040082ULL,
};
constexpr Bitboard BishopMagicNumbers[64] = {
    0x8040104892809080ULL, 0x2508020814C11120ULL, 0x8008080040880000ULL, 0x0044440380020800ULL,
    0x0819104008610100ULL, 0x0001012050022008ULL, 0x02020A0120180400ULL, 0x0022011402024202ULL,
    0x0004501010008080ULL, 0x0054020C4802014CULL, 0x0400100410822100ULL, 0x0000080859004010ULL,
    0x0080011040000008ULL, 0x0040011008040C02ULL, 0x000002020A200400ULL, 0x8000420080841011ULL,
    0x0C0A000420040400ULL, 0x100A000418024405ULL, 0xC002001000220C20ULL, 0x8038080304110084ULL,
    0x0A020084030C0010ULL, 0x0000200202900801ULL, 0x0042181108110428ULL, 0x200A020080410800ULL,
    0x8020492821420401ULL, 0x0010080004080080ULL, 0x8252024028028408ULL, 0x00C8048008020004ULL,
    0x002084000B812000ULL, 0x6808420009010120ULL, 0x080A140002012104ULL, 0x1006202214440208ULL,
    0x00084B3000C00410ULL, 0x0810900420910400ULL, 0x0088109008080042ULL, 0x0000220082080080ULL,
    0x0C08504040440100ULL, 0x1022018204410800ULL, 0x5541840400008A00ULL, 0x4028008480130842ULL,
    0x0200C42020E00800ULL, 0x0504010802080800ULL, 0x01A0201048001008ULL, 0x0102102013010800ULL,
    0x08A1108200900200ULL, 0x0004040802000030ULL, 0x4290041084120080ULL, 0x144408504C410300ULL,
    0x1004010490840100ULL, 0x4501240208140808ULL, 0x0127010086900000ULL, 0x0200000020880032ULL,
    0xA000105002020010ULL, 0x2040E0A002848000ULL, 0x8A84080808008000ULL, 0x4050870114008808ULL,
    0x000040C800982020ULL, 0x1092020047080800ULL, 0x20060A010861100AULL, 0x0000802421840402ULL,
    0x0024880040429200ULL, 0x0020820408108100ULL, 0x0800842006020621ULL, 0x005002080104BA00ULL,
};

#endif

#ifdef CHESS_BMI2
using SliderEntry = uint16_t;  // torre alcança até 14 casas e bispo até 13: cabem em 16 bits
#else
using SliderEntry = Bitboard;
#endif
SliderEntry slider_table[102400 + 5248];  // torres e bispos: a soma de 2^(casas que barram) das 64 casas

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

  // Tabelas das deslizantes: para cada casa, todas as combinações de bloqueadores.
  SliderEntry* next = slider_table;
  for (const bool rook : {true, false}) {
    for (Square sqr = 0; sqr < 64; ++sqr) {
      const auto by_rays = [rook, sqr](Bitboard occ) {
        Bitboard a = 0;
        for (const int d : {NORTH, EAST, SOUTH, WEST}) a |= ray_attacks(rook ? d : d + 1, sqr, occ);  // +1 = a diagonal ao lado
        return a;
      };
      // Um bloqueador na borda não esconde casa nenhuma, então não entra no índice.
      const Bitboard edges = ((0xFF000000000000FFULL) & ~(0xFFULL << (8 * rank_of(sqr)))) |
                             ((0x8181818181818181ULL) & ~(0x0101010101010101ULL << file_of(sqr)));
      Magic& m = rook ? RookMagics[sqr] : BishopMagics[sqr];
      m.mask = by_rays(0) & ~edges;
#ifdef CHESS_BMI2
      m.rays = by_rays(0);
#else
      m.magic = rook ? RookMagicNumbers[sqr] : BishopMagicNumbers[sqr];
      m.shift = 64 - popcount(m.mask);
#endif
      m.table = next;
      Bitboard occ = 0;
      do {
#ifdef CHESS_BMI2
        next[_pext_u64(occ, m.mask)] = static_cast<uint16_t>(_pext_u64(by_rays(occ), m.rays));
#else
        next[(occ * m.magic) >> m.shift] = by_rays(occ);
#endif
        occ = (occ - m.mask) & m.mask;  // próxima combinação das casas da máscara
      } while (occ);
      next += 1 << popcount(m.mask);
    }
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
