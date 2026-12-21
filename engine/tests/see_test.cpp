// Position::see: resultado material da troca inteira na casa do lance. Os valores esperados foram calculados à mão
// com peão 100, cavalo e bispo 300, torre 500, dama 900.
#include <cstdio>
#include <string>

#include "../src/bitboard.h"
#include "../src/movegen.h"
#include "../src/position.h"

using namespace chess;

int main() {
  init_bitboards();
  struct Case { const char* what; const char* fen; const char* move; int want; };
  const Case cases[] = {
      {"torre toma peão solto", "1k1r4/1pp4p/p7/4p3/8/P5P1/1PP4P/2K1R3 w - - 0 1", "e1e5", 100},
      {"cavalo toma peão muito defendido", "1k1r3q/1ppn3p/p4b2/4p3/8/P2N2P1/1PP1R1BP/2K1Q3 w - - 0 1", "d3e5", -200},
      {"cavalo toma dama solta", "4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1", "c3d5", 900},
      {"peão troca por peão", "4k3/8/4p3/3p4/4P3/8/8/4K3 w - - 0 1", "e4d5", 0},
      {"dama toma peão defendido", "4k3/8/4p3/3p4/8/8/8/3QK3 w - - 0 1", "d1d5", -800},
      {"torres dobradas: a de trás conta", "4k3/3r4/8/3p4/8/8/3R4/3RK3 w - - 0 1", "d2d5", 100},
      {"o rei não recaptura casa ainda defendida", "3k4/3p4/8/8/8/8/3Q4/3RK3 w - - 0 1", "d2d7", 100},
      {"en passant", "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", "e5d6", 100},
      {"promoção sem ninguém olhando", "4k3/P7/8/8/8/8/8/4K3 w - - 0 1", "a7a8q", 800},
  };
  int failures = 0;
  for (const Case& c : cases) {
    Position pos;
    if (!pos.set_fen(c.fen)) {
      std::printf("ERRO %s: FEN recusado\n", c.what);
      ++failures;
      continue;
    }
    MoveList list;
    generate_legal(pos, list);
    Move found;
    for (const Move m : list)
      if (move_to_uci(m) == c.move) found = m;
    if (found.data == 0) {
      std::printf("ERRO %s: lance %s nao e legal\n", c.what, c.move);
      ++failures;
      continue;
    }
    const int got = pos.see(found);
    if (got != c.want) {
      std::printf("ERRO %s: obtido %d, esperado %d\n", c.what, got, c.want);
      ++failures;
    }
  }
  std::printf("see_test: %d falha(s)\n", failures);
  return failures ? 1 : 0;
}
