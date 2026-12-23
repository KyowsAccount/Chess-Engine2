#include "eval.h"

#include <algorithm>

#include "eval_params.h"

namespace chess {

static_assert(EVAL_TERMS == 16, "eval_params.h tem 16 pesos extras");

namespace {

// Contribuição de cada tipo de peça para a fase do jogo: 24 = meio-jogo completo, 0 = só reis e peões.
constexpr int PHASE[7] = {0, 0, 1, 1, 2, 4, 0};

constexpr Bitboard FILE_A = 0x0101010101010101ULL;
constexpr Bitboard FILE_H = FILE_A << 7;
constexpr Bitboard file_bb(int f) { return FILE_A << f; }
constexpr Bitboard rank_bb(int r) { return 0xFFULL << (8 * r); }
constexpr Bitboard adjacent_files(int f) { return (f > 0 ? file_bb(f - 1) : 0) | (f < 7 ? file_bb(f + 1) : 0); }

// Para cada cor e casa: as casas à frente (mesma coluna e vizinhas) onde um peão adversário impede o peão de ser "passado".
struct PassedMasks {
  Bitboard mask[2][64];
  PassedMasks() {
    for (int s = 0; s < 64; ++s) {
      const int f = s & 7, r = s >> 3;
      const Bitboard cols = file_bb(f) | adjacent_files(f);
      Bitboard white = 0, black = 0;
      for (int rr = r + 1; rr < 8; ++rr) white |= rank_bb(rr);
      for (int rr = r - 1; rr >= 0; --rr) black |= rank_bb(rr);
      mask[WHITE][s] = cols & white;
      mask[BLACK][s] = cols & black;
    }
  }
};
const PassedMasks PASSED;

// Os "coletores": a MESMA função de termos serve para pontuar (ScoreSink) e para contar (CountSink, usado pelo ajuste da avaliação),
// então o que o ajuste aprende é exatamente o que o motor calcula.
struct ScoreSink {
  int mg = 0, eg = 0;
  void psq(int pt, int sq, int sign) { mg += sign * EVAL_MG[pt][sq]; eg += sign * EVAL_EG[pt][sq]; }
  void extra(int id, int n) { mg += n * EVAL_EXTRA_MG[id]; eg += n * EVAL_EXTRA_EG[id]; }
};
struct CountSink {
  int counts[EVAL_TERMS] = {};
  void psq(int, int, int) {}
  void extra(int id, int n) { counts[id] += n; }
};

// Devolve a fase (0 a 24, sem o limite).
template <class Sink>
int terms(const Position& pos, Sink& sink) {
  const Bitboard occ = pos.occupied();
  int phase = 0;

  for (int c = 0; c < 2; ++c) {
    const Color color = Color(c), enemy = ~color;
    const int sign = color == WHITE ? 1 : -1;
    const int mirror = color == WHITE ? 0 : 56;  // as pretas leem a tabela espelhada
    const Bitboard own_pawns = pos.pieces(color, PAWN), enemy_pawns = pos.pieces(enemy, PAWN);
    const Bitboard all_pawns = own_pawns | enemy_pawns;
    const Bitboard own_all = pos.pieces(color);
    // casas atacadas por peões adversários
    const Bitboard enemy_pawn_att = enemy == WHITE
        ? (((enemy_pawns << 7) & ~FILE_H) | ((enemy_pawns << 9) & ~FILE_A))
        : (((enemy_pawns >> 7) & ~FILE_A) | ((enemy_pawns >> 9) & ~FILE_H));
    const Bitboard mobility_ok = ~own_all & ~enemy_pawn_att;

    for (int pt = PAWN; pt <= KING; ++pt) {
      Bitboard pcs = pos.pieces(color, PieceType(pt));
      while (pcs) {
        const Square s = pop_lsb(pcs);
        sink.psq(pt - 1, s ^ mirror, sign);
        phase += PHASE[pt];
        switch (pt) {
          case KNIGHT: sink.extra(MOB_KNIGHT, sign * popcount(KnightAttacks[s] & mobility_ok)); break;
          case BISHOP: sink.extra(MOB_BISHOP, sign * popcount(bishop_attacks(s, occ) & mobility_ok)); break;
          case ROOK: {
            sink.extra(MOB_ROOK, sign * popcount(rook_attacks(s, occ) & mobility_ok));
            const Bitboard col = file_bb(file_of(s));
            if (!(all_pawns & col)) sink.extra(ROOK_OPEN, sign);
            else if (!(own_pawns & col)) sink.extra(ROOK_SEMI, sign);
            break;
          }
          case QUEEN: sink.extra(MOB_QUEEN, sign * popcount(queen_attacks(s, occ) & mobility_ok)); break;
          default: break;
        }
      }
    }

    if (popcount(pos.pieces(color, BISHOP)) >= 2) sink.extra(BISHOP_PAIR, sign);

    for (int f = 0; f < 8; ++f) {
      const int n = popcount(own_pawns & file_bb(f));
      if (n > 1) sink.extra(DOUBLED_PAWN, sign * (n - 1));
    }
    Bitboard pawns = own_pawns;
    while (pawns) {
      const Square s = pop_lsb(pawns);
      if (!(adjacent_files(file_of(s)) & own_pawns)) sink.extra(ISOLATED_PAWN, sign);
      if (!(PASSED.mask[color][s] & enemy_pawns)) {
        const int rel = color == WHITE ? rank_of(s) : 7 - rank_of(s);  // 1 a 6
        if (rel >= 1 && rel <= 6) sink.extra(PASSED_2 + (rel - 1), sign);
      }
    }

    const Square ks = pos.king_square(color);
    const int kr = rank_of(ks);
    Bitboard ahead = 0;
    for (int d = 1; d <= 2; ++d) {
      const int rr = color == WHITE ? kr + d : kr - d;
      if (rr >= 0 && rr < 8) ahead |= rank_bb(rr);
    }
    sink.extra(KING_SHIELD, sign * popcount(own_pawns & ahead & (file_bb(file_of(ks)) | adjacent_files(file_of(ks)))));
  }
  return phase;
}

}  // namespace

int evaluate(const Position& pos) {
  if (const nnue::Network* net = pos.net()) return net->evaluate(pos.accumulator(), pos.side_to_move());  // ADR 0005
  ScoreSink sink;
  const int phase = std::min(terms(pos, sink), 24);
  const int score = (sink.mg * phase + sink.eg * (24 - phase)) / 24;
  return (pos.side_to_move() == WHITE ? score : -score) + EVAL_TEMPO;
}

void eval_term_counts(const Position& pos, int counts[EVAL_TERMS]) {
  CountSink sink;
  terms(pos, sink);
  std::copy(sink.counts, sink.counts + EVAL_TERMS, counts);
}

}  // namespace chess
