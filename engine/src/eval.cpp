#include "eval.h"

#include <algorithm>

namespace chess {

namespace {

constexpr int MATERIAL[7] = {0, 100, 320, 330, 500, 900, 0};

// Valor posicional de cada peça em cada casa, do ponto de vista da própria cor.
// Em vez de copiar tabelas publicadas, os valores saem de fórmulas simples:
// "centralidade" (0 nos cantos até 6 no centro) e avanço do peão.
int pst[2][7][64];
int king_endgame[2][64];

}  // namespace

void init_eval() {
  for (int c = 0; c < 2; ++c) {
    for (Square s = 0; s < 64; ++s) {
      const int f = file_of(s), r = rank_of(s);
      const int rr = c == WHITE ? r : 7 - r;  // fileira vista da cor (0 = própria base)
      const int cf = std::min(f, 7 - f);
      const int centrality = cf + std::min(r, 7 - r);

      pst[c][PAWN][s] = (rr - 1) * (4 + 2 * cf); // avançar vale, e mais ainda nas colunas centrais
      pst[c][KNIGHT][s] = 8 * centrality - 24;   // cavalo na borda é ruim
      pst[c][BISHOP][s] = 4 * centrality - 12;
      pst[c][ROOK][s] = rr == 6 ? 15 : 0;        // torre na sétima fileira
      pst[c][QUEEN][s] = 2 * centrality - 6;
      pst[c][KING][s] = -12 * rr - 8 * cf;       // meio-jogo: rei em casa e fora do centro
      king_endgame[c][s] = 8 * centrality;       // final: rei ativo, no centro
    }
  }
}

int evaluate(const Position& pos) {
  int score = 0;       // do ponto de vista das brancas
  int phase = 0;       // 24 = meio-jogo completo, 0 = só reis e peões
  int king_mg = 0, king_eg = 0;

  for (int c = 0; c < 2; ++c) {
    const Color color = Color(c);
    const int sign = color == WHITE ? 1 : -1;
    int side = 0;

    for (PieceType pt : {PAWN, KNIGHT, BISHOP, ROOK, QUEEN}) {
      Bitboard pcs = pos.pieces(color, pt);
      while (pcs) {
        const Square s = pop_lsb(pcs);
        side += MATERIAL[pt] + pst[c][pt][s];
        phase += pt == QUEEN ? 4 : pt == ROOK ? 2 : pt == PAWN ? 0 : 1;
      }
    }
    const Square k = pos.king_square(color);
    king_mg += sign * pst[c][KING][k];
    king_eg += sign * king_endgame[c][k];
    score += sign * side;
  }

  phase = std::min(phase, 24);
  score += (king_mg * phase + king_eg * (24 - phase)) / 24;

  return pos.side_to_move() == WHITE ? score : -score;
}

}  // namespace chess
