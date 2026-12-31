#include "search.h"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdlib>
#include <memory>
#include <vector>

#include "eval.h"
#include "history.h"
#include "movegen.h"

namespace chess {

namespace {

using Clock = std::chrono::steady_clock;  // monotônico: só serve para medir duração

// ---------------------------------------------------------------------------
// Tabela de transposição. Cada entrada guarda, para uma posição (pela chave Zobrist), o que a busca descobriu: o melhor
// lance, a pontuação e se ela é exata ou só um limite. Uma posição alcançada por outro caminho reaproveita isso.
// ---------------------------------------------------------------------------
enum Bound : uint8_t { BOUND_UPPER = 1, BOUND_LOWER = 2, BOUND_EXACT = 3 };

struct TTEntry {
  uint64_t key;
  int16_t score;
  uint16_t move;
  int8_t depth;
  uint8_t bound;
  uint8_t epoch;  // vale só se for igual ao epoch da tabela: tt_clear() só soma 1, sem apagar nada
  uint8_t age;    // qual busca gravou; entradas de buscas antigas podem ser substituídas
};
static_assert(sizeof(TTEntry) == 16, "a entrada da tabela deve ter 16 bytes");

class TranspositionTable {
 public:
  void resize(int megabytes) {
    uint64_t entries = uint64_t(std::max(1, megabytes)) * 1024 * 1024 / sizeof(TTEntry);
    uint64_t pow2 = 1024;
    while (pow2 * 2 <= entries) pow2 *= 2;
    // calloc: o sistema entrega páginas já zeradas (epoch 0 = vazia) sem percorrê-las, então a troca não atrasa o
    // "readyok" com o computador ocupado. A tabela antiga sai antes, e diminuir o Hash devolve a memória.
    table_.reset();
    while (!(table_ = Table(static_cast<TTEntry*>(std::calloc(pow2, sizeof(TTEntry))))) && pow2 > 1024) pow2 /= 2;
    if (!table_) std::abort();
    mask_ = pow2 - 1;
    epoch_ = 1;
  }

  void clear() {
    ensure();
    if (++epoch_ == 0) {  // deu a volta nos 256 valores: entradas muito antigas voltariam a valer, então apaga de verdade
      std::fill_n(table_.get(), mask_ + 1, TTEntry{});
      epoch_ = 1;
    }
  }

  void new_search(bool same_root) { ensure(); if (!same_root) ++age_; }  // ver Limits::same_root

  bool probe(uint64_t key, TTEntry& out) const {
    const TTEntry& e = table_[key & mask_];
    if (e.epoch != epoch_ || e.key != key) return false;
    out = e;
    return true;
  }

  void store(uint64_t key, int depth, int score, Bound bound, Move move) {
    TTEntry& e = table_[key & mask_];
    const bool valid = e.epoch == epoch_;
    const bool same = valid && e.key == key;
    // Substitui se a casa está livre, se é a mesma posição, se a entrada é de uma busca antiga ou se esta é tão funda
    // quanto a guardada. Uma posição já gravada nesta busca com mais profundidade não é trocada por uma rasa e inexata.
    if (valid && !same && e.age == age_ && depth < e.depth) return;
    if (same && e.age == age_ && depth < e.depth && bound != BOUND_EXACT) return;
    if (same && move.data == 0) move.data = e.move;  // sem lance novo, fica o antigo
    e.key = key;
    e.score = int16_t(score);
    e.move = move.data;
    e.depth = int8_t(std::min(depth, 127));  // a extensão de xeque pode pedir 128
    e.bound = bound;
    e.epoch = epoch_;
    e.age = age_;
  }

 private:
  void ensure() {
    if (!table_) resize(TT_DEFAULT_MB);
  }

