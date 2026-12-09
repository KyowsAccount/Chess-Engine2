#include "perft.h"

#include <algorithm>
#include <chrono>
#include <string>
#include <utility>
#include <vector>

#include "movegen.h"

namespace chess {

uint64_t perft(Position& pos, int depth) {
  if (depth <= 0) return 1;

  MoveList list;
  generate_legal(pos, list);
  if (depth == 1) return uint64_t(list.count);  // contagem em bloco: não precisa fazer cada lance

  uint64_t nodes = 0;
  StateInfo st;
  for (const Move m : list) {
    pos.do_move(m, st);
    nodes += perft(pos, depth - 1);
    pos.undo_move(m, st);
  }
  return nodes;
}

uint64_t perft_keys(Position& pos, int depth, uint64_t& errors) {
  if (pos.key() != pos.compute_key()) ++errors;
  if (depth <= 0) return 1;

  MoveList list;
  generate_legal(pos, list);
  uint64_t nodes = 0;
  StateInfo st;
  for (const Move m : list) {
    const uint64_t before = pos.key();
    pos.do_move(m, st);
    nodes += perft_keys(pos, depth - 1, errors);
    pos.undo_move(m, st);
    if (pos.key() != before) ++errors;
  }
  return nodes;
}

uint64_t perft_divide(Position& pos, int depth, std::ostream& out) {
  using Clock = std::chrono::steady_clock;  // relógio monotônico: só mede duração
  const auto start = Clock::now();

  uint64_t total = 1;
  if (depth > 0) {
    MoveList list;
    generate_legal(pos, list);

    std::vector<std::pair<std::string, uint64_t>> rows;
    StateInfo st;
    total = 0;
    for (const Move m : list) {
      pos.do_move(m, st);
      const uint64_t n = perft(pos, depth - 1);
      pos.undo_move(m, st);
      rows.emplace_back(move_to_uci(m), n);
      total += n;
    }
    std::sort(rows.begin(), rows.end());
    for (const auto& [name, n] : rows) out << name << ": " << n << '\n';
  }

  const auto ms = std::chrono::duration_cast<std::chrono::milliseconds>(Clock::now() - start).count();
  out << "\nNodes: " << total << "\nTime: " << ms << " ms\n";
  if (ms > 0) out << "NPS: " << total * 1000 / uint64_t(ms) << '\n';
  out.flush();
  return total;
}

}  // namespace chess
