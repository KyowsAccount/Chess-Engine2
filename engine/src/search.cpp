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
  const Clock::time_point start = limits.start;

  uint64_t nodes = 0;
  bool aborted = false;
  bool can_abort = false;  // a profundidade 1 sempre termina, para existir um lance

  Move pv[MAX_PLY][MAX_PLY];  // pv[ply][ply...] é a melhor linha a partir de ply
  int pv_len[MAX_PLY] = {};
  Move prev_pv[MAX_PLY];  // melhor linha da iteração anterior, tentada primeiro
  int prev_pv_len = 0;

  // MultiPV: lances da raiz já escolhidos como linhas 1..k-1 nesta iteração.
  // A linha k é a melhor entre os lances que sobram.
  Move excluded[256];
  int excluded_count = 0;

  Searcher(Position& p, const Limits& l, std::atomic<bool>& s) : pos(p), limits(l), stop(s) {}

  int64_t elapsed_us() const {
    return std::chrono::duration_cast<std::chrono::microseconds>(Clock::now() - start).count();
  }

  bool is_excluded(Move m) const {
    for (int i = 0; i < excluded_count; ++i)
      if (excluded[i] == m) return true;
    return false;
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
      if (ply == 0 && is_excluded(m)) continue;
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
  const int lines = std::max(1, std::min(limits.multipv, root.count));  // nunca mais linhas que lances

  struct Line {
    Move move;
    int score;
    std::vector<Move> pv;
  };
  std::vector<Line> previous;  // linhas da iteração anterior

  for (int depth = 1; depth <= max_depth; ++depth) {
    if (depth > 1 && stop.load(std::memory_order_relaxed)) break;  // "stop" já chegou
    s.can_abort = depth > 1;

    // Linha k = melhor lance da raiz entre os que não foram escolhidos nas linhas 1..k-1.
    std::vector<Line> current;
    s.excluded_count = 0;
    for (int k = 0; k < lines; ++k) {
      s.prev_pv_len = 0;
      if (k < int(previous.size())) {
        s.prev_pv_len = int(previous[k].pv.size());
        for (int i = 0; i < s.prev_pv_len; ++i) s.prev_pv[i] = previous[k].pv[i];
      }
      const int score = s.negamax(depth, -VALUE_INF, VALUE_INF, 0, depth > 1);
      if (s.aborted) break;
      current.push_back({s.pv[0][0], score, std::vector<Move>(s.pv[0], s.pv[0] + s.pv_len[0])});
      s.excluded[s.excluded_count++] = s.pv[0][0];
    }
    if (s.aborted) break;  // iteração incompleta: fica com a anterior inteira

    std::stable_sort(current.begin(), current.end(),
                     [](const Line& a, const Line& b) { return a.score > b.score; });

    result.best = current[0].move;
    result.score = current[0].score;
    result.depth = depth;
    result.nodes = s.nodes;
    previous = current;

    if (on_info) {
      for (int k = 0; k < lines; ++k) {
        SearchInfo info;
        info.depth = depth;
        info.multipv = k + 1;
        info.score = current[k].score;
        info.nodes = s.nodes;
        info.time_ms = s.elapsed_us() / 1000;
        info.pv = current[k].pv;
        on_info(info);
      }
    }

    if (limits.soft_us > 0) {
      if (root.count == 1) break;                                  // lance único: não gasta tempo
      if (s.elapsed_us() * 5 >= limits.soft_us * 2) break;         // a próxima iteração custa ~4x
    }
    // Mate provado encerra a busca, mas só com uma linha: com MultiPV as outras linhas ainda interessam.
    if (lines == 1 && std::abs(result.score) >= VALUE_MATE - depth) break;
  }

  result.nodes = s.nodes;
  return result;
}

}  // namespace chess