  struct Free { void operator()(TTEntry* p) const { std::free(p); } };
  using Table = std::unique_ptr<TTEntry[], Free>;
  Table table_;
  uint64_t mask_ = 0;
  uint8_t epoch_ = 1;
  uint8_t age_ = 0;
};

TranspositionTable g_tt;

// Placar de mate depende da distância até a raiz (VALUE_MATE - ply). Na tabela guarda-se a distância a partir do NÓ,
// para valer em qualquer profundidade em que a posição apareça.
constexpr int MATE_BOUND = VALUE_MATE - MAX_PLY;
int score_to_tt(int score, int ply) {
  if (score >= MATE_BOUND) return score + ply;
  if (score <= -MATE_BOUND) return score - ply;
  return score;
}
int score_from_tt(int score, int ply) {
  if (score >= MATE_BOUND) return score - ply;
  if (score <= -MATE_BOUND) return score + ply;
  return score;
}

// Valor de cada tipo de peça só para ordenar lances (peão=1 ... rei=10).
constexpr int ORDER_VALUE[7] = {0, 1, 3, 3, 5, 9, 10};

// Quietos especiais: acima de qualquer histórico (±HISTORY_MAX) e abaixo de capturas e promoções (ADR 0006).
constexpr int KILLER_1 = 8'000, KILLER_2 = 7'900, COUNTER = 7'800;
// Somados ao histórico de um quieto que dá xeque ou faz garfo (threat_bonus).
constexpr int CHECK_BONUS = 5'000, FORK_BONUS = 6'500;
constexpr int QUIET_MAX = 9'900;  // com o bônus, um quieto ainda vem depois das capturas boas (ADR 0006)

bool is_quiet(Move m) { return !m.is_capture() && !m.is_promotion(); }

// Redução dos lances tardios (LMR): quantos plies a menos, crescendo com o logaritmo da profundidade e da posição do
// lance na ordem.
struct LmrTable {
  int8_t plies[64][64] = {};
  LmrTable() {
    for (int depth = 1; depth < 64; ++depth)
      for (int n = 1; n < 64; ++n) plies[depth][n] = int8_t(0.75 + std::log(depth) * std::log(n) / 2.25);
  }
};
const LmrTable LMR;

struct Searcher {
  Position& pos;
  const Limits& limits;
  std::atomic<bool>& stop;
  const Clock::time_point start = limits.start;

  uint64_t nodes = 0;
  bool aborted = false;

  // Chaves das posições no caminho até o nó atual: primeiro o histórico da partida (antes da raiz), depois a raiz e cada
  // ply da busca. Serve para detectar repetição.
  std::vector<uint64_t> stack;
  int base = 0;  // quantas chaves de histórico há antes da raiz

  Move pv[MAX_PLY][MAX_PLY];  // pv[ply][ply...] é a melhor linha a partir de ply
  int pv_len[MAX_PLY] = {};
  Move prev_pv[MAX_PLY];  // melhor linha da iteração anterior, tentada primeiro
  int prev_pv_len = 0;

  // MultiPV: lances da raiz já escolhidos como linhas 1..k-1 nesta iteração.
  // A linha k é a melhor entre os lances que sobram.
  Move excluded[256];
  int excluded_count = 0;

  // Só para ordenar lances quietos. Nascem vazias a cada busca, então o mesmo "go depth" dá sempre o mesmo resultado.
  Move killers[MAX_PLY][2];          // quietos que causaram corte neste ply
  Move counters[16][64];             // quieto que refutou o lance (peça, destino) do adversário
  int16_t history[2][64][64] = {};   // [cor][origem][destino]
  Move played[MAX_PLY];              // lance feito em cada ply (vazio no lance nulo)
  int evals[MAX_PLY];                // avaliação parada de cada ply (-VALUE_INF em xeque)
  int root_score = 0;                // nota de pv[0], mesmo numa iteração cortada (ver Limits::keep_partial)

  Searcher(Position& p, const Limits& l, std::atomic<bool>& s) : pos(p), limits(l), stop(s) {}

  int64_t elapsed_us() const {
    return std::chrono::duration_cast<std::chrono::microseconds>(Clock::now() - start).count();
  }

  bool is_excluded(Move m) const {
    for (int i = 0; i < excluded_count; ++i)
      if (excluded[i] == m) return true;
    return false;
  }

  // A posição do nó atual já apareceu antes no caminho (na busca ou na partida)? Só olha de dois em dois meios-lances
  // (mesma vez) e só até o último lance irreversível. Dentro da busca uma repetição basta para valer empate: se um lado
  // pode repetir, pode repetir de novo.
  bool is_repetition(int ply) const {
    const int cur = base + ply;
    const int limit = std::max(0, cur - pos.halfmove());
    for (int i = cur - 2; i >= limit; i -= 2)
      if (stack[i] == stack[cur]) return true;
    return false;
  }

