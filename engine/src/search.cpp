#include "search.h"

#include <algorithm>
#include <chrono>
#include <cstdlib>

#include "eval.h"
#include "movegen.h"

namespace chess {

namespace {

using Clock = std::chrono::steady_clock;  // monotônico: só serve para medir duração

// Valor de cada tipo de peça só para ordenar lances (peão=1 ... rei=10).
constexpr int ORDER_VALUE[7] = {0, 1, 3, 3, 5, 9, 10};

struct Searcher {
  Position& pos;
  const Limits& limits;
  std::atomic<bool>& stop;
  const Clock::time_point start = Clock::now();

  uint64_t nodes = 0;
  bool aborted = false;
  bool can_abort = false;  // a profundidade 1 sempre termina, para existir um lance

  Move pv[MAX_PLY][MAX_PLY];  // pv[ply][ply...] é a melhor linha a partir de ply
  int pv_len[MAX_PLY] = {};
  Move prev_pv[MAX_PLY];  // melhor linha da iteração anterior, tentada primeiro
  int prev_pv_len = 0;

  Searcher(Position& p, const Limits& l, std::atomic<bool>& s) : pos(p), limits(l), stop(s) {}

  int64_t elapsed_us() const {
    return std::chrono::duration_cast<std::chrono::microseconds>(Clock::now() - start).count();
  }

  // Chamada a cada ~1000 nós: ler o relógio toda hora custaria caro.
  void check_abort() {
    if (!can_abort) return;
    if (stop.load(std::memory_order_relaxed) ||
        (limits.hard_us > 0 && elapsed_us() >= limits.hard_us))
      aborted = true;
  }

  // Ordenação: lance da iteração anterior, depois capturas (maior vítima, menor
  // atacante primeiro) e promoções, depois o resto.
  int order_score(Move m, Move pv_move) const {
    if (m == pv_move) return 1'000'000;
    int s = 0;
    if (m.is_capture()) {
      const PieceType victim = m.flags() == EP_CAPTURE ? PAWN : type_of(pos.piece_on(m.to()));
      s += 10'000 + 100 * ORDER_VALUE[victim] - ORDER_VALUE[type_of(pos.piece_on(m.from()))];
    }
    if (m.is_promotion()) s += 9'000 + 100 * ORDER_VALUE[m.promotion_type()];
    return s;
  }

  // Troca para a posição i o lance de maior pontuação entre i e o fim.
  static void pick_best(MoveList& list, int* scores, int i) {
    int best = i;
    for (int j = i + 1; j < list.count; ++j)
      if (scores[j] > scores[best]) best = j;
    std::swap(list.moves[i], list.moves[best]);
    std::swap(scores[i], scores[best]);
  }

  // Só capturas e promoções, até a posição "ficar quieta". Sem isso a avaliação
  // pararia no meio de uma troca e veria a dama sendo capturada de graça.
  int quiescence(int alpha, int beta, int ply) {
    if ((++nodes & 1023) == 0) check_abort();
    if (aborted) return 0;

    const int stand_pat = evaluate(pos);  // "não capturar" é sempre uma opção
    if (ply >= MAX_PLY - 1 || stand_pat >= beta) return stand_pat;
    alpha = std::max(alpha, stand_pat);

    MoveList list;
    generate_legal(pos, list);
    int scores[256];
    int n = 0;
    for (int i = 0; i < list.count; ++i) {
      const Move m = list.moves[i];
      if (m.is_capture() || m.is_promotion()) {
        list.moves[n] = m;
        scores[n++] = order_score(m, Move());
      }
    }
    list.count = n;

    int best = stand_pat;
    StateInfo st;
    for (int i = 0; i < list.count; ++i) {
      pick_best(list, scores, i);
      const Move m = list.moves[i];
      pos.do_move(m, st);
      const int score = -quiescence(-beta, -alpha, ply + 1);
      pos.undo_move(m, st);
      if (aborted) return 0;
      if (score > best) {
        best = score;
        alpha = std::max(alpha, score);
        if (alpha >= beta) break;
      }
    }
    return best;
  }

  int negamax(int depth, int alpha, int beta, int ply, bool on_pv) {
    pv_len[ply] = ply;
    if (ply >= MAX_PLY - 1) return evaluate(pos);
    if (depth <= 0) return quiescence(alpha, beta, ply);

    if ((++nodes & 1023) == 0) check_abort();
    if (aborted) return 0;

    MoveList list;
    generate_legal(pos, list);
    if (list.count == 0) return pos.in_check() ? -VALUE_MATE + ply : 0;  // mate ou afogamento

    const Move pv_move = (on_pv && ply < prev_pv_len) ? prev_pv[ply] : Move();
    int scores[256];
    for (int i = 0; i < list.count; ++i) scores[i] = order_score(list.moves[i], pv_move);

    int best = -VALUE_INF;
    StateInfo st;
    for (int i = 0; i < list.count; ++i) {
      pick_best(list, scores, i);
      const Move m = list.moves[i];
      pos.do_move(m, st);
      const int score = -negamax(depth - 1, -beta, -alpha, ply + 1, on_pv && m == pv_move);
      pos.undo_move(m, st);
      if (aborted) return 0;

      if (score > best) {
        best = score;
        if (score > alpha) {
          alpha = score;
          pv[ply][ply] = m;
          for (int j = ply + 1; j < pv_len[ply + 1]; ++j) pv[ply][j] = pv[ply + 1][j];
          pv_len[ply] = pv_len[ply + 1];
          if (alpha >= beta) break;
        }
      }
    }
    return best;
  }
};

}  // namespace

SearchResult search(Position& pos, const Limits& limits, std::atomic<bool>& stop,
                    const InfoCallback& on_info) {
  SearchResult result;

  MoveList root;
  generate_legal(pos, root);
  if (root.count == 0) return result;
  result.best = root.moves[0];  // plano B: se nada terminar, ainda é um lance legal

  Searcher s(pos, limits, stop);
  const int max_depth = std::min(limits.max_depth, MAX_PLY - 1);

  for (int depth = 1; depth <= max_depth; ++depth) {
    s.can_abort = depth > 1;
    const int score = s.negamax(depth, -VALUE_INF, VALUE_INF, 0, depth > 1);
    if (s.aborted) break;  // iteração incompleta: fica com a anterior

    result.best = s.pv[0][0];
    result.score = score;
    result.depth = depth;
    result.nodes = s.nodes;

    s.prev_pv_len = s.pv_len[0];
    for (int i = 0; i < s.prev_pv_len; ++i) s.prev_pv[i] = s.pv[0][i];

    if (on_info) {
      SearchInfo info{depth, score, s.nodes, s.elapsed_us() / 1000, {}};
      info.pv.assign(s.pv[0], s.pv[0] + s.pv_len[0]);
      on_info(info);
    }

    if (limits.soft_us > 0) {
      if (root.count == 1) break;                                  // lance único: não gasta tempo
      if (s.elapsed_us() * 5 >= limits.soft_us * 2) break;         // a próxima iteração custa ~4x
    }
    if (std::abs(score) >= VALUE_MATE - depth) break;              // mate já provado
  }

  result.nodes = s.nodes;
  return result;
}

}  // namespace chess
