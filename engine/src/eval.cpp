#include "eval.h"

#include <algorithm>

#include "eval_params.h"

namespace chess {

namespace {

// Contribuição de cada tipo de peça para a fase do jogo: 24 = meio-jogo completo, 0 = só reis e peões.
constexpr int PHASE[7] = {0, 0, 1, 1, 2, 4, 0};

}  // namespace

int evaluate(const Position& pos) {
  int mg = 0, eg = 0;  // do ponto de vista das brancas
  int phase = 0;

  for (int c = 0; c < 2; ++c) {
    const Color color = Color(c);
    const int sign = color == WHITE ? 1 : -1;
    const int mirror = color == WHITE ? 0 : 56;  // as pretas leem a tabela espelhada

    for (int pt = PAWN; pt <= KING; ++pt) {
      Bitboard pcs = pos.pieces(color, PieceType(pt));
      while (pcs) {
        const Square s = pop_lsb(pcs) ^ mirror;
        mg += sign * EVAL_MG[pt - 1][s];
        eg += sign * EVAL_EG[pt - 1][s];
        phase += PHASE[pt];
      }
    }
  }

  phase = std::min(phase, 24);
  const int score = (mg * phase + eg * (24 - phase)) / 24;

  return (pos.side_to_move() == WHITE ? score : -score) + EVAL_TEMPO;
}

}  // namespace chess