  // Chamada a cada ~1000 nós: ler o relógio toda hora custaria caro.
  void check_abort() {
    if (stop.load(std::memory_order_relaxed) ||
        (limits.hard_us > 0 && elapsed_us() >= limits.hard_us) ||
        (limits.max_nodes > 0 && nodes >= limits.max_nodes))
      aborted = true;
  }

  // "go searchmoves": na raiz só entram os lances pedidos (lista vazia = todos).
  bool root_allowed(Move m) const {
    return limits.searchmoves.empty() ||
           std::find(limits.searchmoves.begin(), limits.searchmoves.end(), m) != limits.searchmoves.end();
  }

  // Lance quieto que cria problema: dá xeque direto, ou a peça passa a atacar duas coisas que valem mais que ela ou o
  // rei (garfo). Só conta se a peça não cai na casa de destino (SEE). Serve para olhar esses lances antes dos outros.
  int threat_bonus(Move m) const {
    const Color us = pos.side_to_move(), them = ~us;
    const PieceType pt = type_of(pos.piece_on(m.from()));
    const Square to = m.to();
    const Bitboard occ = (pos.occupied() ^ bit(m.from())) | bit(to);
    Bitboard hits = 0;
    switch (pt) {
      case PAWN: hits = PawnAttacks[us][to]; break;
      case KNIGHT: hits = KnightAttacks[to]; break;
      case BISHOP: hits = bishop_attacks(to, occ); break;
      case ROOK: hits = rook_attacks(to, occ); break;
      case QUEEN: hits = queen_attacks(to, occ); break;
      default: return 0;  // o rei não dá xeque nem faz este garfo
    }
    Bitboard targets = pos.pieces(them, KING) | pos.pieces(them, QUEEN);
    if (pt < ROOK) targets |= pos.pieces(them, ROOK);
    if (pt == PAWN) targets |= pos.pieces(them, KNIGHT) | pos.pieces(them, BISHOP);
    targets &= ~pos.pieces(them, pt);  // atacar uma peça igual não ganha nada
    const bool check = hits & pos.pieces(them, KING);
    const bool fork = popcount(hits & targets) >= 2;
    if ((!check && !fork) || pos.see(m) < 0) return 0;
    return fork ? FORK_BONUS : CHECK_BONUS;
  }

  // Ordenação: lance da iteração anterior, depois capturas (maior vítima, menor
  // atacante primeiro) e promoções, depois killers, countermove e o resto pelo histórico (mais o bônus de ameaça).
  int order_score(Move m, Move pv_move, Move tt_move = Move(), int ply = 0, Move counter = Move()) const {
    if (m == pv_move) return 1'000'000;
    if (m == tt_move) return 900'000;
    if (is_quiet(m)) {
      if (m == killers[ply][0]) return KILLER_1;
      if (m == killers[ply][1]) return KILLER_2;
      if (m == counter) return COUNTER;
      return std::min(history[pos.side_to_move()][m.from()][m.to()] + threat_bonus(m), QUIET_MAX);
    }
    int s = 0;
    if (m.is_capture()) {
      const PieceType victim = m.flags() == EP_CAPTURE ? PAWN : type_of(pos.piece_on(m.to()));
      const PieceType attacker = type_of(pos.piece_on(m.from()));
      s += 10'000 + 100 * ORDER_VALUE[victim] - ORDER_VALUE[attacker];
      // Captura que perde material na troca vai para depois de todos os quietos. Só confere quando pode perder.
      if (ORDER_VALUE[victim] < ORDER_VALUE[attacker] && pos.see(m) < 0) s -= 30'000;
    }
    if (m.is_promotion()) s += 9'000 + 100 * ORDER_VALUE[m.promotion_type()];
    return s;
  }

  // Onde guardar o countermove do lance anterior; nullptr na raiz e depois de um lance nulo.
  Move* counter_slot(int ply) {
    if (ply == 0 || played[ply - 1].data == 0) return nullptr;
    const Square to = played[ply - 1].to();
    return &counters[pos.piece_on(to)][to];
  }

