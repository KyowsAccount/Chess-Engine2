// Ataques de torre, bispo e dama contra uma varredura casa a casa que não usa nada do bitboard.cpp: todas as combinações de
// ocupação dos raios (pontas incluídas), com o resto do tabuleiro vazio e cheio. Vale para o magic e para o PEXT/PDEP.
// O .cpp entra aqui dentro para o teste enxergar a tabela, que é interna dele.
#include "../src/bitboard.cpp"

#include <cstdio>

using namespace chess;

#ifdef CHESS_BMI2
static_assert(sizeof(slider_table) == 215296, "tabela de 16 bits");
#else
static_assert(sizeof(slider_table) == 861184, "tabela de 64 bits");
#endif

static Bitboard scan(Square s, bool rook, Bitboard occ) {
  Bitboard attacks = 0;
  for (int df = -1; df <= 1; ++df)
    for (int dr = -1; dr <= 1; ++dr) {
      if ((df == 0 && dr == 0) || (df == 0 || dr == 0) != rook) continue;
      for (int f = s % 8 + df, r = s / 8 + dr; f >= 0 && f < 8 && r >= 0 && r < 8; f += df, r += dr) {
        const Bitboard b = 1ULL << (8 * r + f);
        attacks |= b;
        if (occ & b) break;
      }
    }
  return attacks;
}

int main() {
  init_bitboards();
  int cases = 0;
  for (const bool rook : {true, false})
    for (Square s = 0; s < 64; ++s) {
      const Bitboard rays = scan(s, rook, 0);
      Bitboard occ = 0;
      do {
        const Bitboard expected = scan(s, rook, occ);
        for (const Bitboard full : {occ, occ | ~rays}) {
          const Bitboard got = rook ? rook_attacks(s, full) : bishop_attacks(s, full);
          if (got != expected || queen_attacks(s, full) != (expected | scan(s, !rook, full))) {
            std::printf("ERRO: %s na casa %d, ocupacao %016llx\n", rook ? "torre" : "bispo", s, (unsigned long long)full);
            return 1;
          }
        }
        ++cases;
        occ = (occ - rays) & rays;
      } while (occ);
    }
  std::printf("ataques: %d ocupacoes conferidas, tabela de %zu bytes\n", cases, sizeof(slider_table));
  return cases == 1119744 ? 0 : 1;
}