  // Um quieto causou corte: vira killer e countermove e ganha histórico; os quietos tentados antes dele perdem.
  void reward_quiet(Move m, int ply, int depth, const Move* failed, int failed_count) {
    if (!(m == killers[ply][0])) {
      killers[ply][1] = killers[ply][0];
      killers[ply][0] = m;
    }
    if (Move* slot = counter_slot(ply)) *slot = m;
    const int bonus = std::min(16 * depth * depth, 1200);
    const Color us = pos.side_to_move();
    history_update(history[us][m.from()][m.to()], bonus);
    for (int i = 0; i < failed_count; ++i) history_update(history[us][failed[i].from()][failed[i].to()], -bonus);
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
  // Em xeque não existe "não fazer nada": entram todas as saídas, e sem saída é mate. É assim que um garfo com xeque
  // aparece no fim da linha (o rei sai e só então a outra peça cai).
  int quiescence(int alpha, int beta, int ply) {
    if ((++nodes & 1023) == 0) check_abort();
    if (aborted) return 0;

    if (pos.insufficient_material()) return 0;  // posição morta (F9)
    if (ply >= MAX_PLY - 1) return evaluate(pos);
    const bool in_check = pos.in_check();
    int best = -VALUE_MATE + ply;
    if (!in_check) {
      best = evaluate(pos);  // "não capturar" é sempre uma opção
      if (best >= beta) return best;
      alpha = std::max(alpha, best);
    }

    MoveList list;
    if (in_check) generate_legal(pos, list);
    else generate_captures(pos, list);
    int scores[256];
    int n = 0;
    for (int i = 0; i < list.count; ++i) {
      const Move m = list.moves[i];
      if (in_check || m.is_capture() || m.is_promotion()) {
        const int s = order_score(m, Move(), Move(), ply);
        if (!in_check && s < 0) continue;  // troca que perde material (SEE): não vale a pena olhar aqui
        list.moves[n] = m;
        scores[n++] = s;
      }
    }
    list.count = n;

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

  int negamax(int depth, int alpha, int beta, int ply, bool on_pv, bool allow_null = true) {
    pv_len[ply] = ply;
    if (ply >= MAX_PLY - 1) return evaluate(pos);
    const uint64_t key = pos.key();
    stack[base + ply] = key;

    // Empates por regra valem também no nó de profundidade 0, antes da quiescência (F16).
    if (ply > 0) {
      if (is_repetition(ply)) return 0;                          // empate por repetição
      if (pos.halfmove() >= 100 && !pos.in_check()) return 0;    // regra dos 50 lances
      if (pos.insufficient_material()) return 0;                 // posição morta (F9)
    }

    // Extensão de xeque: a resposta a um xeque é forçada e é onde moram os garfos e os mates, então vale um ply a mais.
    const bool in_check = pos.in_check();
    if (in_check) ++depth;

    if (depth <= 0) return quiescence(alpha, beta, ply);

    if ((++nodes & 1023) == 0) check_abort();
    if (aborted) return 0;

    const bool pv_node = beta - alpha > 1;  // janela cheia: o valor exato importa e a linha principal sai daqui
    // Tabela de transposição. Nó que não é da linha principal pode parar aqui; na raiz não (o MultiPV exclui lances lá) e
    // em nó PV também não (cortaria a linha principal).
    Move tt_move;
    TTEntry tte;
    if (g_tt.probe(key, tte)) {
      tt_move.data = tte.move;
      if (ply > 0 && !pv_node && tte.depth >= depth) {
        const int s = score_from_tt(tte.score, ply);
        if (tte.bound == BOUND_EXACT || (tte.bound == BOUND_LOWER && s >= beta) || (tte.bound == BOUND_UPPER && s <= alpha))
          return s;
      }
    }

    const int static_eval = in_check ? -VALUE_INF : evaluate(pos);
    evals[ply] = static_eval;
    const bool improving = !in_check && ply >= 2 && static_eval > evals[ply - 2];  // melhor que há dois lances nossos

    // Reverse futility: se a avaliação parada passa de beta com folga (80 por ply que falta, um ply a menos se a posição
    // vem melhorando), o nó é cortado sem buscar. Fora de nó PV, de xeque e de janelas de mate.
    if (!pv_node && !in_check && depth <= 7 && std::abs(beta) < MATE_BOUND && static_eval - 80 * (depth - improving) >= beta)
      return static_eval;

    // Lance nulo: se até passando a vez a posição já passa de beta, o adversário não deixa ela acontecer. Fora de nó PV, fora
    // de xeque, sem dois nulos seguidos e só com alguma peça além de rei e peões (em final de peões o zugzwang falsifica o nulo).
    const Color lado = pos.side_to_move();
    if (allow_null && !pv_node && depth >= 3 && !in_check &&
        (pos.pieces(lado) & ~(pos.pieces(PAWN) | pos.pieces(KING))) && static_eval >= beta) {
      StateInfo nst;
      played[ply] = Move();
      pos.do_null_move(nst);
      const int score = -negamax(depth - 1 - (3 + depth / 4), -beta, -beta + 1, ply + 1, false, false);
      pos.undo_null_move(nst);
      if (aborted) return 0;
      if (score >= beta) return score >= MATE_BOUND ? beta : score;  // um mate achado depois de passar a vez não está provado
    }

    MoveList list;
    generate_legal(pos, list);
    if (list.count == 0) return pos.in_check() ? -VALUE_MATE + ply : 0;  // mate ou afogamento

    const Move pv_move = (on_pv && ply < prev_pv_len) ? prev_pv[ply] : Move();
    int scores[256];
    const Move* slot = counter_slot(ply);
    const Move counter = slot ? *slot : Move();
    for (int i = 0; i < list.count; ++i) scores[i] = order_score(list.moves[i], pv_move, tt_move, ply, counter);

    const int alpha_orig = alpha;
    int best = -VALUE_INF;
    Move best_move;
    int searched = 0;
    Move quiets[64];  // quietos já tentados, para perderem histórico se outro causar o corte
    int quiet_count = 0;
    StateInfo st;
    for (int i = 0; i < list.count; ++i) {
      pick_best(list, scores, i);
      const Move m = list.moves[i];
      if (ply == 0 && (is_excluded(m) || !root_allowed(m))) continue;
      const bool quiet = is_quiet(m);
      // LMP: perto das folhas, um quieto que ficou no fim da fila nem é buscado. Nunca na raiz (o MultiPV e o nível "pior"
      // do site precisam de todos os lances), em nó PV, em xeque ou enquanto tudo o que se viu leva mate.
      if (ply > 0 && !pv_node && !in_check && quiet && depth <= 8 && searched >= 3 + depth * depth && best > -MATE_BOUND)
        continue;
      played[ply] = m;
      // Futility: perto das folhas, com a avaliação bem abaixo de alpha, um quieto que não dá xeque não vai alcançá-lo.
      // Mesmas guardas da LMP, e só depois de um lance buscado.
      if (ply > 0 && !pv_node && !in_check && quiet && searched > 0 && depth <= 6 && std::abs(alpha) < MATE_BOUND &&
          static_eval + 100 + 90 * depth <= alpha && !pos.quiet_gives_check(m)) {
        continue;
      }
      pos.do_move(m, st);
      int score;
      if (searched == 0) {
        score = -negamax(depth - 1, -beta, -alpha, ply + 1, on_pv && m == pv_move);
      } else {
        // LMR: um quieto tardio quase nunca é o melhor, então é buscado mais raso; se mesmo assim passar de alpha, volta à
        // profundidade inteira. Sem redução em xeque (dado ou recebido); killers e bom histórico reduzem menos.
        int r = 0;
        if (depth >= 3 && quiet && searched >= (pv_node ? 4 : 2) && !in_check && !pos.in_check()) {
          r = LMR.plies[std::min(depth, 63)][std::min(searched, 63)] - (pv_node ? 1 : 0);
          r -= scores[i] >= COUNTER ? 1 : scores[i] / 3500;
          r = std::clamp(r, 0, depth - 2);
        }
        // PVS: os demais lances só precisam provar que não passam de alpha (janela nula). Se passarem, busca de novo
        // com a janela cheia para saber o valor de verdade.
        score = -negamax(depth - 1 - r, -alpha - 1, -alpha, ply + 1, false);
        if (r > 0 && score > alpha) score = -negamax(depth - 1, -alpha - 1, -alpha, ply + 1, false);
        if (score > alpha && score < beta) score = -negamax(depth - 1, -beta, -alpha, ply + 1, false);
      }
      pos.undo_move(m, st);
      ++searched;
      if (aborted) return 0;

      if (score > best) {
        best = score;
        best_move = m;
        if (score > alpha) {
          alpha = score;
          pv[ply][ply] = m;
          for (int j = ply + 1; j < pv_len[ply + 1]; ++j) pv[ply][j] = pv[ply + 1][j];
          pv_len[ply] = pv_len[ply + 1];
          if (ply == 0) root_score = score;
          if (alpha >= beta) {
            if (quiet) reward_quiet(m, ply, depth, quiets, quiet_count);
            break;
          }
        }
      }
      if (quiet && quiet_count < 64) quiets[quiet_count++] = m;
    }

    const Bound bound = best >= beta ? BOUND_LOWER : (best > alpha_orig ? BOUND_EXACT : BOUND_UPPER);
    g_tt.store(key, depth, score_to_tt(best, ply), bound, bound == BOUND_UPPER ? Move() : best_move);
    return best;
  }
};

}  // namespace

void tt_resize(int megabytes) { g_tt.resize(megabytes); }
void tt_clear() { g_tt.clear(); }

int quiescence_score(Position& pos) {
  const Limits limits;
  std::atomic<bool> stop{false};
  Searcher s(pos, limits, stop);
  return s.quiescence(-VALUE_INF, VALUE_INF, 0);
}

SearchResult search(Position& pos, const Limits& limits, std::atomic<bool>& stop,
                    const InfoCallback& on_info) {
  SearchResult result;

  MoveList root;
  generate_legal(pos, root);
  if (!limits.searchmoves.empty()) {  // "go searchmoves": a lista da raiz fica só com os lances pedidos
    int kept = 0;
    for (int i = 0; i < root.count; ++i)
      if (std::find(limits.searchmoves.begin(), limits.searchmoves.end(), root.moves[i]) != limits.searchmoves.end())
        root.moves[kept++] = root.moves[i];
    root.count = kept;
  }
  if (root.count == 0) return result;
  result.best = root.moves[0];  // plano B: se nada terminar, ainda é um lance legal

  g_tt.new_search(limits.same_root);
  Searcher s(pos, limits, stop);
  s.base = int(limits.history.size());
  s.stack = limits.history;
  s.stack.resize(s.base + MAX_PLY + 2);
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
    if (s.aborted) {  // iteração incompleta: fica com a anterior, a não ser que ela já tenha um lance medido (keep_partial)
      if (limits.keep_partial && lines == 1 && s.pv_len[0] > 0) {
        result.best = s.pv[0][0];
        result.score = s.root_score;
        result.depth = depth;
        result.pv.assign(s.pv[0], s.pv[0] + s.pv_len[0]);
        if (on_info) {
          SearchInfo info;
          info.depth = depth;
          info.score = s.root_score;
          info.nodes = s.nodes;
          info.time_ms = s.elapsed_us() / 1000;
          info.pv = result.pv;
          on_info(info);
        }
      }
      break;
    }

    std::stable_sort(current.begin(), current.end(),
                     [](const Line& a, const Line& b) { return a.score > b.score; });

    result.best = current[0].move;
    result.score = current[0].score;
    result.depth = depth;
    result.nodes = s.nodes;
    result.pv = current[0].pv;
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

    if (limits.max_nodes > 0 && s.nodes >= limits.max_nodes) break;  // "go nodes": a iteração terminou já no limite
    if (limits.soft_us > 0) {
      if (root.count == 1) break;                                // lance único: não gasta tempo
      if (s.elapsed_us() * 5 >= limits.soft_us * 2) break;         // a próxima iteração custa ~4x
    }
    // Mate provado encerra a busca, mas só com uma linha: com MultiPV as outras linhas ainda interessam.
    if (lines == 1 && std::abs(result.score) >= VALUE_MATE - depth) break;
  }

  result.nodes = s.nodes;
  return result;
}

}  // namespace chess
